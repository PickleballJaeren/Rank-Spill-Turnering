// ════════════════════════════════════════════════════════
// drift-selvgaende.js — turneringen går videre av seg selv
//
//   Kvalifisering: når alle kampene i en gruppes runde har sendt inn
//   resultat, starter gruppens neste runde (innstillinger.autoRunde).
//   Gruppespill/sluttspill: ledige baner får neste kamp i køen
//   (innstillinger.autoBaner).
//   Alle faser: har begge lag sendt inn det samme resultatet, men ingen har
//   godkjent det (f.eks. fordi begge sendte samtidig), godkjennes det.
//
// Kjøres på telefonen som nettopp sendte inn et resultat, på admin-telefoner
// og på storskjermen (som alltid står på).
// Med krav til pause (innstillinger.minPause) kan en ledig bane vente på at
// lagene får pausen sin. Da settes en tidtaker, så kampen starter når pausen er over.
// Databasen sørger for at det bare skjer én gang, selv om flere
// telefoner prøver samtidig.
// ════════════════════════════════════════════════════════

import { tilstand, abonner } from './tilstand.js';
import { erAdmin } from './felles-admin.js';
import { grupperKlareForNesteRunde, baneTildelinger, nesteUthvilt, pauseKrav, klareForGodkjenning } from './utregning.js';
import { startNesteRunde, settPaLedigBane, autoGodkjenn } from './drift-turnering.js';

const VENT = 700;           // ms etter siste endring før vi sjekker
const INNSENDER = 30000;    // så lenge etter en innsending telefonen hjelper til
let sistInnsendt = 0;
let timer = null;
let pauseTimer = null;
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

/** Storskjermen står alltid på og hjelper alltid til. */
const erStorskjerm = () => typeof document !== 'undefined' && document.body?.classList.contains('storskjerm');

/** Skal denne enheten flytte turneringen videre nå? */
function skalHjelpe(d) {
  if (erAdmin() || erStorskjerm()) return true;
  // Innsenderen hjelper til en stund, og lenge nok til at en pause blir ferdig
  return Date.now() - sistInnsendt <= INNSENDER + pauseKrav(d) * 60000;
}

/** Venter en ledig bane på at lagene skal få pause? Sjekk igjen når pausen er over. */
function planleggPause(d) {
  clearTimeout(pauseTimer);
  pauseTimer = null;
  const t = nesteUthvilt(d);
  if (t === null) return;
  pauseTimer = setTimeout(planlegg, Math.max(1000, t - Date.now() + 1000));
}

async function kjor() {
  if (kjorer) return planlegg();
  const d = tilstand();
  if (!d.turnering) return;
  if (!skalHjelpe(d)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  kjorer = true;
  try {
    for (const x of klareForGodkjenning(d)) {
      if (!nyttForsok(`godkjenn:${x.kamp.id}:${x.kamp.versjon ?? 0}`)) continue;
      await autoGodkjenn(d, x.kamp, x.resultat).catch(e => console.warn('[selvgående] godkjenning', e));
    }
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
    planleggPause(tilstand());
  }
}

/** Starter overvåkingen (kalles én gang fra app.js). */
export function startSelvgaende() {
  abonner(() => planlegg());
}
