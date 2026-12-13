// ════════════════════════════════════════════════════════
// utregning.js — det skjermene trenger, regnet ut fra dataene
// Tar inn { turnering, spillere, kamper, lag } slik at samme kode
// brukes både for aktiv turnering og i arkivet.
// ════════════════════════════════════════════════════════

import { kortNavn } from './felles-hjelpere.js';
import { kvalTabell, gruppeTabell } from './regel-rangering.js';
import { oppsett, losOpp, sluttrangering, etterfolgere } from './regel-sluttspill.js';
import { antallKamper } from './regel-gruppespill.js';
import { enigeResultat, sideFor } from './regel-kampformat.js';
import { kamperPerSpiller, kamperPerSpillerGrupper, lagProgram, lagGruppeProgram, runderFraKamper } from './regel-kvalifisering.js';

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

/**
 * Avgjør poengforskjell før poeng ved like mange seire?
 * Nye turneringer lagrer innstillinger.kvalRekkefolge = 'forskjell'.
 * Eldre turneringer har ikke feltet og beholder «poeng først».
 */
export function forskjellForst(d) {
  return d.turnering?.innstillinger?.kvalRekkefolge === 'forskjell';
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
    forskjellForst: forskjellForst(d),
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

// ── Runder per gruppe ──
// Hver kvalifiseringsgruppe spiller på sin egen bane og går videre i sitt
// eget tempo. turnering.gruppeRunde = { 1: 3, 2: 4, … }. Eldre turneringer
// har bare aktivRunde (felles for alle).

/** Gruppen en kvalifiseringskamp hører til. */
export function kampGruppe(k) {
  return k.kvalGruppe ?? k.bane;
}

/** Runden gruppe g er på. */
export function gruppensRunde(t, g) {
  return t?.gruppeRunde?.[g] ?? t?.aktivRunde ?? 1;
}

/** Laveste og høyeste runde gruppene er på, ut fra turneringen alene. → { min, maks, antall } */
export function rundeSpenn(t) {
  const verdier = Object.values(t?.gruppeRunde ?? {}).map(Number).filter(Boolean);
  const alle = verdier.length ? verdier : [t?.aktivRunde ?? 1];
  return { min: Math.min(...alle), maks: Math.max(...alle), antall: t?.innstillinger?.runder ?? 5 };
}

/** «runde 3 av 5» eller «runde 2–4 av 5». */
export function rundeSpennTekst(t) {
  const r = rundeSpenn(t);
  return r.min === r.maks ? `runde ${r.min} av ${r.antall}` : `runde ${r.min}–${r.maks} av ${r.antall}`;
}

/**
 * Status for hver kvalifiseringsgruppe som har kamper.
 * → [{ gruppe, runde, antall, kamper (i runden), mangler (kamper i runden uten resultat),
 *      klar (alle i runden har sendt inn), siste (siste runde), ferdig (siste runde, alt godkjent),
 *      ikkeSpilt (kamper i tidligere runder som aldri fikk resultat, f.eks. fordi runden ble hoppet over),
 *      venter (kamper i gruppen som er sendt inn, men ikke godkjent) }]
 * Kamper med en spiller som er trukket, regnes som ferdige.
 */
export function gruppeRundeStatus(d) {
  const t = d.turnering;
  const antall = antallRunder(d);
  const trukket = new Set(kvalSpillere(d).filter(s => s.status === 'trukket').map(s => s.id));
  const medTrukket = k => [...(k.lag1 ?? []), ...(k.lag2 ?? [])].some(id => trukket.has(id));
  const perGruppe = new Map();
  for (const k of kvalKamper(d)) {
    const g = kampGruppe(k);
    if (!perGruppe.has(g)) perGruppe.set(g, []);
    perGruppe.get(g).push(k);
  }
  return [...perGruppe.entries()].sort((a, b) => a[0] - b[0]).map(([gruppe, ks]) => {
    const runde = gruppensRunde(t, gruppe);
    const kamper = ks.filter(k => k.runde === runde);
    const mangler = kamper.filter(k => kampStatus(k) === 'planlagt' && !medTrukket(k));
    const siste = runde >= antall;
    const uferdige = ks.filter(k => k.runde <= runde && k.status !== 'godkjent' && !medTrukket(k));
    const ikkeSpilt = uferdige.filter(k => k.runde < runde && kampStatus(k) === 'planlagt');
    const venter = uferdige.filter(k => kampStatus(k) === 'venter');
    const ferdig = siste && uferdige.length === 0;
    return { gruppe, runde, antall, kamper, mangler, klar: mangler.length === 0, siste, ferdig, ikkeSpilt, venter };
  });
}

/**
 * Kampene som skal slettes og lages når kampoppsettet settes opp på nytt
 * fra runden etter «aktiv». Ren utregning (testes i regel-tester.js).
 * → { slett: [kampId], nye: [kampdata] }
 */
export function planNyttProgram(d, aktiveIds, aktiv, gruppe = null) {
  const t = d.turnering;
  const runder = t.innstillinger.runder;
  const iGruppen = k => gruppe === null || (k.kvalGruppe ?? k.bane) === gruppe;
  const kval = kvalKamper(d).filter(iGruppen);
  const senere = kval.filter(k => k.runde > aktiv);
  if (senere.some(k => kampStatus(k) !== 'planlagt')) {
    throw new Error('En senere runde har allerede resultat. Rett eller fjern det før kampoppsettet endres.');
  }
  const slett = senere.map(k => k.id);
  if (aktiv >= runder) return { slett, nye: [] };
  const historikk = runderFraKamper(kval.filter(k => k.runde <= aktiv), kvalSpillere(d).map(s => s.id));
  if (gruppe !== null) {
    const grupper = Array.from({ length: t.innstillinger.kvalGrupper }, (_, i) => (i + 1 === gruppe ? aktiveIds : []));
    const nye = lagGruppeProgram({ grupper, fraRunde: aktiv + 1, tilRunde: runder, historikk });
    return { slett, nye: nye.flatMap(r => r.kamper.map(k => ({ fase: 'kval', runde: r.runde, bane: k.bane, kvalGruppe: k.gruppe, lag1: k.lag1, lag2: k.lag2 }))) };
  }
  const nye = lagProgram({ spillere: aktiveIds, baner: t.innstillinger.baner, fraRunde: aktiv + 1, tilRunde: runder, historikk });
  return { slett, nye: nye.flatMap(r => r.kamper.map(k => ({ fase: 'kval', runde: r.runde, bane: k.bane, lag1: k.lag1, lag2: k.lag2 }))) };
}

/** Grupper som skal starte neste runde av seg selv nå. → [{ gruppe, fra }] */
export function grupperKlareForNesteRunde(d) {
  const t = d.turnering;
  if (!t || t.fase !== 'kvalifisering' || !t.innstillinger?.autoRunde) return [];
  return gruppeRundeStatus(d).filter(g => g.klar && !g.siste).map(g => ({ gruppe: g.gruppe, fra: g.runde }));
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
    const medLag = [1, 2].filter(g => ut[g].lag.length);
    ut.ferdig = medLag.length > 0 && medLag.every(g => ut[g].ferdig);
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

/**
 * Kamper der begge lag har sendt inn det samme, men som ikke er godkjent ennå
 * (f.eks. fordi begge sendte samtidig). → [{ kamp, resultat }]
 */
export function klareForGodkjenning(d) {
  const lm = lagMap(d);
  const ut = [];
  for (const k of d.kamper ?? []) {
    if (kampStatus(k) !== 'venter') continue;
    const [l1, l2] = kampSpillere(d, k, lm);
    if (!l1.length || !l2.length) continue;
    const resultat = enigeResultat(k.forslag, l1, l2);
    if (resultat) ut.push({ kamp: k, resultat });
  }
  return ut;
}

/**
 * Resultatet som venter på at denne spilleren bekrefter det:
 * noen andre (motstanderen, eller en ukjent) har sendt inn, men ikke spilleren selv
 * eller makkeren. → { p1, p2, av, avId } | null
 */
export function tilBekreftelse(d, k, meg, lm = lagMap(d)) {
  if (!meg || kampStatus(k) !== 'venter') return null;
  const [l1, l2] = kampSpillere(d, k, lm);
  const min = sideFor(meg, l1, l2);
  if (!min) return null;
  const forslag = [...(k.forslag ?? [])].sort((a, b) => (a.tid ?? 0) - (b.tid ?? 0));
  if (forslag.some(f => sideFor(f.avId, l1, l2) === min)) return null;  // mitt lag har alt sendt inn
  return forslag[forslag.length - 1] ?? null;
}

/** Kamper der denne spilleren bør bekrefte motstanderens resultat. → [{ kamp, forslag }] */
export function venterPaMeg(d, meg) {
  if (!meg) return [];
  const lm = lagMap(d);
  return (d.kamper ?? []).map(k => ({ kamp: k, forslag: tilBekreftelse(d, k, meg, lm) })).filter(x => x.forslag);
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

// ── Køen til banene ──
//
// Rekkefølgen i køen (nesteKamper):
//   1. Kamper der begge lag har hatt pause (MIN_PAUSE) kommer først.
//      Finnes det ingen slik kamp, brukes likevel den beste, så banen ikke står tom.
//   2. Lagene som har ventet lengst til sammen (lag som ikke har spilt ennå, først).
//   3. Like lenge: gruppespill før sluttspill, tidlig runde først, nivå, gruppe.
// Gruppespill og sluttspill konkurrerer på like vilkår, så sluttspillet i ett
// nivå ikke venter på at gruppespillet i det andre nivået blir ferdig.
//
// Faste baner per nivå (innstillinger.baneDeling = 'nivaa'):
//   banene deles etter antall lag (6 baner, 8 + 7 lag → bane 1–3 og 4–6).
//   Har et nivå ingen kamp klar, kan banen lånes av det andre nivået.

/** Ønsket pause (minutter): lag med kortere pause kommer bakerst i køen. */
export const MIN_PAUSE = 5;

/**
 * Krav til pause (minutter, innstillinger.minPause). 0 = ingen krav.
 * Med krav står banen heller tom en liten stund enn at et lag går rett på igjen.
 */
export function pauseKrav(d) {
  return Number(d.turnering?.innstillinger?.minPause ?? 0) || 0;
}

/** Når en kamp ble ferdig (første innsending, ellers godkjenning), i ms – eller null. */
function ferdigTid(k) {
  const f = (k.forslag ?? []).map(x => x?.tid).filter(t => typeof t === 'number');
  if (f.length) return Math.min(...f);
  const g = k.godkjent;
  if (typeof g === 'number') return g;
  return g?.toMillis?.() ?? null;
}

/** Når hvert lag sist ble ferdig med en kamp. → Map(lagId → ms) */
export function sistFerdig(d) {
  const m = new Map();
  for (const k of d.kamper ?? []) {
    if ((k.fase !== 'gruppe' && k.fase !== 'slutt') || kampStatus(k) === 'planlagt') continue;
    const t = ferdigTid(k);
    if (t === null) continue;
    for (const id of kampLagIds(d, k)) if (id && t > (m.get(id) ?? -Infinity)) m.set(id, t);
  }
  return m;
}

/**
 * Kamper som kan settes på bane nå, i den rekkefølgen de bør spilles.
 * Et lag står bare én gang, og lag som spiller nå er ikke med.
 *   naa: tidspunktet (ms) – kan settes i tester
 */
export function nesteKamper(d, naa = Date.now(), { kravPause = false } = {}) {
  const opptatt = new Set(kamperPaBane(d).flatMap(k => kampLagIds(d, k)));
  const sist = sistFerdig(d);
  const ALDRI = 24 * 3600 * 1000;                      // lag som ikke har spilt: «ventet lenge»
  const ventet = id => (sist.has(id) ? Math.max(0, naa - sist.get(id)) : ALDRI);
  const krav = kravPause ? pauseKrav(d) * 60000 : 0;
  const kandidater = (d.kamper ?? [])
    .filter(k => (k.fase === 'gruppe' || k.fase === 'slutt') && kampStatus(k) === 'planlagt' && !k.igang)
    .map(k => ({ k, ids: kampLagIds(d, k) }))
    .filter(x => x.ids[0] && x.ids[1])
    .map(x => {
      const v = x.ids.map(ventet);
      return { ...x, kort: Math.min(...v), uthvilt: Math.min(...v) >= MIN_PAUSE * 60000 ? 1 : 0, sum: v[0] + v[1] };
    })
    .filter(x => x.kort >= krav)
    .sort((a, b) => b.uthvilt - a.uthvilt
      || b.sum - a.sum
      || (a.k.fase === 'gruppe' ? 0 : 1) - (b.k.fase === 'gruppe' ? 0 : 1)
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
 * Hvilket nivå hver bane hører til når banene er delt per nivå.
 * → Map(bane → nivå), eller null når køen er felles
 */
export function baneNivaa(d) {
  const t = d.turnering;
  if (t?.innstillinger?.baneDeling !== 'nivaa') return null;
  const antall = t.innstillinger?.baner ?? 0;
  const lag1 = (d.lag ?? []).filter(l => l.nivaa === 1).length;
  const lag2 = (d.lag ?? []).filter(l => l.nivaa === 2).length;
  if (!lag1 || !lag2 || antall < 2) return null;     // ett nivå: alle baner felles
  const n1 = Math.min(antall - 1, Math.max(1, Math.round(antall * lag1 / (lag1 + lag2))));
  return new Map(Array.from({ length: antall }, (_, i) => [i + 1, i < n1 ? 1 : 2]));
}

/** «Nivå 1: bane 1–3 · Nivå 2: bane 4–6», eller '' når køen er felles. */
export function baneDelingTekst(d) {
  const m = baneNivaa(d);
  if (!m) return '';
  return [1, 2].map(n => {
    const b = [...m].filter(([, x]) => x === n).map(([bane]) => bane);
    return `Nivå ${n}: bane ${b[0]}${b.length > 1 ? `–${b[b.length - 1]}` : ''}`;
  }).join(' · ');
}

/**
 * Hvilken kamp hver ledig bane bør få nå. Brukes både av den automatiske
 * banefyllingen og av «Start»-knappene til admin. Kravet til pause gjelder bare
 * den automatiske fyllingen (kravPause) – admin kan alltid starte en kamp.
 * → [{ bane, kamp, laant }]  laant = banen lånes av det andre nivået
 */
export function kampForLedigeBaner(d, naa = Date.now(), { kravPause = false } = {}) {
  const t = d.turnering;
  if (!t || (t.fase !== 'gruppespill' && t.fase !== 'sluttspill')) return [];
  const ko = nesteKamper(d, naa, { kravPause });
  const eier = baneNivaa(d);
  const ut = [];
  const ta = k => ko.splice(ko.indexOf(k), 1);
  const ledige = banerOversikt(d).filter(b => !b.kamp).map(b => b.bane);
  // Først hvert nivås egne baner, så lån av det som er igjen
  for (const bane of ledige) {
    const n = eier?.get(bane);
    const k = n ? ko.find(x => x.nivaa === n) : ko[0];
    if (k) { ta(k); ut.push({ bane, kamp: k, laant: false }); }
  }
  for (const bane of ledige.filter(b => !ut.some(x => x.bane === b))) {
    if (!ko.length) break;
    ut.push({ bane, kamp: ko.shift(), laant: true });
  }
  return ut.sort((a, b) => a.bane - b.bane);
}

/**
 * Hvilke kamper som skal settes på hvilke ledige baner nå (når banene fylles av seg selv).
 * → [{ bane, kamp }]
 */
export function baneTildelinger(d, naa = Date.now()) {
  if (!d.turnering?.innstillinger?.autoBaner) return [];
  return kampForLedigeBaner(d, naa, { kravPause: true });
}

/**
 * Når (ms) neste kamp får lov til å starte, når banen står ledig og venter på
 * at et lag skal få pausen sin. null = ingen venter på pause.
 * Brukes til å sjekke på nytt når pausen er over.
 */
export function nesteUthvilt(d, naa = Date.now()) {
  const krav = pauseKrav(d) * 60000;
  if (!krav || !d.turnering?.innstillinger?.autoBaner) return null;
  if (!banerOversikt(d).some(b => !b.kamp)) return null;
  const sist = sistFerdig(d);
  const tider = nesteKamper(d, naa)
    .map(k => Math.max(...kampLagIds(d, k).map(id => (sist.get(id) ?? -Infinity) + krav)))
    .filter(t => t > naa);
  return tider.length ? Math.min(...tider) : null;
}

/**
 * Spillerens neste kamp (eller pause) i fasen som pågår.
 * → { kamp } | { pause: runde } | null
 */
export function minNeste(d, meg) {
  const t = d.turnering;
  if (!t || !meg) return null;
  if (t.fase === 'kvalifisering') {
    const minGruppe = (d.spillere ?? []).find(s => s.id === meg)?.kvalGruppe ?? null;
    const iMinGruppe = k => minGruppe === null || kampGruppe(k) === minGruppe;
    const aktiv = minGruppe === null ? (t.aktivRunde ?? 1) : gruppensRunde(t, minGruppe);
    for (let r = aktiv; r <= antallRunder(d); r++) {
      const ks = kvalKamper(d).filter(k => k.runde === r && iMinGruppe(k));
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
