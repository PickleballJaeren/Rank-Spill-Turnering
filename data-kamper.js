// ════════════════════════════════════════════════════════
// data-kamper.js — kamper, innsendte resultater og godkjenning
//
// turneringer/{id}/kamper/{id}
//   fase: 'kval' | 'gruppe' | 'slutt'
//   kval:    runde, bane, lag1: [id, id], lag2: [id, id]
//   gruppe:  nivaa, gruppe, runde, lag1Id, lag2Id
//   slutt:   nivaa, kode ('K1', 'S1', 'F' …),
//            lag1Id/lag2Id når kampen er godkjent (lagene låses)
//   status:  'planlagt' | 'godkjent'  (eldre data kan ha 'venter')
//            «Venter godkjenning» = ikke godkjent og har forslag
//            (se kampStatus i utregning.js)
//   resultat: { p1, p2 } | null      (bare godkjent resultat)
//   forslag: [{ p1, p2, av, avId, tid }]   (innsendt av spillere)
//   bane, igang: gruppespill/sluttspill – kampen spilles nå på denne banen
//   paBaneLag: [lagId, lagId] – lagene som står på banen (for å hindre dobbeltbooking)
//   versjon: øker med 1 for hver godkjenning/retting. Databasereglene godtar
//            bare versjon + 1, så en gammel skriving fra kø kan ikke overskrive
//            et nyere resultat.
//
// turneringer/{id}/baner/{nr}   { kampId } – lås for banen (se settPaBane)
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, updateDoc, onSnapshot, arrayUnion, serverTimestamp,
  medId, SAMLING, skrivIBolker, utenAVente, runTransaction,
} from './data-firebase.js';

const ref = tid => collection(db, SAMLING.TURNERINGER, tid, SAMLING.KAMPER);
const kampRef = (tid, kid) => doc(db, SAMLING.TURNERINGER, tid, SAMLING.KAMPER, kid);

export function lyttKamper(tid, kallTilbake, feil) {
  return onSnapshot(ref(tid), snap => kallTilbake(snap.docs.map(medId)), e => feil?.(e));
}

export async function hentKamper(tid) {
  return (await getDocs(ref(tid))).docs.map(medId);
}

/**
 * En spiller sender inn et resultat.
 * Forslaget lagres alltid (egen skriving). Skal kampen godkjennes med en gang
 * (begge lag har sendt inn det samme), kommer godkjenningen som en egen skriving
 * med versjon + 1. Har noen godkjent kampen i mellomtiden, avviser databasen
 * godkjenningen, men forslaget er lagret.
 *   godkjenning: { resultat, ekstra, versjon } versjon = kampens versjon slik telefonen ser den
 * → { iKo } se utenAVente
 */
export async function sendForslag(tid, kid, forslag, godkjenning = null) {
  const r = await utenAVente(updateDoc(kampRef(tid, kid), { forslag: arrayUnion(forslag) }));
  if (godkjenning) {
    utenAVente(updateDoc(kampRef(tid, kid), {
      resultat: godkjenning.resultat,
      status: 'godkjent',
      godkjent: serverTimestamp(),
      igang: false,
      versjon: (godkjenning.versjon ?? 0) + 1,
      ...(godkjenning.ekstra ?? {}),
    }), 1500, { stille: true }).catch(e => console.info('[kamper] auto-godkjenning avvist', e?.code));
  }
  return r;
}

/**
 * Admin godkjenner (eller retter) et resultat.
 *   versjon: kampens versjon slik admin ser den
 *   ekstra:  f.eks. { lag1Id, lag2Id } for sluttspillkamper
 * Har noen andre godkjent eller rettet kampen etter at admin så den,
 * avvises skrivingen (feilkode «permission-denied» fra reglene).
 * → { iKo } se utenAVente
 */
export function godkjenn(tid, kid, { p1, p2 }, ekstra = {}, versjon = 0, { stille = false } = {}) {
  return utenAVente(updateDoc(kampRef(tid, kid), {
    resultat: { p1, p2 },
    status: 'godkjent',
    godkjent: serverTimestamp(),
    igang: false,
    versjon: versjon + 1,
    ...ekstra,
  }), 1500, { stille });
}

/** Spilles kampen på en bane nå? (satt på, ikke sendt inn, ikke godkjent) */
const paBane = k => !!(k?.igang && k?.bane && k.status !== 'godkjent' && !k.forslag?.length);

/**
 * Setter en kamp på en bane – trygt selv om flere telefoner gjør det samtidig.
 * Banen har et eget låsdokument (baner/{nr}). I én transaksjon sjekkes at
 *   - kampen ikke allerede spilles eller har resultat
 *   - banen er ledig (kampen som står på låsen er ferdig, eller ingen)
 *   - ingen av lagene står på en annen bane
 * Låsen trenger ikke ryddes: når kampen på banen er sendt inn, regnes banen som ledig.
 *   antallBaner: alle banene (for å sjekke lagene)
 *   lagIds:      [a, b] lagene i kampen
 * → true hvis kampen ble satt på (krever nett)
 */
export function settPaBane(tid, kid, bane, antallBaner, lagIds) {
  const kRef = kampRef(tid, kid);
  const lasRef = nr => doc(db, SAMLING.TURNERINGER, tid, SAMLING.BANER, String(nr));
  return runTransaction(db, async tx => {
    // Alle lesinger før skrivingene
    const kSnap = await tx.get(kRef);
    const laser = [];
    for (let nr = 1; nr <= antallBaner; nr++) laser.push(await tx.get(lasRef(nr)));
    const aktive = [];
    for (const l of laser) {
      const id = l.exists() ? l.data().kampId : null;
      if (!id || id === kid) continue;
      const a = await tx.get(kampRef(tid, id));
      if (a.exists() && paBane(a.data())) aktive.push({ bane: Number(l.id), lag: a.data().paBaneLag ?? [] });
    }
    if (!kSnap.exists()) return false;
    const k = kSnap.data();
    if (paBane(k) || k.status === 'godkjent' || k.forslag?.length) return false;
    if (aktive.some(a => a.bane === bane)) return false;
    if (aktive.some(a => a.lag.some(id => lagIds.includes(id)))) return false;
    tx.set(lasRef(bane), { kampId: kid });
    tx.update(kRef, { bane, igang: true, paBaneLag: lagIds });
    return true;
  });
}

/** Tar en kamp av banen. Låsen frigjøres av seg selv (kampen er ikke lenger på banen). */
export function taAvBane(tid, kid) {
  return utenAVente(updateDoc(kampRef(tid, kid), { bane: null, igang: false }));
}

/** Ny referanse for en kamp (brukes i batcher). */
export function nyKampRef(tid) {
  return doc(ref(tid));
}

/** Operasjon: ny kamp (for batch eller transaksjon). */
export function nyKampOp(tid, data) {
  const r = nyKampRef(tid);
  return b => b.set(r, { status: 'planlagt', resultat: null, forslag: [], ...data });
}

/** Operasjon: slett en kamp (for batch eller transaksjon). */
export function slettKampOp(tid, kid) {
  return b => b.delete(kampRef(tid, kid));
}

/** Sletter kamper og legger inn nye i én operasjon (nytt kampoppsett). */
export async function erstattKamper(tid, slettIds, nyeKamper, ekstra = []) {
  const ops = [
    ...slettIds.map(id => slettKampOp(tid, id)),
    ...nyeKamper.map(k => nyKampOp(tid, k)),
    ...ekstra,
  ];
  await skrivIBolker(ops);
}

/** Legger inn nye kamper. */
export function opprettKamper(tid, kamper, ekstra = []) {
  return erstattKamper(tid, [], kamper, ekstra);
}
