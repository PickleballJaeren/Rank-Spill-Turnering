// ════════════════════════════════════════════════════════
// config.js — innstillinger som sjelden endres
// ════════════════════════════════════════════════════════

// Firebase-prosjektet «Rank og spill – Turnering».
// Nøkkelen er laget for å ligge i nettleseren og er ikke hemmelig.
export const FB_CONFIG = {
  apiKey:            'AIzaSyDICsMc9oBgWlb_f2aEHd4EiVSqgZyaTjs',
  authDomain:        'rank-og-spill---turnering.firebaseapp.com',
  projectId:         'rank-og-spill---turnering',
  storageBucket:     'rank-og-spill---turnering.firebasestorage.app',
  messagingSenderId: '332800798802',
  appId:             '1:332800798802:web:2a8b88aca2abffce68ef8b',
};

// Drifts-PIN (4 siffer) for den som drifter appen: oppretter klubber og
// kan logge inn som admin i alle klubber. Hver klubb har sin egen PIN i databasen.
// Hindrer feiltrykk — er ikke ment som sikkerhet.
export const DRIFT_PIN = '1234';

// Hvor lenge admin-tilgang huskes på enheten (timer).
export const ADMIN_TIMER = 12;

// Standardverdier når en ny turnering opprettes.
export const STANDARD = {
  baner: 6,
  runder: 5,
  maksRunder: 5,
  kvalFormat:   { type: 'til', til: 11, maks: 15 },
  gruppeFormat: { type: 'til', til: 11, maks: 15 },
  sluttFormat:  { type: 'til', til: 15, maks: 18 },
};

// Spillere per bane i kvalifiseringen (2 mot 2).
export const SPILLERE_PER_BANE = 4;

// Gyldig antall lag i et nivå (styrer hvilke sluttspillformater som finnes).
export const MIN_LAG_PER_NIVAA = 4;
export const MAKS_LAG_PER_NIVAA = 10;

// Opptil så mange lag spilles gruppespillet i én gruppe (ellers to).
export const MAKS_LAG_EN_GRUPPE = 5;
