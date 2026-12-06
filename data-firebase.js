// ════════════════════════════════════════════════════════
// data-firebase.js — oppkobling til Firebase
// Alle andre data-filer henter Firestore-funksjonene herfra.
//
// Dataene lagres også på enheten (IndexedDB), så appen virker i en hall
// med dårlig nett: det man har sett, vises uten nett, og resultater som
// sendes inn uten nett, sendes automatisk når nettet er tilbake.
// ════════════════════════════════════════════════════════

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, limit, onSnapshot,
  serverTimestamp, writeBatch, arrayUnion, deleteField, runTransaction,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { FB_CONFIG } from './config.js';

let db = null;
let oppstartFeil = null;
try {
  const app = initializeApp(FB_CONFIG);
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    console.warn('[Firebase] Lokal lagring er ikke tilgjengelig, bruker bare minnet:', e?.message ?? e);
    db = getFirestore(app);
  }
} catch (e) {
  oppstartFeil = e;
  console.error('[Firebase] Kunne ikke koble til:', e?.message ?? e);
}

export { db, oppstartFeil };
export {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDoc, getDocs, query, where, orderBy, limit, onSnapshot,
  serverTimestamp, writeBatch, arrayUnion, deleteField, runTransaction,
};

/** Gjør et Firestore-dokument om til et vanlig objekt med id. */
export function medId(snap) {
  return { id: snap.id, ...snap.data() };
}

/** Samlingsnavn. */
export const SAMLING = {
  KLUBBER: 'klubber',
  TURNERINGER: 'turneringer',
  SPILLERE: 'spillere',
  KAMPER: 'kamper',
  LAG: 'lag',
  BANER: 'baner',
};

/**
 * Venter ikke på serveren ved dårlig nett.
 * Firestore legger skrivingen i kø lokalt med en gang, men løftet blir først
 * ferdig når serveren har svart. Uten nett ville knappen da stått på «Lagrer…».
 * Her går vi videre etter kort tid (med en gang uten nett):
 *   → { iKo: false } sendt til serveren
 *   → { iKo: true }  ligger i kø og sendes når nettet er tilbake
 * Feil som kommer etter at vi har gått videre, meldes med hendelsen
 * «rp-skrivefeil» på window (app.js viser en melding).
 *   stille: true = en senere avvisning er forventet og skal ikke vises
 *           (f.eks. automatisk godkjenning når admin allerede har godkjent)
 */
export function utenAVente(skriving, ms = 1500, { stille = false } = {}) {
  return new Promise((ok, feil) => {
    let ferdig = false;
    const vent = typeof navigator !== 'undefined' && navigator.onLine === false ? 0 : ms;
    const timer = setTimeout(() => { if (!ferdig) { ferdig = true; ok({ iKo: true }); } }, vent);
    skriving.then(
      () => { if (!ferdig) { ferdig = true; clearTimeout(timer); ok({ iKo: false }); } },
      e => {
        if (!ferdig) { ferdig = true; clearTimeout(timer); feil(e); return; }
        if (stille) { console.info('[Firebase] Avvist (forventet):', e?.code ?? e); return; }
        console.error('[Firebase] Skriving feilet etter at den ble lagt i kø:', e);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('rp-skrivefeil', { detail: e }));
      },
    );
  });
}

/** Firestore tillater maks 500 skrivinger per batch. Deler opp automatisk. */
export async function skrivIBolker(operasjoner) {
  const STOR = 450;
  for (let i = 0; i < operasjoner.length; i += STOR) {
    const batch = writeBatch(db);
    for (const op of operasjoner.slice(i, i + STOR)) op(batch);
    await batch.commit();
  }
}
