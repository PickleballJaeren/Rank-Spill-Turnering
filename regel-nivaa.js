// ════════════════════════════════════════════════════════
// regel-nivaa.js — deling i nivå 1 og 2, og puljer
//
// Nivå 1 får inntil 16 spillere og nivå 2 resten, slik at hvert
// nivå får 6, 7 eller 8 lag (12, 14 eller 16 spillere).
// Et lag utenfra teller med i nivået det legges i.
// ════════════════════════════════════════════════════════

import { MIN_LAG_PER_NIVAA, MAKS_LAG_PER_NIVAA } from './config.js';

const MIN = MIN_LAG_PER_NIVAA * 2;   // 12 spillere
const MAKS = MAKS_LAG_PER_NIVAA * 2; // 16 spillere

/** Er et nivå med så mange spillere gyldig (6–8 lag)? */
export function gyldigNivaa(antall) {
  return antall % 2 === 0 && antall >= MIN && antall <= MAKS;
}

/**
 * Foreslår antall spillere i nivå 1.
 *   totalt = alle spillere inkludert et eventuelt lag utenfra
 * 24 → 12, 26 → 14, 28 → 16, 30 → 16, 32 → 16
 */
export function foreslaaNivaa1(totalt) {
  for (let n = MAKS; n >= MIN; n -= 2) {
    if (totalt - n >= MIN) return n;
  }
  return Math.min(MAKS, Math.max(2, 2 * Math.ceil(totalt / 4)));
}

/** Sjekker en nivådeling og forklarer hva som er galt. */
export function sjekkDeling(totalt, nivaa1) {
  const nivaa2 = totalt - nivaa1;
  const feil = [];
  if (nivaa1 % 2 !== 0) feil.push('Nivå 1 må ha et partall spillere.');
  if (nivaa2 % 2 !== 0) feil.push('Nivå 2 må ha et partall spillere.');
  if (!gyldigNivaa(nivaa1)) feil.push(`Nivå 1 må ha ${MIN}–${MAKS} spillere (6–8 lag).`);
  if (!gyldigNivaa(nivaa2)) feil.push(`Nivå 2 må ha ${MIN}–${MAKS} spillere (6–8 lag).`);
  return { ok: feil.length === 0, feil, nivaa1, nivaa2, lag1: nivaa1 / 2, lag2: nivaa2 / 2 };
}

/**
 * Deler rangerte spillere i nivåer og puljer.
 *   rekkefolge:  spiller-ids i rangert rekkefølge (bare de som er med videre)
 *   nivaa1:      antall spillere i nivå 1 (inkludert lag utenfra hvis det er der)
 *   utenfraNivaa: 1, 2 eller null
 * → { n1: { A: [ids], B: [ids] }, n2: [ids], plass: Map(id → plass) }
 */
export function delINivaa({ rekkefolge, nivaa1, utenfraNivaa = null }) {
  const iNivaa1 = Math.max(0, nivaa1 - (utenfraNivaa === 1 ? 2 : 0));
  const n1 = rekkefolge.slice(0, iNivaa1);
  const n2 = rekkefolge.slice(iNivaa1);
  const lagTotalt = nivaa1 / 2;
  const lagA = Math.ceil(lagTotalt / 2);
  const A = n1.slice(0, lagA * 2);
  const B = n1.slice(lagA * 2);
  const plass = new Map(rekkefolge.map((id, i) => [id, i + 1]));
  return { n1: { A, B }, n2, plass };
}
