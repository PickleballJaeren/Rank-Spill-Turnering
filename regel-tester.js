// ════════════════════════════════════════════════════════
// regel-tester.js — tester for turneringsreglene
// Kjøres fra tester.html i nettleseren (eller med Node).
// ════════════════════════════════════════════════════════

import { validerResultat, TIL_11, TIL_15, sumFormat, autoPoeng } from './regel-kampformat.js';
import { lagProgram, kamperPerSpiller, lagGruppeProgram, fordelIGrupper, kamperPerSpillerGrupper } from './regel-kvalifisering.js';
import { kvalTabell, gruppeTabell } from './regel-rangering.js';
import { foreslaaNivaa1, delINivaa, sjekkDeling } from './regel-nivaa.js';
import { lagUtkast, fordelGrupper, byttSpillere, flyttedeSpillere } from './regel-lag.js';
import { alleMotAlle } from './regel-gruppespill.js';
import { oppsett, losOpp, sluttrangering } from './regel-sluttspill.js';
import { lagRng } from './regel-tilfeldig.js';

export function kjorTester(logg = console.log) {
  let ok = 0, feil = 0;
  const test = (navn, fn) => {
    try { fn(); ok++; logg(`✓ ${navn}`, true); }
    catch (e) { feil++; logg(`✗ ${navn}: ${e.message}`, false); }
  };
  const lik = (a, b, m = '') => {
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    if (sa !== sb) throw new Error(`${m} forventet ${sb}, fikk ${sa}`);
  };
  const sann = (v, m = '') => { if (!v) throw new Error(m || 'forventet sann'); };

  // ── Kampformat ──
  test('Til 11: gyldige resultater', () => {
    for (const [a, b] of [[11, 0], [11, 9], [9, 11], [12, 10], [14, 12], [15, 13], [15, 14]]) sann(validerResultat(TIL_11, a, b).ok, `${a}-${b}`);
  });
  test('Til 11: ugyldige resultater', () => {
    for (const [a, b] of [[11, 10], [10, 8], [12, 9], [16, 14], [15, 12], [11, 11], [13, 10]]) sann(!validerResultat(TIL_11, a, b).ok, `${a}-${b}`);
  });
  test('Til 15: maks 18', () => {
    sann(validerResultat(TIL_15, 15, 13).ok);
    sann(validerResultat(TIL_15, 18, 17).ok);
    sann(validerResultat(TIL_15, 17, 15).ok);
    sann(!validerResultat(TIL_15, 15, 14).ok);
    sann(!validerResultat(TIL_15, 19, 17).ok);
  });
  test('Fast poengsum 11', () => {
    const f = sumFormat(11);
    sann(validerResultat(f, 7, 4).ok);
    sann(!validerResultat(f, 7, 5).ok);
    lik(autoPoeng(f, 7), 4);
  });

  // ── Kvalifisering ──
  test('Kamper per spiller', () => {
    lik(kamperPerSpiller(30, 6, 5).likt, true);
    lik(kamperPerSpiller(30, 6, 5).min, 4);
    lik(kamperPerSpiller(24, 6, 5).min, 5);
    lik(kamperPerSpiller(26, 6, 5).likt, false);
    lik(kamperPerSpiller(28, 6, 5).likt, false);
    lik(kamperPerSpiller(28, 7, 5).likt, true);
    lik(kamperPerSpiller(32, 6, 4).likt, true);
  });
  test('Program 30 spillere: jevne pauser, ingen gjentatte makkere', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `s${i + 1}`);
    const runder = lagProgram({ spillere: ids, baner: 6, tilRunde: 5, fro: 42 });
    lik(runder.length, 5);
    const kamper = new Map(ids.map(i => [i, 0]));
    const makkere = new Set();
    for (const r of runder) {
      lik(r.kamper.length, 6, 'baner');
      lik(r.pause.length, 6, 'pauser');
      for (const k of r.kamper) {
        for (const l of [k.lag1, k.lag2]) {
          const n = [...l].sort().join('|');
          sann(!makkere.has(n), `gjentatt makker ${n}`);
          makkere.add(n);
        }
        for (const s of [...k.lag1, ...k.lag2]) kamper.set(s, kamper.get(s) + 1);
      }
    }
    sann([...kamper.values()].every(v => v === 4), 'alle 4 kamper');
  });
  test('Program 28 spillere: maks én kamp forskjell', () => {
    const ids = Array.from({ length: 28 }, (_, i) => `s${i + 1}`);
    const runder = lagProgram({ spillere: ids, baner: 6, tilRunde: 5, fro: 7 });
    const t = new Map(ids.map(i => [i, 0]));
    for (const r of runder) for (const k of r.kamper) for (const s of [...k.lag1, ...k.lag2]) t.set(s, t.get(s) + 1);
    const v = [...t.values()];
    sann(Math.max(...v) - Math.min(...v) <= 1);
  });
  test('Nytt program etter frafall bruker historikken', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `s${i + 1}`);
    const forste = lagProgram({ spillere: ids, baner: 6, tilRunde: 2, fro: 1 });
    const igjen = ids.filter(i => i !== 's3');
    const resten = lagProgram({ spillere: igjen, baner: 6, fraRunde: 3, tilRunde: 5, historikk: forste, fro: 2 });
    lik(resten[0].runde, 3);
    sann(resten.every(r => r.kamper.every(k => ![...k.lag1, ...k.lag2].includes('s3'))));
  });

  test('Grupper: 30 spillere gir 6 grupper à 5', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `s${i + 1}`);
    lik(fordelIGrupper(ids, 6).map(g => g.length), [5, 5, 5, 5, 5, 5]);
    lik(fordelIGrupper(ids.slice(0, 28), 6).map(g => g.length), [5, 5, 5, 5, 4, 4]);
    sann(kamperPerSpillerGrupper([5, 5, 5, 5, 5, 5], 5).likt);
    sann(!kamperPerSpillerGrupper([5, 5, 5, 5, 4, 4], 5).likt);
  });
  test('Grupper à 5: alle spiller med alle i gruppen én gang', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `s${i + 1}`);
    const grupper = fordelIGrupper(ids, 6);
    const runder = lagGruppeProgram({ grupper, tilRunde: 5, fro: 11 });
    const gruppeAv = new Map(grupper.flatMap((g, i) => g.map(id => [id, i + 1])));
    const makkere = new Map(ids.map(i => [i, new Set()]));
    const kamper = new Map(ids.map(i => [i, 0]));
    for (const r of runder) {
      lik(r.kamper.length, 6, 'én kamp per bane');
      for (const k of r.kamper) {
        sann([...k.lag1, ...k.lag2].every(id => gruppeAv.get(id) === k.gruppe), 'bare egen gruppe');
        lik(k.bane, k.gruppe, 'gruppe = bane');
        for (const [a, b] of [k.lag1, k.lag2]) { makkere.get(a).add(b); makkere.get(b).add(a); }
        for (const id of [...k.lag1, ...k.lag2]) kamper.set(id, kamper.get(id) + 1);
      }
    }
    sann([...makkere.values()].every(m => m.size === 4), 'fire ulike makkere');
    sann([...kamper.values()].every(v => v === 4), 'fire kamper hver');
  });

  // ── Rangering ──
  test('Kvalifiseringstabell: poeng, så poengforskjell', () => {
    const spillere = ['a', 'b', 'c', 'd'].map(id => ({ id, navn: id }));
    const kamper = [{ lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 9 } }];
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(rader.map(r => r.poeng), [11, 11, 9, 9]);
    lik(rader[0].diff, 2);
  });
  test('Kvalifiseringstabell: helt like uten lodd markeres', () => {
    const spillere = ['a', 'b', 'c', 'd'].map(id => ({ id, navn: id }));
    const kamper = [{ lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 9 } }];
    const { uavklart } = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(uavklart.length, 2);
    const med = kvalTabell({ spillere, kamper, format: TIL_11, lodd: { a: 0.2, b: 0.9, c: 0.5, d: 0.1 } });
    lik(med.uavklart.length, 0);
    lik(med.rader[0].id, 'b');
  });
  test('Gruppetabell: innbyrdes oppgjør avgjør', () => {
    const lag = ['x', 'y', 'z'].map(id => ({ id }));
    const kamper = [
      { lag1Id: 'x', lag2Id: 'y', resultat: { p1: 11, p2: 9 } },
      { lag1Id: 'y', lag2Id: 'z', resultat: { p1: 11, p2: 0 } },
      { lag1Id: 'z', lag2Id: 'x', resultat: { p1: 11, p2: 0 } },
    ];
    const { rader } = gruppeTabell({ lag, kamper });
    // alle har 1 seier; innbyrdes er like (1 hver) → poengforskjell avgjør
    lik(rader.map(r => r.id), ['y', 'z', 'x']);
  });

  // ── Nivå og lag ──
  test('Foreslått nivå 1', () => {
    lik([24, 26, 28, 30, 32].map(foreslaaNivaa1), [12, 14, 16, 16, 16]);
    sann(sjekkDeling(30, 16).ok);
    sann(!sjekkDeling(30, 18).ok);
  });
  test('Seedet sammensetting og grupper (16 i nivå 1)', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i + 1}`);
    const deling = delINivaa({ rekkefolge: ids, nivaa1: 16 });
    lik(deling.n1.A.length, 8);
    lik(deling.n2.length, 14);
    const u = lagUtkast({ deling, metoder: { 1: 'seedet', 2: 'seedet' } });
    lik(u[1][0].spillere, ['p1', 'p8']);
    lik(u[1][4].spillere, ['p9', 'p16']);
    lik(u[2][0].spillere, ['p17', 'p30']);
    const g = fordelGrupper(u[1], deling.plass);
    const iGruppe1 = u[1].filter(l => g.get(l.kode) === 1);
    lik(iGruppe1.length, 4);
    lik(iGruppe1.filter(l => l.pulje === 'A').length, 2, 'to fra pulje A');
    const g2 = fordelGrupper(u[2], deling.plass);
    lik(u[2].filter(l => g2.get(l.kode) === 1).length, 4, '7 lag: 4 i gruppe 1');
  });
  test('Lag utenfra i nivå 1 gir plass 1–14', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i + 1}`);
    const deling = delINivaa({ rekkefolge: ids, nivaa1: 16, utenfraNivaa: 1 });
    lik(deling.n1.B.length, 6);
    const u = lagUtkast({ deling, metoder: { 1: 'seedet', 2: 'tilfeldig' }, utenfra: { spillere: ['u1', 'u2'], nivaa: 1, gruppe: 2 }, rng: lagRng(3) });
    lik(u[1].length, 8);
    const g = fordelGrupper(u[1], deling.plass);
    lik(g.get('U'), 2);
  });
  test('Bytte spillere', () => {
    const ids = Array.from({ length: 28 }, (_, i) => `p${i + 1}`);
    const deling = delINivaa({ rekkefolge: ids, nivaa1: 16 });
    const u = lagUtkast({ deling, metoder: { 1: 'seedet', 2: 'seedet' } });
    const b = byttSpillere(u, 'p16', 'p17');
    sann(b[1].some(l => l.spillere.includes('p17')));
    lik(flyttedeSpillere(u, b).size, 2);
  });

  // ── Gruppespill og sluttspill ──
  test('Alle mot alle', () => {
    lik(alleMotAlle(['a', 'b', 'c', 'd']).length, 6);
    lik(alleMotAlle(['a', 'b', 'c']).length, 3);
  });
  test('Sluttspill 8 lag kryss', () => {
    const o = oppsett(8, 'kryss');
    const plasser = { 1: ['a1', 'a2', 'a3', 'a4'], 2: ['b1', 'b2', 'b3', 'b4'] };
    const res = { K1: { p1: 15, p2: 3 }, K2: { p1: 15, p2: 3 }, K3: { p1: 3, p2: 15 }, K4: { p1: 3, p2: 15 }, S1: { p1: 15, p2: 10 }, S2: { p1: 15, p2: 10 }, F: { p1: 15, p2: 13 }, B: { p1: 15, p2: 0 } };
    const los = losOpp(o, plasser, res);
    lik([los.get('S1').a, los.get('S1').b], ['a1', 'b2'], 'S1');
    lik([los.get('S2').a, los.get('S2').b], ['a2', 'b1'], 'S2');
    const r = sluttrangering(o, plasser, res);
    lik(r[0], { plass: 1, lagIds: ['a1'] });
    lik(r.find(x => x.plass === 5).lagIds.length, 4);
  });
  test('Sluttspill 7 lag kryss: nr. 1 gruppe 1 rett til semifinale', () => {
    const o = oppsett(7, 'kryss');
    const plasser = { 1: ['a1', 'a2', 'a3', 'a4'], 2: ['b1', 'b2', 'b3'] };
    const los = losOpp(o, plasser, { K2: { p1: 15, p2: 5 } });
    lik(los.get('S1').a, 'a1');
    lik(los.get('S1').b, 'b2');
  });
  test('Sluttspill 6 lag', () => {
    const o = oppsett(6, 'fast');
    const plasser = { 1: ['a1', 'a2', 'a3'], 2: ['b1', 'b2', 'b3'] };
    const res = { K1: { p1: 15, p2: 5 }, K2: { p1: 5, p2: 15 }, S1: { p1: 15, p2: 5 }, S2: { p1: 15, p2: 5 }, F: { p1: 15, p2: 5 }, B: { p1: 15, p2: 5 }, P5: { p1: 15, p2: 5 } };
    const r = sluttrangering(o, plasser, res);
    lik(r.map(x => x.lagIds[0]), ['a1', 'b1', 'a3', 'a2', 'b3', 'b2']);
  });

  logg(`\n${ok} bestått, ${feil} feilet`, feil === 0);
  return { ok, feil };
}
