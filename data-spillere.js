// ════════════════════════════════════════════════════════
// data-spillere.js — spillere i en turnering
//
// turneringer/{id}/spillere/{id}
//   navn, status ('aktiv' | 'trukket'), utenfra (bool), rekkefolge
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, updateDoc, onSnapshot, medId, SAMLING,
} from './data-firebase.js';

const ref = tid => collection(db, SAMLING.TURNERINGER, tid, SAMLING.SPILLERE);

export function lyttSpillere(tid, kallTilbake, feil) {
  return onSnapshot(ref(tid), snap => kallTilbake(snap.docs.map(medId)), e => feil?.(e));
}

export async function hentSpillere(tid) {
  return (await getDocs(ref(tid))).docs.map(medId);
}

/** Lager en referanse for en ny spiller (brukes i batch sammen med nytt kampoppsett). */
export function nySpillerRef(tid) {
  return doc(ref(tid));
}

/** Operasjon: endre status på en spiller (for batch eller transaksjon). */
export function statusOp(tid, sid, status) {
  return b => b.update(doc(db, SAMLING.TURNERINGER, tid, SAMLING.SPILLERE, sid), { status });
}

export function settStatus(tid, sid, status) {
  return updateDoc(doc(db, SAMLING.TURNERINGER, tid, SAMLING.SPILLERE, sid), { status });
}
