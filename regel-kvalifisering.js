// ════════════════════════════════════════════════════════
// regel-kvalifisering.js — kampoppsett for kvalifiseringen
//
// En runde ser slik ut:
//   { runde: 1, kamper: [{ bane: 1, lag1: [a, b], lag2: [c, d] }], pause: [e, f] }
//
// Regler:
//   - 4 spillere per bane (2 mot 2)
//   - pausene fordeles jevnt (ingen får to pauser før alle har hatt én)
//   - ingen spiller med samme makker to ganger
//   - færrest mulig gjentatte motstandere
// ════════════════════════════════════════════════════════

import { SPILLERE_PER_BANE } from './config.js';
import { lagRng, stokk, nyttFro } from './regel-tilfeldig.js';

/** Hvor mange som spiller i hver runde. */
export function spillerePerRunde(antall, baner) {
  return Math.max(0, Math.min(baner * SPILLERE_PER_BANE, Math.floor(antall / SPILLERE_PER_BANE) * SPILLERE_PER_BANE));
}

/**
 * Hvor mange kamper hver spiller får.
 * → { min, maks, likt, pauserPerRunde, perRunde }
 */
export function kamperPerSpiller(antall, baner, runder) {
  const perRunde = spillerePerRunde(antall, baner);
  const pauserPerRunde = antall - perRunde;
  if (antall <= 0 || perRunde === 0) return { min: 0, maks: 0, likt: true, pauserPerRunde, perRunde };
  const totaltPauser = pauserPerRunde * runder;
  const fa = Math.floor(totaltPauser / antall);
  const mange = Math.ceil(totaltPauser / antall);
  return {
    min: runder - mange,
    maks: runder - fa,
    likt: totaltPauser % antall === 0,
    pauserPerRunde,
    perRunde,
  };
}

const parNokkel = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Lager oversikt over hvem som har spilt med og mot hvem. */
function byggHistorikk(runder) {
  const makkere = new Set();
  const motstandere = new Map();   // parNokkel → antall
  const kamper = new Map();        // spillerId → antall kamper
  const pauser = new Map();        // spillerId → antall pauser
  const pluss = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of runder ?? []) {
    for (const k of r.kamper ?? []) {
      makkere.add(parNokkel(k.lag1[0], k.lag1[1]));
      makkere.add(parNokkel(k.lag2[0], k.lag2[1]));
      for (const a of k.lag1) for (const b of k.lag2) pluss(motstandere, parNokkel(a, b));
      for (const s of [...k.lag1, ...k.lag2]) pluss(kamper, s);
    }
    for (const s of r.pause ?? []) pluss(pauser, s);
  }
  return { makkere, motstandere, kamper, pauser };
}

/** Velger hvem som har pause: de som har spilt flest kamper (likt: færrest pauser, så tilfeldig). */
function velgPause(spillere, antallPause, hist, rng) {
  if (antallPause <= 0) return [];
  const rangert = stokk(spillere, rng).sort((a, b) =>
    (hist.kamper.get(b) ?? 0) - (hist.kamper.get(a) ?? 0) ||
    (hist.pauser.get(a) ?? 0) - (hist.pauser.get(b) ?? 0));
  return rangert.slice(0, antallPause);
}

/** Ett forsøk på å sette opp en runde. Returnerer { kamper, poeng } (lavere poeng er bedre). */
function forsokRunde(spillende, baner, hist, rng) {
  // 1) Makkere: grådig, unngå gjentatte makkere
  const ledige = stokk(spillende, rng);
  const lag = [];
  let straff = 0;
  while (ledige.length >= 2) {
    const a = ledige.shift();
    let idx = ledige.findIndex(b => !hist.makkere.has(parNokkel(a, b)));
    if (idx === -1) { idx = 0; straff += 1000; }
    lag.push([a, ledige.splice(idx, 1)[0]]);
  }
  // 2) Kamper: grådig, færrest gjentatte motstandere
  const lagIgjen = stokk(lag, rng);
  const kamper = [];
  const motStraff = (l1, l2) => {
    let s = 0;
    for (const a of l1) for (const b of l2) s += hist.motstandere.get(parNokkel(a, b)) ?? 0;
    return s;
  };
  while (lagIgjen.length >= 2) {
    const l1 = lagIgjen.shift();
    let best = 0, bestS = Infinity;
    for (let i = 0; i < lagIgjen.length; i++) {
      const s = motStraff(l1, lagIgjen[i]);
      if (s < bestS) { bestS = s; best = i; }
      if (s === 0) break;
    }
    straff += bestS;
    kamper.push({ lag1: l1, lag2: lagIgjen.splice(best, 1)[0] });
  }
  return { kamper: kamper.slice(0, baner).map((k, i) => ({ bane: i + 1, ...k })), poeng: straff };
}

/** Legger en ferdig runde inn i historikken. */
function leggTil(hist, runde) {
  const pluss = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const k of runde.kamper) {
    hist.makkere.add(parNokkel(k.lag1[0], k.lag1[1]));
    hist.makkere.add(parNokkel(k.lag2[0], k.lag2[1]));
    for (const a of k.lag1) for (const b of k.lag2) pluss(hist.motstandere, parNokkel(a, b));
    for (const s of [...k.lag1, ...k.lag2]) pluss(hist.kamper, s);
  }
  for (const s of runde.pause) pluss(hist.pauser, s);
}

/**
 * Lager kampoppsett for runde fraRunde … tilRunde.
 *   spillere:   ids for alle som skal spille videre
 *   historikk:  runder som allerede er spilt (samme form som resultatet)
 *   fro:        valgfritt frø for gjentakbart resultat
 */
export function lagProgram({ spillere, baner, fraRunde = 1, tilRunde, historikk = [], fro, forsok = 300 }) {
  const rng = lagRng(fro);
  const hist = byggHistorikk(historikk);
  const perRunde = spillerePerRunde(spillere.length, baner);
  const runder = [];
  for (let nr = fraRunde; nr <= tilRunde; nr++) {
    const pause = velgPause(spillere, spillere.length - perRunde, hist, rng);
    const pauseSet = new Set(pause);
    const spillende = spillere.filter(s => !pauseSet.has(s));
    let best = null;
    for (let i = 0; i < forsok; i++) {
      const f = forsokRunde(spillende, baner, hist, rng);
      if (!best || f.poeng < best.poeng) best = f;
      if (best.poeng === 0) break;
    }
    const runde = { runde: nr, kamper: best ? best.kamper : [], pause };
    leggTil(hist, runde);
    runder.push(runde);
  }
  return runder;
}

/** Gjør om kamper (fra databasen) til runder, for bruk som historikk. */
export function runderFraKamper(kamper, alleSpillere = []) {
  const perRunde = new Map();
  for (const k of kamper) {
    if (!perRunde.has(k.runde)) perRunde.set(k.runde, []);
    perRunde.get(k.runde).push({ bane: k.bane, lag1: k.lag1, lag2: k.lag2 });
  }
  return [...perRunde.entries()].sort((a, b) => a[0] - b[0]).map(([runde, ks]) => {
    const spilte = new Set(ks.flatMap(k => [...k.lag1, ...k.lag2]));
    return { runde, kamper: ks, pause: alleSpillere.filter(s => !spilte.has(s)) };
  });
}

// ════════════════════════════════════════════════════════
// Kvalifisering i grupper: én gruppe per bane.
// Med 5 spillere i gruppen og 5 runder spiller alle med alle
// de andre én gang, og har én pause hver.
// ════════════════════════════════════════════════════════

/**
 * Fordeler spillere i like store grupper (i rekkefølgen de står).
 * 30 spillere / 6 grupper → 5, 5, 5, 5, 5, 5
 * 28 spillere / 6 grupper → 5, 5, 5, 5, 4, 4
 */
export function fordelIGrupper(ids, antallGrupper) {
  const n = Math.max(1, antallGrupper);
  const grunn = Math.floor(ids.length / n);
  const ekstra = ids.length % n;
  const grupper = [];
  let i = 0;
  for (let g = 0; g < n; g++) {
    const str = grunn + (g < ekstra ? 1 : 0);
    grupper.push(ids.slice(i, i + str));
    i += str;
  }
  return grupper;
}

/** Kamper per spiller når hver gruppe spiller på sin egen bane. */
export function kamperPerSpillerGrupper(storrelser, runder) {
  let min = Infinity, maks = 0, likt = true;
  for (const n of storrelser) {
    if (n < 4) { min = 0; likt = false; continue; }
    const k = kamperPerSpiller(n, 1, runder);
    min = Math.min(min, k.min);
    maks = Math.max(maks, k.maks);
    if (!k.likt) likt = false;
  }
  if (min === Infinity) min = 0;
  if (min !== maks) likt = false;
  return { min, maks, likt };
}

/** Poeng for et oppsett i én gruppe (lavere er bedre). */
function gruppePoeng(runder, historikk) {
  const alle = [...historikk, ...runder];
  const makkere = new Map(), mot = new Map();
  const pluss = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of alle) for (const k of r.kamper) {
    pluss(makkere, parNokkel(k.lag1[0], k.lag1[1]));
    pluss(makkere, parNokkel(k.lag2[0], k.lag2[1]));
    for (const a of k.lag1) for (const b of k.lag2) pluss(mot, parNokkel(a, b));
  }
  let p = 0;
  for (const v of makkere.values()) p += (v - 1) * 1000;
  for (const v of mot.values()) p += v * v;
  return p;
}

/**
 * Kampoppsett når kvalifiseringen spilles i grupper.
 *   grupper:   [[ids], [ids], …] — gruppe 1 spiller på bane 1 osv.
 *   historikk: runder som allerede er spilt (alle grupper)
 * → runder i samme form som lagProgram
 */
export function lagGruppeProgram({ grupper, fraRunde = 1, tilRunde, historikk = [], fro, forsok = 150 }) {
  const startFro = fro ?? nyttFro();
  const perGruppe = grupper.map((ids, g) => {
    if (ids.length < 4) return [];
    const sett = new Set(ids);
    const hist = historikk.map(r => ({
      runde: r.runde,
      kamper: r.kamper.filter(k => [...k.lag1, ...k.lag2].every(id => sett.has(id))),
      pause: (r.pause ?? []).filter(id => sett.has(id)),
    }));
    let best = null, bestP = Infinity;
    for (let i = 0; i < forsok; i++) {
      const forslag = lagProgram({ spillere: ids, baner: 1, fraRunde, tilRunde, historikk: hist, fro: startFro + g * 100003 + i, forsok: 40 });
      const p = gruppePoeng(forslag, hist);
      if (p < bestP) { bestP = p; best = forslag; }
    }
    return best ?? [];
  });
  const runder = [];
  for (let nr = fraRunde; nr <= tilRunde; nr++) {
    const kamper = [], pause = [];
    perGruppe.forEach((rs, g) => {
      const r = rs.find(x => x.runde === nr);
      if (!r) { pause.push(...grupper[g]); return; }
      for (const k of r.kamper) kamper.push({ bane: g + 1, gruppe: g + 1, lag1: k.lag1, lag2: k.lag2 });
      pause.push(...r.pause);
    });
    runder.push({ runde: nr, kamper, pause });
  }
  return runder;
}
