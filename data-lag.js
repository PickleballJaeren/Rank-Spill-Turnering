// ════════════════════════════════════════════════════════
// data-lag.js — lag og grupper
//
// turneringer/{id}/lag/{id}
//   nivaa (1 | 2), pulje ('A' | 'B' | null), kode ('A1', 'L3', 'U'),
//   spillere: [id, id], gruppe (1 | 2), utenfra (bool)
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, onSnapshot, medId, SAMLING, skrivIBolker,
} from './data-firebase.js';
import { nyKampOp } from './data-kamper.js';
import { skrivHvis } from './data-turneringer.js';

const ref = tid => collection(db, SAMLING.TURNERINGER, tid, SAMLING.LAG);

export function lyttLag(tid, kallTilbake, feil) {
  return onSnapshot(ref(tid), snap => kallTilbake(snap.docs.map(medId)), e => feil?.(e));
}

export async function hentLag(tid) {
  return (await getDocs(ref(tid))).docs.map(medId);
}

/**
 * Lagrer lagene og oppretter gruppespillkampene i én transaksjon.
 * Skrives bare hvis turneringen fortsatt er i nivåinndelingen, så to
 * admin-telefoner ikke kan bekrefte lagene to ganger.
 *   lag:     [{ nivaa, pulje, kode, spillere, gruppe, utenfra }]
 *   kamper:  funksjon (Map kode→lagId per nivå) → [kampdata]
 *   ekstra:  flere operasjoner (f.eks. oppdatere turneringen)
 * → true hvis lagret, false hvis lagene allerede var bekreftet
 */
export async function lagreLagOgKamper(tid, lag, lagKamper, ekstra = []) {
  const ops = [];
  const idPerNivaa = { 1: new Map(), 2: new Map() };
  for (const l of lag) {
    const r = doc(ref(tid));
    idPerNivaa[l.nivaa].set(l.kode, r.id);
    ops.push(b => b.set(r, l));
  }
  for (const k of lagKamper(idPerNivaa)) ops.push(nyKampOp(tid, k));
  ops.push(...ekstra);
  return skrivHvis(tid, t => (t.fase === 'nivaa' ? ops : null));
}
