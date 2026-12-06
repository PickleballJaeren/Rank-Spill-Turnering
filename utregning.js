// ════════════════════════════════════════════════════════
// utregning.js — det skjermene trenger, regnet ut fra dataene
// Tar inn { turnering, spillere, kamper, lag } slik at samme kode
// brukes både for aktiv turnering og i arkivet.
// ════════════════════════════════════════════════════════

import { kortNavn } from './felles-hjelpere.js';
import { kvalTabell, gruppeTabell } from './regel-rangering.js';
import { oppsett, losOpp, sluttrangering, etterfolgere } from './regel-sluttspill.js';
import { antallKamper } from './regel-gruppespill.js';
import { kamperPerSpiller, kamperPerSpillerGrupper } from './regel-kvalifisering.js';

export const FASER = [
  { id: 'kvalifisering', navn: 'Kvalifisering', kort: 'Kval.' },
  { id: 'nivaa', navn: 'Nivåinndeling', kort: 'Nivåer' },
  { id: 'gruppespill', navn: 'Gruppespill', kort: 'Grupper' },
  { id: 'sluttspill', navn: 'Sluttspill', kort: 'Sluttspill' },
  { id: 'ferdig', navn: 'Ferdig', kort: 'Ferdig' },
];

export function faseNavn(fase) {
  return FASER.find(f => f.id === fase)?.navn ?? '';
}

// ── Husk utregninger til dataene endres ──
// Når noe endres i databasen, kommer det nye lister/objekter, så det
// holder å sammenligne referansene.
const TOM = [];
const minne = new WeakMap();
function husk(d, nokkel, regnUt) {
  const kamper = d.kamper ?? TOM;
  let m = minne.get(kamper);
  if (!m || m.t !== d.turnering || m.lag !== d.lag) {
    m = { t: d.turnering, lag: d.lag, verdier: new Map() };
    minne.set(kamper, m);
  }
  if (!m.verdier.has(nokkel)) m.verdier.set(nokkel, regnUt());
  return m.verdier.get(nokkel);
}

// ── Kampstatus ──

/**
 * Status for en kamp: 'planlagt' | 'venter' | 'godkjent'.
 * I databasen lagres bare 'godkjent'. «Venter» betyr at noen har sendt inn
 * et resultat som ikke er godkjent ennå. Slik kan ikke en sen innsending
 * gjøre en godkjent kamp ugodkjent igjen.
 */
export function kampStatus(k) {
  if (k?.status === 'godkjent') return 'godkjent';
  if (k?.status === 'venter' || k?.forslag?.length) return 'venter';
  return 'planlagt';
}

// ── Spillere og lag ──

export function spillerMap(d) {
  return new Map((d.spillere ?? []).map(s => [s.id, s]));
}

/** Kort navn for en spiller-id: «Kari L.» */
export function navn(d, id, map = spillerMap(d)) {
  if (!id) return '—';
  return kortNavn(map.get(id)?.navn ?? 'Ukjent');
}

export function fulltNavn(d, id, map = spillerMap(d)) {
  return map.get(id)?.navn ?? 'Ukjent';
}

/** «Kari L. & Ola N.» */
export function parTekst(d, ids, map = spillerMap(d)) {
  return (ids ?? []).map(id => navn(d, id, map)).join(' & ');
}

export function lagMap(d) {
  return new Map((d.lag ?? []).map(l => [l.id, l]));
}

export function lagTekst(d, lagId, lm = lagMap(d), sm = spillerMap(d)) {
  const l = lm.get(lagId);
  return l ? parTekst(d, l.spillere, sm) : '—';
}

/** Spillere som er med i kvalifiseringen (ikke lag utenfra). */
export function kvalSpillere(d) {
  return (d.spillere ?? []).filter(s => !s.utenfra).sort((a, b) => (a.rekkefolge ?? 0) - (b.rekkefolge ?? 0));
}

// ── Kvalifisering ──

/** Gruppene i kvalifiseringen: [{ gruppe, spillere: [...] }] (tom liste hvis det ikke spilles i grupper) */
export function kvalGrupper(d) {
  const antall = d.turnering?.innstillinger?.kvalGrupper ?? 0;
  return Array.from({ length: antall }, (_, i) => ({
    gruppe: i + 1,
    spillere: kvalSpillere(d).filter(s => s.kvalGruppe === i + 1),
  }));
}

export function kvalKamper(d) {
  return (d.kamper ?? []).filter(k => k.fase === 'kval').sort((a, b) => a.runde - b.runde || a.bane - b.bane);
}

/** Skal tabellen bruke snitt per kamp? (ulikt antall kamper, eller noen er trukket) */
export function brukSnitt(d) {
  const t = d.turnering;
  if (!t) return false;
  const sp = kvalSpillere(d);
  if (sp.some(s => s.status === 'trukket')) return true;
  if (t.snitt) return true;
  const runder = t.innstillinger?.runder ?? 5;
  if (t.innstillinger?.kvalGrupper) {
    return !kamperPerSpillerGrupper(kvalGrupper(d).map(g => g.spillere.length), runder).likt;
  }
  return !kamperPerSpiller(sp.length, t.innstillinger?.baner ?? 6, runder).likt;
}

/** Rangeres kvalifiseringen etter plass i gruppen først? (bare når det spilles i grupper) */
export function rangererEtterGruppeplass(d) {
  const i = d.turnering?.innstillinger;
  return !!i?.kvalGrupper && i?.kvalRangering === 'gruppeplass';
}

/**
 * Kvalifiseringstabellen.
 * Når kvalifiseringen er avsluttet, vises spillerne i rekkefølgen som ble
 * lagret da (den lagene ble satt sammen fra), så tabellen ikke endrer seg
 * i ettertid.
 */
export function kvalResultat(d) {
  const t = d.turnering;
  const res = kvalTabell({
    spillere: kvalSpillere(d),
    kamper: kvalKamper(d).filter(k => k.status === 'godkjent' && k.resultat),
    format: t?.innstillinger?.kvalFormat,
    snitt: brukSnitt(d),
    lodd: t?.lodd ?? {},
    gruppeAv: rangererEtterGruppeplass(d) ? new Map(kvalSpillere(d).map(s => [s.id, s.kvalGruppe])) : null,
  });
  const rek = t?.rekkefolge;
  if (t && t.fase !== 'kvalifisering' && rek?.length) {
    const pos = new Map(rek.map((id, i) => [id, i]));
    res.rader = [...res.rader].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
    res.uavklart = [];
  }
  return res;
}

/** Hvor mange kvalifiseringsspillere som går til nivå 1. */
export function nivaaGrense(d) {
  const i = d.turnering?.innstillinger ?? {};
  return (i.nivaa1 ?? 16) - (i.utenfra?.nivaa === 1 ? 2 : 0);
}

/** Antall runder i programmet. */
export function antallRunder(d) {
  return Math.max(d.turnering?.innstillinger?.runder ?? 0, ...kvalKamper(d).map(k => k.runde));
}

/** Status for én runde: { kamper, innsendt, godkjent } */
export function rundeStatus(d, runde) {
  const ks = kvalKamper(d).filter(k => k.runde === runde);
  return {
    kamper: ks,
    innsendt: ks.filter(k => kampStatus(k) !== 'planlagt').length,
    godkjent: ks.filter(k => kampStatus(k) === 'godkjent').length,
  };
}

// ── Gruppespill ──

/** Alt om gruppene i ett nivå. */
export function gruppeData(d, nivaa) {
  return husk(d, `gruppe${nivaa}`, () => {
    const lm = lagMap(d);
    const lagINivaa = (d.lag ?? []).filter(l => l.nivaa === nivaa);
    const ut = {};
    for (const g of [1, 2]) {
      const lag = lagINivaa.filter(l => l.gruppe === g).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
      const kamper = (d.kamper ?? []).filter(k => k.fase === 'gruppe' && k.nivaa === nivaa && k.gruppe === g)
        .sort((a, b) => (a.runde ?? 0) - (b.runde ?? 0));
      const tabell = gruppeTabell({ lag, kamper: kamper.filter(k => k.status === 'godkjent'), lodd: d.turnering?.lodd ?? {} });
      const ferdig = lag.length > 1 && kamper.length === antallKamper(lag.length) && kamper.every(k => k.status === 'godkjent');
      ut[g] = { lag, kamper, tabell, ferdig };
    }
    ut.ferdig = ut[1].ferdig && ut[2].ferdig;
    ut.uavklart = [...ut[1].tabell.uavklart, ...ut[2].tabell.uavklart];
    ut.antallLag = lagINivaa.length;
    ut.lm = lm;
    return ut;
  });
}

// ── Sluttspill ──

/** Alt om sluttspillet i ett nivå, eller null hvis det ikke er startet. */
export function sluttData(d, nivaa) {
  const s = d.turnering?.sluttspill?.[nivaa];
  if (!s) return null;
  return husk(d, `slutt${nivaa}`, () => {
    const grupper = gruppeData(d, nivaa);
    const opps = oppsett(grupper.antallLag, s.modus);
    const plasser = {
      1: grupper[1].tabell.rader.map(r => r.id),
      2: grupper[2].tabell.rader.map(r => r.id),
    };
    const kamper = (d.kamper ?? []).filter(k => k.fase === 'slutt' && k.nivaa === nivaa);
    const perKode = new Map(kamper.map(k => [k.kode, k]));
    const resultater = {};
    const faste = {};
    for (const k of kamper) {
      if (k.status !== 'godkjent' || !k.resultat) continue;
      resultater[k.kode] = k.resultat;
      if (k.lag1Id && k.lag2Id) faste[k.kode] = { a: k.lag1Id, b: k.lag2Id };
    }
    const los = losOpp(opps, plasser, resultater, faste);
    const rangering = sluttrangering(opps, plasser, resultater, faste);
    return { modus: s.modus, oppsett: opps, plasser, perKode, los, rangering, grupper };
  });
}

// ── Godkjenning og «min kamp» ──

export function venterGodkjenning(d) {
  return (d.kamper ?? []).filter(k => kampStatus(k) === 'venter');
}

/** Lagene i en kamp som lister av spiller-ids: [[a,b],[c,d]] */
export function kampSpillere(d, k, lm = lagMap(d)) {
  if (k.fase === 'kval') return [k.lag1 ?? [], k.lag2 ?? []];
  if (k.fase === 'gruppe') return [lm.get(k.lag1Id)?.spillere ?? [], lm.get(k.lag2Id)?.spillere ?? []];
  if (k.fase === 'slutt') {
    const sd = sluttData(d, k.nivaa);
    const x = sd?.los.get(k.kode);
    return [lm.get(x?.a)?.spillere ?? [], lm.get(x?.b)?.spillere ?? []];
  }
  return [[], []];
}

/** Lag-id-ene i en lagkamp (gruppe eller sluttspill). */
export function kampLagIds(d, k) {
  if (k.fase === 'gruppe') return [k.lag1Id, k.lag2Id];
  if (k.fase === 'slutt') {
    const x = sluttData(d, k.nivaa)?.los.get(k.kode);
    return [x?.a ?? null, x?.b ?? null];
  }
  return [null, null];
}

/** Kort beskrivelse av hvor kampen hører hjemme: «Runde 3 · Bane 4», «Nivå 1 · Gruppe 2», «Nivå 1 · Finale» */
export function kampSted(d, k) {
  if (k.fase === 'kval') return `Runde ${k.runde} · Bane ${k.bane}`;
  if (k.fase === 'gruppe') return `Nivå ${k.nivaa} · Gruppe ${k.gruppe}`;
  if (k.fase === 'slutt') {
    const navnet = sluttData(d, k.nivaa)?.oppsett.kamper.find(x => x.kode === k.kode)?.navn ?? k.kode;
    return `Nivå ${k.nivaa} · ${navnet}`;
  }
  return '';
}

/** Formatet som gjelder for en kamp. */
export function kampFormat(d, k) {
  const i = d.turnering?.innstillinger ?? {};
  if (k.fase === 'kval') return i.kvalFormat;
  if (k.fase === 'gruppe') return i.gruppeFormat;
  return i.sluttFormat;
}

/**
 * Kan et godkjent resultat rettes?
 *   ny: { p1, p2 } – det nye resultatet, hvis det er kjent
 * → { ok: true, merknad? } | { ok: false, grunn }
 */
export function kanRettes(d, k, ny = null) {
  const t = d.turnering;
  if (!t || kampStatus(k) !== 'godkjent') return { ok: true };
  if (k.fase === 'kval' && t.fase !== 'kvalifisering') {
    return { ok: false, grunn: 'Kvalifiseringen er avsluttet, og lagene er satt sammen ut fra tabellen. Resultatet kan ikke rettes nå.' };
  }
  if (k.fase === 'gruppe' && t.sluttspill?.[k.nivaa]) {
    return { ok: false, grunn: `Sluttspillet i nivå ${k.nivaa} har startet, så gruppespillet er låst.` };
  }
  if (k.fase === 'slutt') {
    const s = sluttData(d, k.nivaa);
    const senere = s ? etterfolgere(s.oppsett, k.kode).filter(x => {
      const doc = s.perKode.get(x.kode);
      return doc && kampStatus(doc) !== 'planlagt';
    }) : [];
    if (!senere.length) return { ok: true };
    const navnene = senere.map(x => x.navn).join(' og ');
    if (!ny) return { ok: true, merknad: `${navnene} har allerede resultat. Du kan rette poengene, men ikke hvem som vant.` };
    const sammeVinner = k.resultat && (ny.p1 > ny.p2) === (k.resultat.p1 > k.resultat.p2);
    if (!sammeVinner) return { ok: false, grunn: `${navnene} har allerede resultat, så vinneren kan ikke endres.` };
  }
  return { ok: true };
}

// ── Baner i gruppespill og sluttspill ──

/** Kamper som spilles nå (satt på bane, ikke sendt inn). */
export function kamperPaBane(d) {
  return (d.kamper ?? []).filter(k => k.fase !== 'kval' && k.igang && k.bane && kampStatus(k) === 'planlagt');
}

/** Hver bane med kampen som spilles der: [{ bane, kamp | null }] */
export function banerOversikt(d) {
  const antall = d.turnering?.innstillinger?.baner ?? 0;
  const pa = kamperPaBane(d);
  return Array.from({ length: antall }, (_, i) => ({ bane: i + 1, kamp: pa.find(k => k.bane === i + 1) ?? null }));
}

/**
 * Kamper som kan settes på bane nå, i rekkefølge: gruppespill før sluttspill,
 * tidlige runder først. Et lag står bare én gang, og lag som spiller nå er ikke med.
 */
export function nesteKamper(d) {
  const opptatt = new Set(kamperPaBane(d).flatMap(k => kampLagIds(d, k)));
  const kandidater = (d.kamper ?? [])
    .filter(k => (k.fase === 'gruppe' || k.fase === 'slutt') && kampStatus(k) === 'planlagt' && !k.igang)
    .map(k => ({ k, ids: kampLagIds(d, k) }))
    .filter(x => x.ids[0] && x.ids[1])
    .sort((a, b) => (a.k.fase === 'gruppe' ? 0 : 1) - (b.k.fase === 'gruppe' ? 0 : 1)
      || (a.k.runde ?? a.k.rekkefolge ?? 0) - (b.k.runde ?? b.k.rekkefolge ?? 0)
      || (a.k.nivaa ?? 0) - (b.k.nivaa ?? 0)
      || (a.k.gruppe ?? 0) - (b.k.gruppe ?? 0));
  const ut = [];
  for (const x of kandidater) {
    if (x.ids.some(id => opptatt.has(id))) continue;
    ut.push(x.k);
    x.ids.forEach(id => opptatt.add(id));
  }
  return ut;
}

/**
 * Spillerens neste kamp (eller pause) i fasen som pågår.
 * → { kamp } | { pause: runde } | null
 */
export function minNeste(d, meg) {
  const t = d.turnering;
  if (!t || !meg) return null;
  if (t.fase === 'kvalifisering') {
    const aktiv = t.aktivRunde ?? 1;
    for (let r = aktiv; r <= antallRunder(d); r++) {
      const ks = kvalKamper(d).filter(k => k.runde === r);
      const min = ks.find(k => [...k.lag1, ...k.lag2].includes(meg));
      if (min && min.status !== 'godkjent') return { kamp: min };
      if (!min && ks.length) {
        if (r === aktiv || !ks.every(k => k.status === 'godkjent')) return { pause: r };
      }
    }
    return null;
  }
  const mineLag = (d.lag ?? []).filter(l => l.spillere.includes(meg)).map(l => l.id);
  if (!mineLag.length) return null;
  const kandidater = (d.kamper ?? []).filter(k => (k.fase === 'gruppe' || k.fase === 'slutt') && k.status !== 'godkjent');
  const rekkefolge = k => (k.igang ? 0 : 1) * 10 + (k.fase === 'gruppe' ? 0 : 1);
  for (const k of kandidater.sort((a, b) => rekkefolge(a) - rekkefolge(b) || (a.runde ?? a.rekkefolge ?? 0) - (b.runde ?? b.rekkefolge ?? 0))) {
    const [a, b] = kampLagIds(d, k);
    if (a && b && (mineLag.includes(a) || mineLag.includes(b))) return { kamp: k };
  }
  return null;
}
