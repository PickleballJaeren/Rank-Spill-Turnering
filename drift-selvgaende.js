// ════════════════════════════════════════════════════════
// drift-selvgaende.js — turneringen går videre av seg selv
//
//   Kvalifisering: når alle kampene i en gruppes runde har sendt inn
//   resultat, starter gruppens neste runde (innstillinger.autoRunde).
//   Gruppespill/sluttspill: ledige baner får neste kamp i køen
//   (innstillinger.autoBaner).
//
// Kjøres på telefonen som nettopp sendte inn et resultat, og på
// admin-telefoner (som en reserve hvis innsenderen mistet nettet).
// Databasen sørger for at det bare skjer én gang, selv om flere
// telefoner prøver samtidig.
// ════════════════════════════════════════════════════════

import { tilstand, abonner } from './tilstand.js';
import { erAdmin } from './felles-admin.js';
import { grupperKlareForNesteRunde, baneTildelinger } from './utregning.js';
import { startNesteRunde, settPaLedigBane } from './drift-turnering.js';

const VENT = 700;           // ms etter siste endring før vi sjekker
const INNSENDER = 30000;    // så lenge etter en innsending telefonen hjelper til
let sistInnsendt = 0;
let timer = null;
let kjorer = false;
const forsokt = new Map();  // nøkkel → tidspunkt (ikke prøv det samme om igjen med en gang)

/** Kalles etter at denne telefonen har sendt inn eller godkjent et resultat. */
export function merkInnsending() {
  sistInnsendt = Date.now();
  planlegg();
}

function planlegg() {
  clearTimeout(timer);
  timer = setTimeout(kjor, VENT);
}

function nyttForsok(nokkel) {
  const sist = forsokt.get(nokkel) ?? 0;
  if (Date.now() - sist < 8000) return false;
  forsokt.set(nokkel, Date.now());
  return true;
}

async function kjor() {
  if (kjorer) return planlegg();
  const d = tilstand();
  if (!d.turnering) return;
  if (!erAdmin() && Date.now() - sistInnsendt > INNSENDER) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  kjorer = true;
  try {
    for (const g of grupperKlareForNesteRunde(d)) {
      if (!nyttForsok(`runde:${d.turnering.id}:${g.gruppe}:${g.fra}`)) continue;
      await startNesteRunde(d, g.gruppe, g.fra).catch(e => console.warn('[selvgående] runde', e));
    }
    for (const x of baneTildelinger(d)) {
      if (!nyttForsok(`bane:${x.kamp.id}`)) continue;
      await settPaLedigBane(d, x.kamp, x.bane).catch(e => console.warn('[selvgående] bane', e));
    }
  } finally {
    kjorer = false;
  }
}

/** Starter overvåkingen (kalles én gang fra app.js). */
export function startSelvgaende() {
  abonner(() => planlegg());
}
