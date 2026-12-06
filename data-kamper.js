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
 * Status endres ikke, så en sen innsending kan aldri gjøre en godkjent kamp
 * ugodkjent igjen.
 *   godkjenning: { resultat, ekstra } når kampen skal godkjennes med en gang
 *                (begge lag har sendt inn det samme)
 * → { iKo } se utenAVente
 */
export function sendForslag(tid, kid, forslag, godkjenning = null) {
  const data = { forslag: arrayUnion(forslag) };
  if (godkjenning) {
    Object.assign(data, {
      resultat: godkjenning.resultat,
      status: 'godkjent',
      godkjent: serverTimestamp(),
      igang: false,
      ...(godkjenning.ekstra ?? {}),
    });
  }
  return utenAVente(updateDoc(kampRef(tid, kid), data));
}

/**
 * Admin godkjenner (eller overskriver) et resultat.
 *   ekstra: f.eks. { lag1Id, lag2Id } for sluttspillkamper
 * → { iKo } se utenAVente
 */
export function godkjenn(tid, kid, { p1, p2 }, ekstra = {}) {
  return utenAVente(updateDoc(kampRef(tid, kid), {
    resultat: { p1, p2 },
    status: 'godkjent',
    godkjent: serverTimestamp(),
    igang: false,
    ...ekstra,
  }));
}

/**
 * Setter en kamp på en bane bare hvis den ikke allerede spilles eller har resultat.
 * Brukes når ledige baner fylles av seg selv. → true hvis den ble satt på
 */
export function settBaneHvisLedig(tid, kid, bane) {
  const ref = kampRef(tid, kid);
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return false;
    const k = snap.data();
    if ((k.igang && k.bane) || k.status === 'godkjent' || k.forslag?.length) return false;
    tx.update(ref, { bane, igang: true });
    return true;
  });
}

/** Setter en kamp på en bane (spilles nå), eller tar den av (bane = null). */
export function settBane(tid, kid, bane) {
  return utenAVente(updateDoc(kampRef(tid, kid), { bane: bane ?? null, igang: !!bane }));
}

/** Ny referanse for en kamp (brukes i batcher). */
export function nyKampRef(tid) {
  return doc(ref(tid));
}

/** Sletter kamper og legger inn nye i én operasjon (nytt kampoppsett). */
export async function erstattKamper(tid, slettIds, nyeKamper, ekstra = []) {
  const ops = [];
  for (const id of slettIds) ops.push(b => b.delete(kampRef(tid, id)));
  for (const k of nyeKamper) {
    const r = nyKampRef(tid);
    ops.push(b => b.set(r, { status: 'planlagt', resultat: null, forslag: [], ...k }));
  }
  ops.push(...ekstra);
  await skrivIBolker(ops);
}

/** Legger inn nye kamper. */
export function opprettKamper(tid, kamper, ekstra = []) {
  return erstattKamper(tid, [], kamper, ekstra);
}
