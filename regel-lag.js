// ════════════════════════════════════════════════════════
// regel-lag.js — sette sammen lag, bytte spillere og fordele i grupper
//
// Et lagutkast ser slik ut:
//   { 1: [{ kode: 'A1', pulje: 'A', spillere: [a, b] }, …],
//     2: [{ kode: 'L1', pulje: null, spillere: [c, d] }, …] }
// Et lag utenfra har utenfra: true og en fast gruppe (1 eller 2).
// ════════════════════════════════════════════════════════

import { stokk } from './regel-tilfeldig.js';
import { MAKS_LAG_EN_GRUPPE } from './config.js';

/**
 * Setter sammen makkere i én blokk.
 *   seedet:    1+8, 2+7, 3+6, 4+5 (best med dårligst)
 *   tilfeldig: tilfeldig trekning
 */
export function settSammen(ids, metode, rng = Math.random) {
  const par = [];
  if (metode === 'tilfeldig') {
    const s = stokk(ids, rng);
    for (let i = 0; i + 1 < s.length; i += 2) par.push([s[i], s[i + 1]]);
    if (s.length % 2) par.push([s[s.length - 1], null]);
  } else {
    const n = ids.length;
    for (let i = 0; i < Math.floor(n / 2); i++) par.push([ids[i], ids[n - 1 - i]]);
    if (n % 2) par.push([ids[Math.floor(n / 2)], null]);
  }
  return par;
}

/** Lagets samlede rangering Σ (lavest er best). Lag utenfra regnes sist. */
export function sigma(lag, plass) {
  if (lag.utenfra) return Infinity;
  return lag.spillere.reduce((s, id) => s + (id ? (plass.get(id) ?? 99) : 99), 0);
}

/** Beste enkeltspiller på laget (lavest plass). */
export function beste(lag, plass) {
  if (lag.utenfra) return Infinity;
  return Math.min(...lag.spillere.map(id => (id ? (plass.get(id) ?? 99) : 99)));
}

/** Sorterer lag etter Σ, så beste enkeltspiller. */
export function sorterLag(lag, plass) {
  return [...lag].sort((a, b) => sigma(a, plass) - sigma(b, plass) || beste(a, plass) - beste(b, plass));
}

/** Gir lagene koder (A1…, B1…, L1…) i rekkefølge etter Σ innen hver pulje. */
function gikoder(lag, prefiks, plass) {
  return sorterLag(lag, plass).map((l, i) => ({ ...l, kode: l.utenfra ? 'U' : `${prefiks}${i + 1}` }));
}

/**
 * Lager et lagutkast for begge nivåer.
 *   deling:   fra regel-nivaa.delINivaa
 *   metoder:  { 1: 'seedet' | 'tilfeldig', 2: … }
 *   utenfra:  { spillere: [id, id], nivaa, gruppe } eller null
 */
export function lagUtkast({ deling, metoder, utenfra = null, rng = Math.random }) {
  const { n1, n2, plass } = deling;
  const tilLag = (par, pulje) => par.map(([a, b]) => ({ pulje, spillere: [a, b] }));
  let A = tilLag(settSammen(n1.A, metoder[1], rng), 'A');
  let B = tilLag(settSammen(n1.B, metoder[1], rng), 'B');
  let L = tilLag(settSammen(n2, metoder[2], rng), null);
  if (utenfra?.spillere?.length === 2) {
    const u = { pulje: utenfra.nivaa === 1 ? 'B' : null, spillere: [...utenfra.spillere], utenfra: true, gruppe: utenfra.gruppe };
    if (utenfra.nivaa === 1) B.push(u); else L.push(u);
  }
  A = gikoder(A, 'A', plass);
  B = gikoder(B, 'B', plass);
  L = gikoder(L, 'L', plass);
  return { 1: [...A, ...B], 2: L };
}

/** Bytter to spillere i utkastet (hvor som helst). Returnerer et nytt utkast. */
export function byttSpillere(utkast, idA, idB) {
  const kopi = { 1: utkast[1].map(l => ({ ...l, spillere: [...l.spillere] })), 2: utkast[2].map(l => ({ ...l, spillere: [...l.spillere] })) };
  const finn = id => {
    for (const n of [1, 2]) for (const l of kopi[n]) {
      const i = l.spillere.indexOf(id);
      if (i !== -1) return { l, i };
    }
    return null;
  };
  const a = finn(idA), b = finn(idB);
  if (!a || !b || idA === idB) return utkast;
  a.l.spillere[a.i] = idB;
  b.l.spillere[b.i] = idA;
  return kopi;
}

/**
 * Fordeler lag i to grupper fram og tilbake etter Σ:
 * G1, G2, G2, G1, G1, G2, G2, G1 …  Gruppe 1 får det ekstra laget ved oddetall.
 * Med 4–5 lag spilles det i én gruppe.
 * Med 6–7 lag kan admin velge én gruppe (enGruppe), så alle møter alle.
 * Lag utenfra står i gruppen admin har valgt (ved én gruppe: gruppe 1).
 * → Map(lag → gruppe)  (nøkkel = lagets kode)
 */
export function fordelGrupper(lag, plass, { enGruppe = false } = {}) {
  const n = lag.length;
  // Få lag: alle i én gruppe (alle mot alle) gir flere kamper og en riktigere tabell
  if (n <= MAKS_LAG_EN_GRUPPE || (enGruppe && kanSpilleIEnGruppe(n))) return new Map(lag.map(l => [l.kode, 1]));
  const kap = { 1: Math.ceil(n / 2), 2: Math.floor(n / 2) };
  const ut = new Map();
  for (const l of lag) {
    if (l.utenfra && (l.gruppe === 1 || l.gruppe === 2)) {
      ut.set(l.kode, l.gruppe);
      kap[l.gruppe]--;
    }
  }
  const monster = [1, 2, 2, 1];
  let steg = 0;
  for (const l of sorterLag(lag.filter(x => !ut.has(x.kode)), plass)) {
    let g = monster[steg % 4];
    steg++;
    if (kap[g] <= 0) g = g === 1 ? 2 : 1;
    ut.set(l.kode, g);
    kap[g]--;
  }
  return ut;
}

/** Kan admin velge én gruppe (alle mot alle) for så mange lag? */
export function kanSpilleIEnGruppe(antallLag) {
  return antallLag === 6 || antallLag === 7;
}

/** Kamper per lag og totalt i gruppespillet, med én eller to grupper. → { perLag: [min, maks], totalt } */
export function gruppeKamper(antallLag, enGruppe) {
  const alle = (n) => (n * (n - 1)) / 2;
  if (enGruppe || antallLag <= MAKS_LAG_EN_GRUPPE) return { perLag: [antallLag - 1, antallLag - 1], totalt: alle(antallLag) };
  const a = Math.ceil(antallLag / 2), b = Math.floor(antallLag / 2);
  return { perLag: [b - 1, a - 1], totalt: alle(a) + alle(b) };
}

/** Spillere som står et annet sted enn i det opprinnelige forslaget. */
export function flyttedeSpillere(forslag, utkast) {
  const plassering = u => {
    const m = new Map();
    for (const n of [1, 2]) for (const l of u[n] ?? []) l.spillere.forEach((id, i) => id && m.set(id, `${n}|${l.kode}`));
    return m;
  };
  const f = plassering(forslag), n = plassering(utkast);
  const ut = new Set();
  for (const [id, sted] of n) if (f.get(id) !== sted) ut.add(id);
  return ut;
}
