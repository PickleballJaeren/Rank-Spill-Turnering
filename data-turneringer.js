// ════════════════════════════════════════════════════════
// data-turneringer.js — turneringer i databasen
//
// turneringer/{id}
//   navn, dato, opprettet, fase ('kvalifisering' | 'nivaa' | 'gruppespill' | 'sluttspill' | 'ferdig')
//   innstillinger: { baner, runder, nivaa1, kvalFormat, gruppeFormat, sluttFormat, utenfra }
//   aktivRunde, snitt, lodd: { id: tall }
//   metoder: { 1, 2 }, lagForslag, lagUtkast           (nivåinndeling)
//   sluttspill: { 1: { modus }, 2: { modus } }          (når sluttspillet er startet)
//   resultat: { 1: [{ plass, navn }], 2: [...] }       (når turneringen er ferdig)
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, getDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit,
  serverTimestamp, medId, SAMLING, skrivIBolker,
} from './data-firebase.js';

const turneringerRef = () => collection(db, SAMLING.TURNERINGER);

/** Lytter på de siste turneringene (nyeste først). */
export function lyttTurneringer(kallTilbake, feil) {
  return onSnapshot(
    query(turneringerRef(), orderBy('opprettet', 'desc'), limit(50)),
    snap => kallTilbake(snap.docs.map(medId)),
    e => feil?.(e),
  );
}

/** Henter alle turneringer én gang (arkiv). */
export async function hentTurneringer() {
  const snap = await getDocs(query(turneringerRef(), orderBy('opprettet', 'desc')));
  return snap.docs.map(medId);
}

export async function hentTurnering(id) {
  const snap = await getDoc(doc(db, SAMLING.TURNERINGER, id));
  return snap.exists() ? medId(snap) : null;
}

/** Oppdaterer felter på en turnering. */
export function oppdaterTurnering(id, data) {
  return updateDoc(doc(db, SAMLING.TURNERINGER, id), data);
}

/** Samme oppdatering som én operasjon i en batch (sammen med kamper/lag). */
export function turneringOp(id, data) {
  return b => b.update(doc(db, SAMLING.TURNERINGER, id), data);
}

/** Ny spiller som én operasjon i en batch. */
export function nySpillerOp(ref, data) {
  return b => b.set(ref, data);
}

/**
 * Oppretter en turnering med spillere og hele kampoppsettet i én operasjon.
 *   data:         feltene for turneringen
 *   spillerNavn:  ['Kari Lunde', …]
 *   kvalGrupper:  gruppe (1, 2, …) for hver spiller i samme rekkefølge, eller null
 *   utenfraNavn:  ['Eirik Sand', 'Marte Lie'] eller null
 *   lagProgram:   funksjon (spillerIds) → runder (fra regel-kvalifisering)
 * → id for den nye turneringen
 */
export async function opprettTurnering({ data, spillerNavn, kvalGrupper = null, utenfraNavn, lagProgram }) {
  const tRef = doc(turneringerRef());
  const spillerRefs = spillerNavn.map(() => doc(collection(tRef, SAMLING.SPILLERE)));
  const utenfraRefs = (utenfraNavn ?? []).map(() => doc(collection(tRef, SAMLING.SPILLERE)));
  const ids = spillerRefs.map(r => r.id);
  const runder = lagProgram(ids);

  const innstillinger = { ...data.innstillinger };
  if (utenfraRefs.length === 2) {
    innstillinger.utenfra = { ...innstillinger.utenfra, spillere: utenfraRefs.map(r => r.id) };
  }

  const ops = [];
  ops.push(b => b.set(tRef, {
    ...data,
    innstillinger,
    fase: 'kvalifisering',
    aktivRunde: 1,
    lodd: {},
    opprettet: serverTimestamp(),
  }));
  spillerNavn.forEach((navn, i) => ops.push(b => b.set(spillerRefs[i], { navn, status: 'aktiv', utenfra: false, rekkefolge: i, kvalGruppe: kvalGrupper?.[i] ?? null })));
  (utenfraNavn ?? []).forEach((navn, i) => ops.push(b => b.set(utenfraRefs[i], { navn, status: 'aktiv', utenfra: true, rekkefolge: 1000 + i })));
  for (const r of runder) {
    for (const k of r.kamper) {
      const kRef = doc(collection(tRef, SAMLING.KAMPER));
      ops.push(b => b.set(kRef, {
        fase: 'kval', runde: r.runde, bane: k.bane, kvalGruppe: k.gruppe ?? null, lag1: k.lag1, lag2: k.lag2,
        status: 'planlagt', resultat: null, forslag: [],
      }));
    }
  }
  await skrivIBolker(ops);
  return tRef.id;
}

/**
 * Sletter en turnering for godt, med spillere, kamper og lag.
 * (Firestore sletter ikke undersamlinger av seg selv.)
 *
 * Reglene i databasen tillater bare sletting av en turnering som først er
 * merket med slettes: true. Det hindrer sletting ved et uhell.
 * Hvert dokument slettes for seg fordi reglene sjekker merket på turneringen.
 * Stopper det underveis, fullføres slettingen neste gang man prøver.
 */
export async function slettTurnering(tid) {
  const tRef = doc(db, SAMLING.TURNERINGER, tid);
  await updateDoc(tRef, { slettes: true });
  const refs = [];
  for (const navn of [SAMLING.SPILLERE, SAMLING.KAMPER, SAMLING.LAG]) {
    const snap = await getDocs(collection(tRef, navn));
    refs.push(...snap.docs.map(d => d.ref));
  }
  for (let i = 0; i < refs.length; i += 25) {
    await Promise.all(refs.slice(i, i + 25).map(r => deleteDoc(r)));
  }
  await deleteDoc(tRef); // turneringen sist
}
