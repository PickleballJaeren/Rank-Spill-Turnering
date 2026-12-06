// ════════════════════════════════════════════════════════
// data-klubber.js — klubbene
//
// klubber/{id}   (id lages av navnet, f.eks. «jaeren-pickleball»)
//   navn, kort (2–3 bokstaver til merket), pinHash, opprettet
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDoc, setDoc, updateDoc, onSnapshot, serverTimestamp, medId, SAMLING,
} from './data-firebase.js';

const klubberRef = () => collection(db, SAMLING.KLUBBER);

/** Lytter på alle klubbene (sortert på navn). */
export function lyttKlubber(kallTilbake, feil) {
  return onSnapshot(
    klubberRef(),
    snap => kallTilbake(snap.docs.map(medId).sort((a, b) => String(a.navn).localeCompare(String(b.navn), 'nb'))),
    e => feil?.(e),
  );
}

/** Finnes det en klubb med denne id-en? */
export async function klubbFinnes(id) {
  return (await getDoc(doc(db, SAMLING.KLUBBER, id))).exists();
}

/** Oppretter en klubb. → id */
export async function opprettKlubb(id, { navn, kort, pinHash }) {
  await setDoc(doc(db, SAMLING.KLUBBER, id), { navn, kort, pinHash, opprettet: serverTimestamp() });
  return id;
}

export function oppdaterKlubb(id, data) {
  return updateDoc(doc(db, SAMLING.KLUBBER, id), data);
}
