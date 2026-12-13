// ════════════════════════════════════════════════════════
// regel-tester.js — tester for turneringsreglene
// Kjøres fra tester.html i nettleseren (eller med Node).
// ════════════════════════════════════════════════════════

import { validerResultat, TIL_11, TIL_15, sumFormat, autoPoeng, foreslaMotpoeng, skalAutoGodkjennes, enigeResultat } from './regel-kampformat.js';
import { lagProgram, kamperPerSpiller, lagGruppeProgram, fordelIGrupper, kamperPerSpillerGrupper } from './regel-kvalifisering.js';
import { kvalTabell, gruppeTabell } from './regel-rangering.js';
import { modusValg } from './regel-sluttspill.js';
import { foreslaaNivaa1, delINivaa, sjekkDeling } from './regel-nivaa.js';
import { lagUtkast, fordelGrupper, byttSpillere, flyttedeSpillere, gruppeKamper } from './regel-lag.js';
import { alleMotAlle } from './regel-gruppespill.js';
import { oppsett, losOpp, sluttrangering, etterfolgere } from './regel-sluttspill.js';
import { lagRng } from './regel-tilfeldig.js';
import { velgTall } from './felles-poengvelger.js';
import { visningerNa, kvalBaner, kvalTabellDelt, sluttKolonner, pall, sisteResultater, lagBaner } from './utregning-storskjerm.js';
import { kampForLedigeBaner, baneNivaa, nesteUthvilt, kampStatus, venterGodkjenning, rundeStatus, kvalResultat, sluttData, kanRettes, nesteKamper, banerOversikt, gruppeRundeStatus, grupperKlareForNesteRunde, baneTildelinger, minNeste, rundeSpennTekst, klareForGodkjenning, tilBekreftelse, venterPaMeg, planNyttProgram } from './utregning.js';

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
  test('Kvalifiseringstabell: seire først, så poeng', () => {
    const spillere = ['a', 'b', 'c', 'd'].map(id => ({ id, navn: id }));
    const kamper = [{ lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 9 } }];
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(rader.map(r => r.seire), [1, 1, 0, 0]);
    lik(rader[0].diff, 2);
  });
  test('Kvalifiseringstabell: fire seire slår fire tap med mange poeng', () => {
    const spillere = ['t', 'x', 'v', 'y', 'a', 'b', 'c', 'd'].map(id => ({ id, navn: id }));
    const kamper = [];
    for (let i = 0; i < 4; i++) kamper.push({ lag1: ['t', 'x'], lag2: ['a', 'b'], resultat: { p1: 13, p2: 15 } });
    for (let i = 0; i < 4; i++) kamper.push({ lag1: ['v', 'y'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 0 } });
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11 });
    const plass = id => rader.findIndex(r => r.id === id);
    sann(plass('v') < plass('t'), 'vinneren foran taperen');
    lik(rader.slice(0, 4).map(r => r.seire), [4, 4, 4, 4]);
  });
  test('Kvalifiseringstabell: like mange seire → flest poeng foran', () => {
    const spillere = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, navn: id }));
    const kamper = [
      { lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 13, p2: 11 } },
      { lag1: ['e', 'f'], lag2: ['g', 'h'], resultat: { p1: 11, p2: 0 } },
    ];
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(rader.slice(0, 2).map(r => r.id).sort(), ['a', 'b']);
    lik(rader.slice(4, 6).map(r => r.id).sort(), ['c', 'd'], 'taper med 11 poeng foran taper med 0');
  });
  test('Fast poengsum: seire først, så poeng', () => {
    const spillere = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, navn: id }));
    const kamper = [
      { lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 6, p2: 5 } },
      { lag1: ['e', 'f'], lag2: ['g', 'h'], resultat: { p1: 4, p2: 7 } },
    ];
    const { rader } = kvalTabell({ spillere, kamper, format: sumFormat(11) });
    lik(rader.slice(0, 4).map(r => r.id).sort(), ['a', 'b', 'g', 'h']);
    lik(rader[0].poeng, 7);
    lik(rader[4].poeng, 5);
  });
  test('Snitt: én kamp gir ikke førsteplass', () => {
    const spillere = ['a', 'b', 'c', 'd', 'sen', 'z'].map(id => ({ id, navn: id }));
    const kamper = [];
    for (let i = 0; i < 4; i++) kamper.push({ lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 5 } });
    kamper.push({ lag1: ['sen', 'z'], lag2: ['c', 'd'], resultat: { p1: 15, p2: 13 } });
    const { rader, minKamper } = kvalTabell({ spillere, kamper, format: TIL_11, snitt: true });
    lik(minKamper, 3);
    sann(rader.find(r => r.id === 'sen').fa, 'sen er merket');
    lik(rader.slice(0, 2).map(r => r.id).sort(), ['a', 'b']);
    lik(rader.findIndex(r => r.id === 'sen') >= 4, true, 'sen står etter de med nok kamper');
  });
  test('Plass i gruppen først: alle vinnere, så alle toere', () => {
    // Gruppe 1 har lave poeng, gruppe 2 høye. Samlet ville hele gruppe 2 kommet først.
    const spillere = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, navn: id }));
    const gruppeAv = new Map([['a', 1], ['b', 1], ['c', 1], ['d', 1], ['e', 2], ['f', 2], ['g', 2], ['h', 2]]);
    const kamper = [
      { lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 0 } },
      { lag1: ['a', 'c'], lag2: ['b', 'd'], resultat: { p1: 11, p2: 0 } },
      { lag1: ['e', 'f'], lag2: ['g', 'h'], resultat: { p1: 15, p2: 13 } },
      { lag1: ['e', 'g'], lag2: ['f', 'h'], resultat: { p1: 15, p2: 13 } },
    ];
    const samlet = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(samlet.rader.slice(0, 2).map(r => r.id).sort(), ['a', 'e']);
    lik(samlet.rader[2].id, 'f', 'samlet: f (1 seier, 28 p) foran b (1 seier, 11 p)');
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11, gruppeAv });
    lik(rader.map(r => r.gruppePlass), [1, 1, 2, 2, 3, 3, 4, 4]);
    lik(rader.slice(0, 2).map(r => r.id), ['e', 'a'], 'vinnerne: e har flest poeng');
    lik(rader.slice(2, 4).map(r => r.gruppe).sort(), [1, 2], 'én toer fra hver gruppe');
  });
  test('Plass i gruppen: trukket spiller teller ikke', () => {
    const spillere = [{ id: 'a', navn: 'a', status: 'trukket' }, ...['b', 'c', 'd'].map(id => ({ id, navn: id }))];
    const gruppeAv = new Map([['a', 1], ['b', 1], ['c', 1], ['d', 1]]);
    const kamper = [{ lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 11, p2: 3 } }];
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11, gruppeAv });
    lik(rader.find(r => r.id === 'b').gruppePlass, 1);
    lik(rader[rader.length - 1].id, 'a');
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

  test('Rangering: poengforskjell før poeng (nye turneringer)', () => {
    const spillere = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, navn: id }));
    const kamper = [
      { lag1: ['a', 'b'], lag2: ['c', 'd'], resultat: { p1: 15, p2: 13 } },
      { lag1: ['e', 'f'], lag2: ['g', 'h'], resultat: { p1: 11, p2: 0 } },
    ];
    const ny = kvalTabell({ spillere, kamper, format: TIL_11, forskjellForst: true });
    lik(ny.rader.slice(0, 2).map(r => r.id).sort(), ['e', 'f'], '11–0 foran 15–13');
    const gammel = kvalTabell({ spillere, kamper, format: TIL_11 });
    lik(gammel.rader.slice(0, 2).map(r => r.id).sort(), ['a', 'b'], 'eldre turneringer uendret');
  });

  // ── Likhet: seire → poengforskjell → innbyrdes → poeng → lodd ──
  const like = (ids, ...kamper) => ({ spillere: ids.map(id => ({ id, navn: id })), kamper });
  const K = (lag1, lag2, p1, p2) => ({ lag1, lag2, resultat: { p1, p2 } });
  const fyll = n => Array.from({ length: n }, (_, i) => `f${i + 1}`);

  test('Likhet: innbyrdes oppgjør avgjør før poeng', () => {
    // x og y: 1 seier, poengforskjell 0. x slo y. y har flest poeng (24 mot 20).
    const d = like(['x', 'y', ...fyll(8)],
      K(['x', 'f1'], ['y', 'f2'], 11, 9),
      K(['y', 'f3'], ['f4', 'f5'], 15, 13),
      K(['x', 'f6'], ['f7', 'f8'], 9, 11));
    const ny = kvalTabell({ ...d, format: TIL_11, forskjellForst: true });
    const plass = (r, id) => r.rader.findIndex(x => x.id === id);
    sann(plass(ny, 'x') < plass(ny, 'y'), 'x vant innbyrdes');
    sann(!ny.uavklart.some(g => g.includes('x')), 'ikke uavklart');
    const gammel = kvalTabell({ ...d, format: TIL_11 });
    sann(plass(gammel, 'y') < plass(gammel, 'x'), 'eldre turneringer: poeng først, uten innbyrdes');
  });

  test('Likhet: tre like – den som skiller seg ut får plassen, de to andre sammenlignes på nytt', () => {
    // a, b og c: 3 seire og +2 hver. Innbyrdes (alle tre): a +2, b −1, c −1.
    // Mellom b og c: b slo c. c har flest poeng, men innbyrdes kommer før poeng.
    const d = like(['a', 'b', 'c', ...fyll(20)],
      K(['a', 'f1'], ['b', 'f2'], 11, 9),
      K(['a', 'f3'], ['b', 'f4'], 11, 9),
      K(['c', 'f5'], ['a', 'f6'], 11, 9),
      K(['a', 'f7'], ['c', 'f8'], 11, 9),
      K(['b', 'f9'], ['c', 'f10'], 11, 9),
      K(['b', 'f11'], ['f12', 'f13'], 11, 9),
      K(['b', 'f14'], ['f12', 'f13'], 11, 9),
      K(['c', 'f15'], ['f12', 'f13'], 15, 13),
      K(['c', 'f16'], ['f12', 'f13'], 15, 13),
      K(['a', 'f17'], ['f18', 'f19'], 9, 11));
    const { rader } = kvalTabell({ ...d, format: TIL_11, forskjellForst: true });
    const abc = rader.filter(r => ['a', 'b', 'c'].includes(r.id));
    lik(abc.map(r => [r.seire, r.diff]), [[3, 2], [3, 2], [3, 2]], 'like på seire og forskjell');
    lik(abc.map(r => r.id), ['a', 'b', 'c']);
  });

  test('Likhet innad i en gruppe meldes som uavklart, og lodd avgjør gruppeplassen', () => {
    // Gruppe 1: a og b har slått hverandre én gang hver og står helt likt
    const spillere = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(id => ({ id, navn: id }));
    const gruppeAv = new Map([['a', 1], ['b', 1], ['c', 1], ['d', 1], ['e', 2], ['f', 2], ['g', 2], ['h', 2]]);
    const kamper = [K(['a', 'c'], ['b', 'd'], 11, 7), K(['b', 'c'], ['a', 'd'], 11, 7), K(['e', 'f'], ['g', 'h'], 11, 2)];
    const uten = kvalTabell({ spillere, kamper, format: TIL_11, forskjellForst: true, gruppeAv });
    sann(uten.uavklart.some(g => g.includes('a') && g.includes('b')), 'a og b må ha lodd');
    const med = kvalTabell({ spillere, kamper, format: TIL_11, forskjellForst: true, gruppeAv, lodd: { a: 0.1, b: 0.9, e: 0.5, f: 0.4, g: 0.3, h: 0.2 } });
    const gp = id => med.rader.find(r => r.id === id).gruppePlass;
    sann(gp('b') < gp('a'), 'b vant loddet');
    sann(!med.uavklart.some(g => g.includes('a')), 'avklart etter lodd');
  });

  test('På tvers av grupper: samme plass sammenlignes på seire, poengforskjell, poeng', () => {
    // Treerne fra to grupper: like seire og forskjell, p3 har flest poeng
    const spillere = ['p1', 'p2', 'p3', 'p4', 'q1', 'q2', 'q3', 'q4'].map(id => ({ id, navn: id }));
    const gruppeAv = new Map([['p1', 1], ['p2', 1], ['p3', 1], ['p4', 1], ['q1', 2], ['q2', 2], ['q3', 2], ['q4', 2]]);
    const kamper = [
      K(['p1', 'p2'], ['p3', 'p4'], 11, 3), K(['p1', 'p3'], ['p2', 'p4'], 15, 13),
      K(['q1', 'q2'], ['q3', 'q4'], 11, 3), K(['q1', 'q3'], ['q2', 'q4'], 11, 9),
    ];
    const { rader } = kvalTabell({ spillere, kamper, format: TIL_11, forskjellForst: true, gruppeAv });
    lik(rader.map(r => r.gruppePlass), [1, 1, 2, 2, 3, 3, 4, 4]);
    const treere = rader.filter(r => r.gruppePlass === 3);
    lik(treere.map(r => [r.seire, r.diff]), [[1, -6], [1, -6]]);
    lik(treere.map(r => r.id), ['p3', 'q3'], 'p3 har 28 poeng, q3 har 14');
  });

  test('Sluttspill 4–10 lag: alle lag får plass, og rangeringen går opp', () => {
    for (let n = 4; n <= 10; n++) {
      const gr1 = n <= 5 ? n : Math.ceil(n / 2), gr2 = n <= 5 ? 0 : n - gr1;
      const plasser = { 1: Array.from({ length: gr1 }, (_, i) => `a${i + 1}`), 2: Array.from({ length: gr2 }, (_, i) => `b${i + 1}`) };
      for (const modus of modusValg(n)) {
        const o = oppsett(n, modus);
        sann(o.kamper.length, `${n} ${modus} har kamper`);
        const res = Object.fromEntries(o.kamper.map(k => [k.kode, { p1: 11, p2: 5 }]));
        const r = sluttrangering(o, plasser, res);
        const alle = r.flatMap(x => x.lagIds);
        lik(alle.length, n, `${n} lag ${modus}: alle rangert`);
        lik(new Set(alle).size, n, `${n} lag ${modus}: ingen dobbelt`);
        lik(r[0].plass, 1);
      }
    }
  });

  test('Semifinaler direkte (6–7 lag): aldri to lag fra samme gruppe i semifinalen', () => {
    for (const n of [6, 7]) {
      const o = oppsett(n, 'semi');
      for (const k of o.kamper.filter(x => x.runde === 'semi')) sann(k.a.g !== k.b.g, `${n} lag ${k.kode}`);
    }
  });

  test('4–5 lag spiller i én gruppe', () => {
    const plass = new Map();
    const lag = n => Array.from({ length: n }, (_, i) => ({ kode: `L${i + 1}`, spillere: [`x${i}`, `y${i}`] }));
    lik([...fordelGrupper(lag(5), plass).values()], [1, 1, 1, 1, 1]);
    lik([...fordelGrupper(lag(6), plass).values()].filter(g => g === 1).length, 3);
  });

  // ── Nivå og lag ──
  test('Foreslått nivå 1', () => {
    lik([24, 26, 28, 30, 32].map(foreslaaNivaa1), [12, 14, 16, 16, 16], 'uendret for 24–32');
    lik([8, 12, 14, 16, 18, 20, 22, 34, 36, 40].map(foreslaaNivaa1), [8, 12, 14, 8, 10, 10, 12, 18, 18, 20]);
    sann(sjekkDeling(30, 16).ok);
    sann(!sjekkDeling(30, 22).ok, '11 lag er for mange');
    sann(sjekkDeling(12, 12).ok && sjekkDeling(12, 12).ettNivaa, 'ett nivå');
    for (let n = 8; n <= 40; n += 2) sann(sjekkDeling(n, foreslaaNivaa1(n)).ok, `${n} spillere`);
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

  test('Sluttspill: lag i spilte kamper låses', () => {
    const o = oppsett(8, 'kryss');
    const plasser = { 1: ['a1', 'a2', 'a3', 'a4'], 2: ['b1', 'b2', 'b3', 'b4'] };
    const res = { K1: { p1: 15, p2: 3 }, K3: { p1: 15, p2: 3 }, S1: { p1: 15, p2: 10 } };
    // K1 rettes i ettertid slik at b4 vinner, men S1 er spilt mellom a1 og a3
    const rettet = { ...res, K1: { p1: 3, p2: 15 } };
    const los = losOpp(o, plasser, rettet, { S1: { a: 'a1', b: 'a3' } });
    lik([los.get('S1').a, los.get('S1').b], ['a1', 'a3']);
    lik(los.get('S1').vinner, 'a1');
    lik(etterfolgere(o, 'K1').map(k => k.kode), ['S1']);
    lik(etterfolgere(o, 'S1').map(k => k.kode), ['F', 'B']);
  });

  // ── Poengføring ──
  test('Foreslå motstanderens poeng (til 11)', () => {
    lik([0, 7, 9, 10, 11, 12, 13, 14, 15].map(t => foreslaMotpoeng(TIL_11, t)), [11, 11, 11, 12, null, 10, 11, 12, null]);
    lik([13, 14, 16, 17, 18].map(t => foreslaMotpoeng(TIL_15, t)), [15, 16, 14, 15, null]);
    lik(foreslaMotpoeng(sumFormat(11), 7), null);
    for (const t of [0, 7, 10, 12, 14]) sann(validerResultat(TIL_11, t, foreslaMotpoeng(TIL_11, t)).ok, `${t}`);
  });
  test('Poengvelger: forslag merkes AUTO og kan endres', () => {
    let v = velgTall(TIL_11, { p1: null, p2: null, aktiv: 1 }, 7);
    lik([v.p1, v.p2, v.auto, v.aktiv], [7, 11, 2, 1]);
    v = velgTall(TIL_11, v, 13);                       // ombestemmer seg: 13 → foreslår 11
    lik([v.p1, v.p2, v.auto], [13, 11, 2]);
    v = velgTall(TIL_11, v, 11);                       // 11 kan ikke regnes ut → hopp til lag 2
    lik([v.p1, v.p2, v.auto, v.aktiv], [11, null, null, 2]);
    v = velgTall(TIL_11, { ...v, aktiv: 2 }, 6);       // lag 2 = 6, lag 1 står
    lik([v.p1, v.p2], [11, 6]);
    v = velgTall(TIL_11, { p1: 9, p2: null, aktiv: 2 }, 4); // valgt selv på begge sider: ingen endring på lag 1
    lik([v.p1, v.p2], [9, 4]);
  });

  // ── Godkjenning ──
  test('Automatisk godkjenning når begge lag er enige', () => {
    const l1 = ['a', 'b'], l2 = ['c', 'd'];
    sann(skalAutoGodkjennes([{ p1: 11, p2: 7, avId: 'a' }], { p1: 11, p2: 7, avId: 'c' }, l1, l2));
    sann(!skalAutoGodkjennes([{ p1: 11, p2: 7, avId: 'a' }], { p1: 11, p2: 7, avId: 'b' }, l1, l2), 'samme lag');
    sann(!skalAutoGodkjennes([{ p1: 11, p2: 7, avId: 'a' }], { p1: 11, p2: 8, avId: 'c' }, l1, l2), 'ulikt');
    sann(!skalAutoGodkjennes([{ p1: 11, p2: 7, avId: 'a' }], { p1: 11, p2: 7, avId: null }, l1, l2), 'ukjent');
    sann(!skalAutoGodkjennes([{ p1: 11, p2: 7, avId: 'x' }], { p1: 11, p2: 7, avId: 'c' }, l1, l2), 'utenforstående');
  });
  test('Status: sen innsending gjør ikke godkjent kamp ugodkjent', () => {
    lik(kampStatus({ status: 'planlagt', forslag: [] }), 'planlagt');
    lik(kampStatus({ status: 'planlagt', forslag: [{ p1: 11, p2: 3 }] }), 'venter');
    lik(kampStatus({ status: 'venter' }), 'venter', 'eldre data');
    lik(kampStatus({ status: 'godkjent', forslag: [{ p1: 11, p2: 3 }, { p1: 11, p2: 4 }] }), 'godkjent');
    const d = { turnering: { aktivRunde: 1 }, kamper: [
      { id: 'k1', fase: 'kval', runde: 1, bane: 1, lag1: [], lag2: [], status: 'godkjent', resultat: { p1: 11, p2: 3 }, forslag: [{ p1: 11, p2: 4 }] },
      { id: 'k2', fase: 'kval', runde: 1, bane: 2, lag1: [], lag2: [], status: 'planlagt', forslag: [{ p1: 11, p2: 4 }] },
      { id: 'k3', fase: 'kval', runde: 1, bane: 3, lag1: [], lag2: [], status: 'planlagt', forslag: [] },
    ] };
    lik(venterGodkjenning(d).map(k => k.id), ['k2']);
    const r = rundeStatus(d, 1);
    lik([r.innsendt, r.godkjent], [2, 1]);
  });

  // ── Turnering i sluttspill: retting, baner ──
  const sluttTurnering = () => {
    const lag = [];
    for (const g of [1, 2]) for (let p = 1; p <= 4; p++) lag.push({ id: `g${g}p${p}`, nivaa: 1, gruppe: g, kode: `${g === 1 ? 'A' : 'B'}${p}`, spillere: [`s${g}${p}a`, `s${g}${p}b`] });
    const kamper = [];
    let n = 0;
    for (const g of [1, 2]) {
      const ids = lag.filter(l => l.gruppe === g).map(l => l.id);
      for (const k of alleMotAlle(ids)) {
        // laget med lavest nummer vinner alltid → plass 1–4 i rekkefølge
        const p1 = ids.indexOf(k.lag1Id) < ids.indexOf(k.lag2Id) ? 11 : 5;
        kamper.push({ id: `gk${n++}`, fase: 'gruppe', nivaa: 1, gruppe: g, runde: k.runde, lag1Id: k.lag1Id, lag2Id: k.lag2Id, status: 'godkjent', resultat: { p1, p2: p1 === 11 ? 5 : 11 } });
      }
    }
    for (const [i, kode] of ['K1', 'K2', 'K3', 'K4', 'S1', 'S2', 'F', 'B'].entries()) {
      kamper.push({ id: kode, fase: 'slutt', nivaa: 1, kode, rekkefolge: i, status: 'planlagt', forslag: [] });
    }
    return { turnering: { fase: 'sluttspill', sluttspill: { 1: { modus: 'kryss' } }, innstillinger: { baner: 3 }, lodd: {} }, lag, kamper, spillere: [] };
  };
  test('Retting låst: gruppespill etter at sluttspillet har startet', () => {
    const d = sluttTurnering();
    sann(!kanRettes(d, d.kamper[0]).ok);
    sann(kanRettes(d, d.kamper.find(k => k.kode === 'K1')).ok, 'ikke godkjent kan alltid registreres');
  });
  test('Retting i sluttspill: poeng kan rettes, vinner ikke når neste kamp er spilt', () => {
    const d = sluttTurnering();
    const sett = (kode, data) => { d.kamper = d.kamper.map(k => (k.kode === kode ? { ...k, ...data } : k)); };
    sett('K1', { status: 'godkjent', resultat: { p1: 15, p2: 3 }, lag1Id: 'g1p1', lag2Id: 'g2p4' });
    sett('K3', { status: 'godkjent', resultat: { p1: 15, p2: 3 }, lag1Id: 'g1p3', lag2Id: 'g2p2' });
    sann(kanRettes(d, d.kamper.find(k => k.kode === 'K1'), { p1: 3, p2: 15 }).ok, 'S1 ikke spilt ennå');
    sett('S1', { forslag: [{ p1: 15, p2: 10 }] });
    const k1 = d.kamper.find(k => k.kode === 'K1');
    sann(kanRettes(d, k1, { p1: 15, p2: 7 }).ok, 'samme vinner');
    sann(!kanRettes(d, k1, { p1: 7, p2: 15 }).ok, 'ny vinner');
    lik(sluttData(d, 1).los.get('S1').a, 'g1p1');
  });
  test('Baner: neste kamper uten at et lag står to ganger', () => {
    const d = sluttTurnering();
    const neste = nesteKamper(d);
    lik(neste.map(k => k.kode), ['K1', 'K2', 'K3', 'K4'], 'kvartfinalene er klare, semifinalene ikke');
    d.kamper = d.kamper.map(k => (k.kode === 'K1' ? { ...k, bane: 2, igang: true } : k));
    lik(banerOversikt(d).map(b => b.kamp?.kode ?? null), [null, 'K1', null]);
    lik(nesteKamper(d).map(k => k.kode), ['K2', 'K3', 'K4']);
    d.kamper = d.kamper.map(k => (k.kode === 'K1' ? { ...k, forslag: [{ p1: 15, p2: 3 }] } : k));
    lik(banerOversikt(d).map(b => b.kamp), [null, null, null], 'banen er ledig når resultatet er sendt inn');
  });
  test('Tabellen følger lagret rekkefølge etter kvalifiseringen', () => {
    const spillere = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, navn: id, rekkefolge: i }));
    const kamper = [{ id: 'k', fase: 'kval', runde: 1, bane: 1, lag1: ['a', 'b'], lag2: ['c', 'd'], status: 'godkjent', resultat: { p1: 11, p2: 9 } }];
    const t = { fase: 'kvalifisering', innstillinger: { runder: 1, baner: 1, kvalFormat: TIL_11 }, lodd: { a: 0.9, b: 0.1, c: 0.9, d: 0.1 } };
    lik(kvalResultat({ turnering: t, spillere, kamper }).rader.map(r => r.id), ['a', 'b', 'c', 'd']);
    const etter = { ...t, fase: 'nivaa', rekkefolge: ['b', 'a', 'd', 'c'] };
    lik(kvalResultat({ turnering: etter, spillere, kamper }).rader.map(r => r.id), ['b', 'a', 'd', 'c']);
  });

  // ── Selvgående ──
  const kvalTurnering = () => {
    const ids = Array.from({ length: 10 }, (_, i) => `s${i}`);
    const grupper = [ids.slice(0, 5), ids.slice(5)];
    const runder = lagGruppeProgram({ grupper, tilRunde: 5, fro: 4 });
    const kamper = runder.flatMap(r => r.kamper.map((k, i) => ({ id: `r${r.runde}g${k.gruppe}`, fase: 'kval', runde: r.runde, bane: k.bane, kvalGruppe: k.gruppe, lag1: k.lag1, lag2: k.lag2, status: 'planlagt', forslag: [] })));
    const spillere = ids.map((id, i) => ({ id, navn: `Spiller ${id}`, kvalGruppe: i < 5 ? 1 : 2, rekkefolge: i }));
    return { turnering: { fase: 'kvalifisering', gruppeRunde: { 1: 1, 2: 1 }, aktivRunde: 1, innstillinger: { runder: 5, baner: 2, kvalGrupper: 2, autoRunde: true } }, spillere, kamper, lag: [] };
  };
  const send = (d, id, data) => { d.kamper = d.kamper.map(k => (k.id === id ? { ...k, ...data } : k)); };
  test('Runder per gruppe: gruppen går videre når banen har sendt inn', () => {
    const d = kvalTurnering();
    lik(grupperKlareForNesteRunde(d), []);
    send(d, 'r1g1', { forslag: [{ p1: 11, p2: 5 }] });
    lik(grupperKlareForNesteRunde(d), [{ gruppe: 1, fra: 1 }], 'gruppe 1 er klar, gruppe 2 spiller fortsatt');
    d.turnering = { ...d.turnering, gruppeRunde: { 1: 2, 2: 1 } };
    const st = gruppeRundeStatus(d);
    lik(st.map(g => g.runde), [2, 1]);
    lik(rundeSpennTekst(d.turnering), 'runde 1–2 av 5');
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, autoRunde: false } };
    send(d, 'r2g1', { forslag: [{ p1: 11, p2: 5 }] });
    lik(grupperKlareForNesteRunde(d), [], 'av når admin starter');
  });
  test('Runder per gruppe: siste runde starter ikke noe nytt, trukket spiller hindrer ikke', () => {
    const d = kvalTurnering();
    d.turnering = { ...d.turnering, gruppeRunde: { 1: 5, 2: 3 } };
    send(d, 'r5g1', { forslag: [{ p1: 11, p2: 5 }] });
    const k = d.kamper.find(x => x.id === 'r3g2');
    d.spillere = d.spillere.map(s => (s.id === k.lag1[0] ? { ...s, status: 'trukket' } : s));
    lik(grupperKlareForNesteRunde(d), [{ gruppe: 2, fra: 3 }]);
    lik(gruppeRundeStatus(d)[0].siste, true);
  });
  test('Kamp som aldri fikk resultat i en tidligere runde, vises som manglende (ikke «venter godkjenning»)', () => {
    const d = kvalTurnering();
    d.turnering = { ...d.turnering, gruppeRunde: { 1: 5, 2: 1 } };
    // Runde 1 i gruppe 1 ble hoppet over (ingen resultat); runde 2–5 er godkjent
    for (const r of [2, 3, 4, 5]) send(d, `r${r}g1`, { status: 'godkjent', resultat: { p1: 11, p2: 4 } });
    const g = gruppeRundeStatus(d)[0];
    lik([g.klar, g.siste, g.ferdig], [true, true, false]);
    lik(g.ikkeSpilt.map(k => k.id), ['r1g1']);
    lik(g.venter.length, 0);
    lik(venterGodkjenning(d).length, 0, 'ingenting i godkjenningslisten');
    send(d, 'r1g1', { status: 'godkjent', resultat: { p1: 11, p2: 9 } });
    lik(gruppeRundeStatus(d)[0].ferdig, true);
  });
  test('Min neste kamp følger runden til egen gruppe', () => {
    const d = kvalTurnering();
    d.turnering = { ...d.turnering, gruppeRunde: { 1: 3, 2: 1 } };
    const k3 = d.kamper.find(x => x.id === 'r3g1');
    const spiller = k3.lag1[0];
    lik(minNeste(d, spiller).kamp?.id, 'r3g1');
    const pause = d.spillere.find(s => s.kvalGruppe === 1 && ![...k3.lag1, ...k3.lag2].includes(s.id)).id;
    lik(minNeste(d, pause), { pause: 3 });
  });
  test('Ledige baner fylles med neste kamp', () => {
    const d = sluttTurnering();
    lik(baneTildelinger(d), [], 'av som standard');
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, autoBaner: true } };
    lik(baneTildelinger(d).map(x => `${x.bane}:${x.kamp.kode}`), ['1:K1', '2:K2', '3:K3']);
    d.kamper = d.kamper.map(k => (k.kode === 'K1' ? { ...k, bane: 1, igang: true } : k));
    lik(baneTildelinger(d).map(x => `${x.bane}:${x.kamp.kode}`), ['2:K2', '3:K3']);
  });

  // ── Køen til banene ──
  const koTurnering = () => {
    // Nivå 1: én gruppe à 4 (a1–a4), nivå 2: én gruppe à 4 (b1–b4)
    const lag = [];
    for (const [n, p] of [[1, 'a'], [2, 'b']]) for (let i = 1; i <= 4; i++) lag.push({ id: `${p}${i}`, nivaa: n, gruppe: 1, kode: `${p}${i}`, spillere: [`${p}${i}x`, `${p}${i}y`] });
    const kamper = [];
    for (const [n, p] of [[1, 'a'], [2, 'b']]) {
      for (const k of alleMotAlle([1, 2, 3, 4].map(i => `${p}${i}`))) kamper.push({ id: `${p}-${k.lag1Id}-${k.lag2Id}`, fase: 'gruppe', nivaa: n, gruppe: 1, runde: k.runde, lag1Id: k.lag1Id, lag2Id: k.lag2Id, status: 'planlagt', forslag: [] });
    }
    return { turnering: { id: 't', fase: 'gruppespill', innstillinger: { baner: 4, autoBaner: true }, lodd: {} }, lag, kamper, spillere: [] };
  };
  const MIN = 60000;
  const spill = (d, id, slutt) => { d.kamper = d.kamper.map(k => (k.id === id ? { ...k, igang: false, forslag: [{ p1: 11, p2: 5, tid: slutt }] } : k)); };
  const paBane = (d, id, bane) => { d.kamper = d.kamper.map(k => (k.id === id ? { ...k, igang: true, bane } : k)); };

  test('Kø: lag som akkurat er ferdige, settes ikke rett på igjen når andre kamper er klare', () => {
    const d = koTurnering();
    // Runde 1 i nivå 1 er spilt: a1–a4 og a2–a3 ferdige nå. Nivå 2 har ikke spilt.
    const r1 = d.kamper.filter(k => k.nivaa === 1 && k.runde === 1);
    r1.forEach(k => spill(d, k.id, 100 * MIN));
    const neste = kampForLedigeBaner(d, 101 * MIN);
    sann(neste.length >= 2);
    sann(neste.slice(0, 2).every(x => x.kamp.nivaa === 2), 'nivå 2 (uthvilt) går foran nivå 1 (rett fra bane)');
  });
  test('Kø: finnes det bare kamper uten pause, står ikke banen tom', () => {
    const d = koTurnering();
    d.kamper = d.kamper.filter(k => k.nivaa === 1);
    d.lag = d.lag.filter(l => l.nivaa === 1);
    d.kamper.filter(k => k.runde === 1).forEach(k => spill(d, k.id, 100 * MIN));
    lik(kampForLedigeBaner(d, 101 * MIN).length, 2, 'runde 2 settes på likevel');
  });
  test('Kø: lag som har ventet lengst går først', () => {
    const d = koTurnering();
    d.kamper = d.kamper.filter(k => k.nivaa === 1);
    d.lag = d.lag.filter(l => l.nivaa === 1);
    const [k1, k2] = d.kamper.filter(k => k.runde === 1);
    spill(d, k1.id, 100 * MIN);    // disse lagene har ventet 30 min
    spill(d, k2.id, 120 * MIN);    // disse 10 min
    const ko = kampForLedigeBaner(d, 130 * MIN).map(x => x.kamp);
    sann(ko.length > 0);
    const forste = [ko[0].lag1Id, ko[0].lag2Id];
    sann(forste.some(id => [k1.lag1Id, k1.lag2Id].includes(id)), 'et lag fra den tidligste kampen først');
  });
  test('Kø: sluttspill i ett nivå venter ikke på gruppespillet i det andre', () => {
    const d = sluttTurnering();               // nivå 1: gruppespill ferdig, kvartfinaler klare
    d.turnering = { ...d.turnering, innstillinger: { baner: 6, autoBaner: true } };
    d.lag = [...d.lag, ...['c1', 'c2', 'c3', 'c4'].map(id => ({ id, nivaa: 2, gruppe: 1, kode: id, spillere: [`${id}x`, `${id}y`] }))];
    for (const k of alleMotAlle(['c1', 'c2', 'c3', 'c4'])) d.kamper.push({ id: `c-${k.lag1Id}-${k.lag2Id}`, fase: 'gruppe', nivaa: 2, gruppe: 1, runde: k.runde, lag1Id: k.lag1Id, lag2Id: k.lag2Id, status: 'planlagt', forslag: [] });
    const t = kampForLedigeBaner(d, 0).map(x => x.kamp.kode ?? 'gruppe');
    sann(t.filter(x => /^K/.test(x)).length >= 2, `kvartfinaler kommer på bane (${t.join(',')})`);
  });
  test('Krav til pause: banen venter til lagene har hatt pause', () => {
    const d = koTurnering();
    d.kamper = d.kamper.filter(k => k.nivaa === 1);
    d.lag = d.lag.filter(l => l.nivaa === 1);
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, minPause: 3 } };
    d.kamper.filter(k => k.runde === 1).forEach(k => spill(d, k.id, 100 * MIN));
    lik(baneTildelinger(d, 101 * MIN).length, 0, 'ingen kamp etter 1 min');
    lik(nesteUthvilt(d, 101 * MIN), 103 * MIN, 'sjekk igjen når pausen er over');
    lik(baneTildelinger(d, 103 * MIN).length, 2, 'begge kampene starter etter 3 min');
    lik(kampForLedigeBaner(d, 101 * MIN).length, 2, 'admin kan alltid starte selv');
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, minPause: 0 } };
    lik(baneTildelinger(d, 101 * MIN).length, 2, 'uten krav: rett på');
    lik(nesteUthvilt(d, 101 * MIN), null);
  });
  test('Faste baner per nivå, og ledig bane lånes ut', () => {
    const d = koTurnering();
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, baner: 6, baneDeling: 'nivaa' } };
    lik([...baneNivaa(d).values()], [1, 1, 1, 2, 2, 2]);
    const t = kampForLedigeBaner(d, 0);
    sann(t.filter(x => x.bane <= 3).every(x => x.kamp.nivaa === 1), 'bane 1–3: nivå 1');
    sann(t.filter(x => x.bane >= 4).every(x => x.kamp.nivaa === 2), 'bane 4–6: nivå 2');
    lik(t.length, 4, 'to kamper per nivå er klare (4 lag hver)');
    // To baner (én per nivå). Nivå 2 er ferdig: banen til nivå 2 lånes til nivå 1
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, baner: 2 } };
    d.kamper = d.kamper.map(k => (k.nivaa === 2 ? { ...k, status: 'godkjent', resultat: { p1: 11, p2: 3 } } : k));
    const laan = kampForLedigeBaner(d, 0);
    lik(laan.map(x => [x.bane, x.kamp.nivaa, x.laant]), [[1, 1, false], [2, 1, true]]);
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, baneDeling: 'felles' } };
    lik(baneNivaa(d), null);
  });

  // ── Storskjerm ──
  test('Storskjerm: visninger etter fase, og admin kan låse', () => {
    const d = kvalTurnering();
    lik(visningerNa(d), ['kval-na', 'kval-tabell']);
    d.turnering = { ...d.turnering, storskjerm: { visning: 'kval-tabell' } };
    lik(visningerNa(d), ['kval-tabell']);
    const s = sluttTurnering();
    lik(visningerNa(s), ['baner', 'sluttspill']);
    lik(visningerNa({ ...s, turnering: { ...s.turnering, fase: 'ferdig' } }), ['pall']);
  });
  test('Storskjerm: banekort følger gruppens runde og status', () => {
    const d = kvalTurnering();
    d.turnering = { ...d.turnering, gruppeRunde: { 1: 2, 2: 1 } };
    send(d, 'r2g1', { forslag: [{ p1: 11, p2: 5 }] });
    const b = kvalBaner(d);
    lik(b.map(x => [x.bane, x.runde, x.status]), [[1, 2, 'sendt'], [2, 1, 'spiller']]);
    lik(b[0].pause.length, 1, 'én pause i gruppe à 5');
  });
  test('Storskjerm: tabellen er den samme som i appen', () => {
    const d = kvalTurnering();
    d.turnering = { ...d.turnering, innstillinger: { ...d.turnering.innstillinger, kvalFormat: TIL_11, nivaa1: 6 } };
    send(d, 'r1g1', { status: 'godkjent', resultat: { p1: 11, p2: 3 } });
    send(d, 'r1g2', { status: 'godkjent', resultat: { p1: 4, p2: 11 } });
    const t = kvalTabellDelt(d);
    lik([t.nivaa1.length, t.nivaa2.length], [6, 4]);
    lik([...t.nivaa1, ...t.nivaa2].map(r => r.id), kvalResultat(d).rader.filter(r => r.status !== 'trukket').map(r => r.id));
  });
  test('Storskjerm: sluttspill i kolonner, pall og siste resultater', () => {
    const d = sluttTurnering();
    const sett = (kode, data) => { d.kamper = d.kamper.map(k => (k.kode === kode ? { ...k, ...data } : k)); };
    let k = sluttKolonner(d, 1);
    lik(k.kolonner.map(x => [x.tittel, x.kort.length]), [['Kvartfinaler', 4], ['Semifinaler', 2], ['Finaler', 2]]);
    lik(k.kolonner[1].kort[0].lag[1].navn, 'Vinner K3', 'ukjent lag vises som kilde');
    let n = 0;
    for (const kode of ['K1', 'K2', 'K3', 'K4', 'S1', 'S2', 'F', 'B']) sett(kode, { status: 'godkjent', resultat: { p1: 15, p2: 9 }, godkjent: ++n });
    const p = pall(d, 1);
    lik(p.map(x => x.plass), [1, 2, 3]);
    lik(sisteResultater(d, 2).map(r => r.sted), ['Nivå 1 · Bronsefinale', 'Nivå 1 · Finale']);
    lik(visningerNa(d), ['pall', 'sluttspill']);
    lik(lagBaner(d).length, 3);
  });

  // ── Én gruppe med 6–7 lag ──
  test('Én gruppe med 6–7 lag: alle får plass i sluttspillet', () => {
    for (const n of [6, 7]) {
      const plasser = { 1: Array.from({ length: n }, (_, i) => `a${i + 1}`), 2: [] };
      lik(modusValg(n, true), ['semiEn', 'plassEn']);
      for (const modus of modusValg(n, true)) {
        const o = oppsett(n, modus);
        const res = Object.fromEntries(o.kamper.map(k => [k.kode, { p1: 11, p2: 5 }]));
        const r = sluttrangering(o, plasser, res);
        const alle = r.flatMap(x => x.lagIds);
        lik(new Set(alle).size, n, `${n} lag ${modus}`);
        sann(o.kamper.every(k => [k.a, k.b].every(x => !x.g || x.g === 1)), 'bare gruppe 1');
      }
    }
    const semi = losOpp(oppsett(6, 'semiEn'), { 1: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'], 2: [] }, {});
    lik([semi.get('S1').a, semi.get('S1').b, semi.get('S2').a, semi.get('S2').b], ['a1', 'a4', 'a2', 'a3']);
    lik(modusValg(6), ['semi', 'fast'], 'to grupper som før');
  });
  test('Én gruppe: fordeling og antall kamper', () => {
    const lag = n => Array.from({ length: n }, (_, i) => ({ kode: `L${i + 1}`, spillere: [`x${i}`, `y${i}`] }));
    lik([...fordelGrupper(lag(6), new Map(), { enGruppe: true }).values()], [1, 1, 1, 1, 1, 1]);
    lik([...fordelGrupper(lag(8), new Map(), { enGruppe: true }).values()].filter(g => g === 1).length, 4, '8 lag: alltid to grupper');
    lik(gruppeKamper(6, false), { perLag: [2, 2], totalt: 6 });
    lik(gruppeKamper(6, true), { perLag: [5, 5], totalt: 15 });
    lik(gruppeKamper(7, false), { perLag: [2, 3], totalt: 9 });
  });

  // ── Godkjenning når begge lag er enige ──
  test('Enige: siste innsending per spiller teller', () => {
    const l1 = ['a', 'b'], l2 = ['c', 'd'];
    lik(enigeResultat([{ p1: 11, p2: 7, avId: 'a', tid: 1 }, { p1: 11, p2: 7, avId: 'c', tid: 2 }], l1, l2), { p1: 11, p2: 7 });
    lik(enigeResultat([{ p1: 11, p2: 7, avId: 'a', tid: 1 }, { p1: 11, p2: 7, avId: 'b', tid: 2 }], l1, l2), null, 'bare ett lag');
    lik(enigeResultat([{ p1: 11, p2: 7, avId: 'a', tid: 1 }, { p1: 11, p2: 7, avId: 'c', tid: 2 }, { p1: 11, p2: 8, avId: 'a', tid: 3 }], l1, l2), null, 'a har rettet seg selv');
    lik(enigeResultat([{ p1: 11, p2: 7, avId: 'a', tid: 1 }, { p1: 11, p2: 8, avId: 'd', tid: 2 }, { p1: 11, p2: 7, avId: 'c', tid: 3 }], l1, l2), null, 'd er uenig');
    lik(enigeResultat([{ p1: 11, p2: 7, avId: 'a', tid: 1 }, { p1: 11, p2: 7, avId: 'x', tid: 2 }], l1, l2), null, 'utenforstående teller ikke');
  });
  test('Samtidige innsendinger fanges opp, og motstanderen kan bekrefte', () => {
    const d = kvalTurnering();
    const k = d.kamper.find(x => x.id === 'r1g1');
    const [a] = k.lag1, [c] = k.lag2, b = k.lag1[1];
    send(d, 'r1g1', { forslag: [{ p1: 11, p2: 7, av: 'A', avId: a, tid: 1 }] });
    lik(klareForGodkjenning(d), []);
    lik(tilBekreftelse(d, d.kamper.find(x => x.id === 'r1g1'), c)?.p1, 11, 'motstanderen blir spurt');
    lik(tilBekreftelse(d, d.kamper.find(x => x.id === 'r1g1'), b), null, 'makkeren blir ikke spurt');
    lik(venterPaMeg(d, c).map(x => x.kamp.id), ['r1g1']);
    send(d, 'r1g1', { forslag: [{ p1: 11, p2: 7, avId: a, tid: 1 }, { p1: 11, p2: 7, avId: c, tid: 2 }] });
    lik(klareForGodkjenning(d).map(x => [x.kamp.id, x.resultat.p1, x.resultat.p2]), [['r1g1', 11, 7]]);
    lik(tilBekreftelse(d, d.kamper.find(x => x.id === 'r1g1'), c), null, 'har alt sendt inn');
  });

  // ── Nytt kampoppsett ved frafall ──
  test('Nytt kampoppsett bygger på runden gruppen faktisk er på', () => {
    const d = kvalTurnering();
    const g1 = d.spillere.filter(s => s.kvalGruppe === 1).map(s => s.id);
    // Admin så runde 2, men gruppen har gått videre til runde 3 i mellomtiden
    const plan = planNyttProgram(d, g1.slice(1), 3, 1);
    const slettet = d.kamper.filter(k => plan.slett.includes(k.id));
    sann(slettet.every(k => k.kvalGruppe === 1 && k.runde > 3), 'bare senere runder i gruppe 1');
    lik(slettet.map(k => k.runde).sort(), [4, 5]);
    sann(plan.nye.every(k => k.runde > 3 && k.kvalGruppe === 1), 'nye kamper bare etter runde 3');
    sann(plan.nye.every(k => ![...k.lag1, ...k.lag2].includes(g1[0])), 'den trukne er ikke med');
    send(d, 'r4g1', { forslag: [{ p1: 11, p2: 3 }] });
    let feilet = false;
    try { planNyttProgram(d, g1.slice(1), 3, 1); } catch { feilet = true; }
    sann(feilet, 'stopper når en senere runde har resultat');
    lik(planNyttProgram(d, g1.slice(1), 5, 1), { slett: [], nye: [] }, 'siste runde: ingenting å endre');
  });

  logg(`\n${ok} bestått, ${feil} feilet`, feil === 0);
  return { ok, feil };
}
