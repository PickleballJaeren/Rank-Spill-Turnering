// ════════════════════════════════════════════════════════
// data-firebase.js — oppkobling til Firebase
// Alle andre data-filer henter Firestore-funksjonene herfra.
// ════════════════════════════════════════════════════════

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, limit, onSnapshot,
  serverTimestamp, writeBatch, arrayUnion, deleteField,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { FB_CONFIG } from './config.js';

let db = null;
let oppstartFeil = null;
try {
  db = getFirestore(initializeApp(FB_CONFIG));
} catch (e) {
  oppstartFeil = e;
  console.error('[Firebase] Kunne ikke koble til:', e?.message ?? e);
}

export { db, oppstartFeil };
export {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, limit, onSnapshot,
  serverTimestamp, writeBatch, arrayUnion, deleteField,
};

/** Gjør et Firestore-dokument om til et vanlig objekt med id. */
export function medId(snap) {
  return { id: snap.id, ...snap.data() };
}

/** Samlingsnavn. */
export const SAMLING = {
  TURNERINGER: 'turneringer',
  SPILLERE: 'spillere',
  KAMPER: 'kamper',
  LAG: 'lag',
};

/** Firestore tillater maks 500 skrivinger per batch. Deler opp automatisk. */
export async function skrivIBolker(operasjoner) {
  const STOR = 450;
  for (let i = 0; i < operasjoner.length; i += STOR) {
    const batch = writeBatch(db);
    for (const op of operasjoner.slice(i, i + STOR)) op(batch);
    await batch.commit();
  }
}
