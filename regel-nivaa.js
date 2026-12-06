// ════════════════════════════════════════════════════════
// regel-nivaa.js — deling i nivå 1 og 2, og puljer
//
// Hvert nivå har 4–10 lag (8–20 spillere).
//   8–14 spillere:  ett nivå
//   16–22 spillere: to nivåer, så likt som mulig (nivå 1 størst)
//   24–32 spillere: nivå 1 inntil 16, nivå 2 resten (som før)
//   34–40 spillere: to nivåer, så likt som mulig
// Et lag utenfra teller med i nivået det legges i.
// ════════════════════════════════════════════════════════

import { MIN_LAG_PER_NIVAA, MAKS_LAG_PER_NIVAA } from './config.js';

const MIN = MIN_LAG_PER_NIVAA * 2;   // 8 spillere
const MAKS = MAKS_LAG_PER_NIVAA * 2; // 20 spillere

/** Er et nivå med så mange spillere gyldig (4–10 lag)? */
export function gyldigNivaa(antall) {
  return antall % 2 === 0 && antall >= MIN && antall <= MAKS;
}

/**
 * Foreslår antall spillere i nivå 1.
 *   totalt = alle spillere inkludert et eventuelt lag utenfra
 * 12 → 12 (ett nivå), 16 → 8, 20 → 10, 22 → 12, 24 → 12, 28 → 16, 32 → 16, 36 → 18
 */
export function foreslaaNivaa1(totalt) {
  const likt = () => Math.min(MAKS, 2 * Math.ceil(totalt / 4));
  if (totalt <= 14) return totalt;                 // ett nivå
  if (totalt <= 22 || totalt > 32) return likt();
  for (let n = 16; n >= 12; n -= 2) {              // 24–32: som før
    if (totalt - n >= 12) return n;
  }
  return likt();
}

/** Sjekker en nivådeling og forklarer hva som er galt. */
export function sjekkDeling(totalt, nivaa1) {
  const nivaa2 = totalt - nivaa1;
  const ettNivaa = nivaa2 === 0;
  const feil = [];
  if (nivaa1 % 2 !== 0) feil.push('Nivå 1 må ha et partall spillere.');
  if (nivaa2 % 2 !== 0) feil.push('Nivå 2 må ha et partall spillere.');
  if (!gyldigNivaa(nivaa1)) feil.push(`Nivå 1 må ha ${MIN}–${MAKS} spillere (${MIN / 2}–${MAKS / 2} lag).`);
  if (!ettNivaa && !gyldigNivaa(nivaa2)) feil.push(`Nivå 2 må ha ${MIN}–${MAKS} spillere (${MIN / 2}–${MAKS / 2} lag).`);
  return { ok: feil.length === 0, feil, nivaa1, nivaa2, lag1: nivaa1 / 2, lag2: nivaa2 / 2, ettNivaa };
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
