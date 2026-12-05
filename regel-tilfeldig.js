// ════════════════════════════════════════════════════════
// regel-tilfeldig.js — tilfeldige tall som kan gjentas
// Brukes av trekning og kampoppsett. Med samme frø (seed) blir
// resultatet likt, noe som gjør reglene enkle å teste.
// ════════════════════════════════════════════════════════

/** Lager en tilfeldig-funksjon (0 ≤ x < 1). Uten frø brukes Math.random. */
export function lagRng(fro) {
  if (fro === undefined || fro === null) return Math.random;
  let a = (Number(fro) >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Returnerer en stokket kopi av lista (Fisher–Yates). */
export function stokk(liste, rng = Math.random) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Et nytt tilfeldig frø (heltall). */
export function nyttFro() {
  return Math.floor(Math.random() * 2 ** 31);
}
