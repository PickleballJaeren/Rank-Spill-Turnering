// ════════════════════════════════════════════════════════
// data-kamper.js — kamper, innsendte resultater og godkjenning
//
// turneringer/{id}/kamper/{id}
//   fase: 'kval' | 'gruppe' | 'slutt'
//   kval:    runde, bane, lag1: [id, id], lag2: [id, id]
//   gruppe:  nivaa, gruppe, runde, lag1Id, lag2Id
//   slutt:   nivaa, kode ('K1', 'S1', 'F' …)
//   status:  'planlagt' | 'venter' | 'godkjent'
//   resultat: { p1, p2 } | null      (bare godkjent resultat)
//   forslag: [{ p1, p2, av, tid }]   (innsendt av spillere)
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, updateDoc, onSnapshot, arrayUnion, serverTimestamp,
  medId, SAMLING, skrivIBolker,
} from './data-firebase.js';

const ref = tid => collection(db, SAMLING.TURNERINGER, tid, SAMLING.KAMPER);
const kampRef = (tid, kid) => doc(db, SAMLING.TURNERINGER, tid, SAMLING.KAMPER, kid);

export function lyttKamper(tid, kallTilbake, feil) {
  return onSnapshot(ref(tid), snap => kallTilbake(snap.docs.map(medId)), e => feil?.(e));
}

export async function hentKamper(tid) {
  return (await getDocs(ref(tid))).docs.map(medId);
}

/** En spiller sender inn et resultat. Venter på godkjenning fra admin. */
export function sendForslag(tid, kid, { p1, p2, av }) {
  return updateDoc(kampRef(tid, kid), {
    forslag: arrayUnion({ p1, p2, av: av ?? 'Ukjent', tid: Date.now() }),
    status: 'venter',
  });
}

/** Admin godkjenner (eller overskriver) et resultat. */
export function godkjenn(tid, kid, { p1, p2 }) {
  return updateDoc(kampRef(tid, kid), {
    resultat: { p1, p2 },
    status: 'godkjent',
    godkjent: serverTimestamp(),
  });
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
