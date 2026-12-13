// ════════════════════════════════════════════════════════
// drift-turnering.js — admin-handlinger som flytter turneringen videre
// Kobler reglene (regel-*.js) til databasen (data-*.js).
// Skjermene kaller disse funksjonene; ingen HTML her.
// ════════════════════════════════════════════════════════

import { delINivaa } from './regel-nivaa.js';
import { lagUtkast, fordelGrupper, kanSpilleIEnGruppe } from './regel-lag.js';
import { alleMotAlle } from './regel-gruppespill.js';
import { oppsett, modusValg } from './regel-sluttspill.js';
import { oppdaterTurnering, turneringOp, nySpillerOp, flyttGruppeRunde, skrivHvis } from './data-turneringer.js';
import { erstattKamper, nyKampOp, slettKampOp, sendForslag, godkjenn, settPaBane as settPaBaneDb, taAvBane } from './data-kamper.js';
import { statusOp, nySpillerRef } from './data-spillere.js';
import { lagreLagOgKamper } from './data-lag.js';
import { enigeResultat } from './regel-kampformat.js';
import {
  kvalKamper, kvalSpillere, kvalResultat, rundeStatus, gruppeData, sluttData, lagMap, spillerMap, parTekst,
  kampStatus, kampSpillere, kampLagIds, gruppensRunde, gruppeRundeStatus, planNyttProgram,
} from './utregning.js';

// ── Resultater ──

/** Lagene i en sluttspillkamp, til å låse dem når kampen godkjennes. */
function lagSomLases(d, k) {
  if (k.fase !== 'slutt') return {};
  const [a, b] = kampLagIds(d, k);
  return a && b ? { lag1Id: a, lag2Id: b } : {};
}

/** Admin godkjenner eller retter et resultat. → { iKo } */
export async function godkjennKamp(d, k, { p1, p2 }) {
  try {
    return await godkjenn(d.turnering.id, k.id, { p1, p2 }, lagSomLases(d, k), k.versjon ?? 0);
  } catch (e) {
    if (e?.code === 'permission-denied') {
      throw new Error('Kampen ble godkjent eller rettet av noen andre i mellomtiden. Sjekk resultatet og prøv igjen.');
    }
    throw e;
  }
}

/**
 * En spiller sender inn et resultat.
 * Har en spiller fra det andre laget allerede sendt inn det samme,
 * godkjennes kampen med en gang (med mindre noen har godkjent den først).
 * → { iKo, godkjent }
 */
export async function sendInnResultat(d, k, { p1, p2, meg = null }) {
  const sm = spillerMap(d);
  const nytt = { p1, p2, av: meg ? (sm.get(meg)?.navn ?? 'Ukjent') : 'Ukjent', avId: meg ?? null, tid: Date.now() };
  const [l1, l2] = kampSpillere(d, k);
  const auto = k.status !== 'godkjent' && !!enigeResultat([...(k.forslag ?? []), nytt], l1, l2);
  const r = await sendForslag(d.turnering.id, k.id, nytt,
    auto ? { resultat: { p1, p2 }, ekstra: lagSomLases(d, k), versjon: k.versjon ?? 0 } : null);
  return { ...r, godkjent: auto };
}

/**
 * Godkjenner en kamp der begge lag har sendt inn det samme (kjøres av drift-selvgaende).
 * Har noen godkjent den først, avvises det stille av databasen.
 */
export function autoGodkjenn(d, k, resultat) {
  return godkjenn(d.turnering.id, k.id, resultat, lagSomLases(d, k), k.versjon ?? 0, { stille: true });
}

/**
 * Setter en kamp på en bane (admin trykker «Start», eller ledige baner fylles av seg selv).
 * Avvises hvis banen er opptatt eller et av lagene spiller et annet sted.
 * bane = null tar kampen av banen.
 * → true hvis kampen ble satt på
 */
export function settPaBane(d, k, bane) {
  if (!bane) return taAvBane(d.turnering.id, k.id).then(() => true);
  const antall = d.turnering.innstillinger?.baner ?? bane;
  return settPaBaneDb(d.turnering.id, k.id, bane, Math.max(antall, bane), kampLagIds(d, k).filter(Boolean));
}

/** Samme som settPaBane (brukes av drift-selvgaende). */
export const settPaLedigBane = settPaBane;

// ── Kvalifisering ──

/**
 * Starter neste runde for én kvalifiseringsgruppe.
 *   fra: runden gruppen står på nå (startes bare hvis den fortsatt står der)
 * → true hvis runden ble startet
 */
export function startNesteRunde(d, gruppe, fra) {
  const t = d.turnering;
  return flyttGruppeRunde(t.id, gruppe, fra, t.innstillinger?.kvalGrupper ?? 0);
}

/** Kvalifiseres det i grupper (én per bane)? */
function iGrupper(d) {
  return !!d.turnering?.innstillinger?.kvalGrupper;
}

/**
 * Lager nytt kampoppsett for rundene etter den aktive – i én transaksjon.
 * Runden leses fra databasen i samme øyeblikk som det skrives. Har gruppen
 * gått videre (automatisk rundestart) i mellomtiden, lages oppsettet fra den
 * nye runden, så kampen som spilles nå, aldri slettes.
 *   gruppe: bare denne kvalifiseringsgruppen (når det spilles i grupper)
 *   ekstra: flere operasjoner som skal skrives sammen med kampene
 */
async function nyttProgram(d, aktiveIds, ekstra = [], gruppe = null) {
  const t = d.turnering;
  await skrivHvis(t.id, fersk => {
    if (fersk.fase !== 'kvalifisering') throw new Error('Kvalifiseringen er avsluttet. Kampoppsettet kan ikke endres nå.');
    const aktiv = gruppe !== null ? gruppensRunde(fersk, gruppe) : (fersk.aktivRunde ?? 1);
    const { slett, nye } = planNyttProgram({ ...d, turnering: { ...t, ...fersk } }, aktiveIds, aktiv, gruppe);
    return [...slett.map(id => slettKampOp(t.id, id)), ...nye.map(k => nyKampOp(t.id, k)), ...ekstra];
  });
}

/** Aktive spillere (i én gruppe, eller alle). */
function aktiveIGruppe(d, gruppe, { utenId = null, medId = null } = {}) {
  return kvalSpillere(d)
    .filter(s => (s.status !== 'trukket' || s.id === medId) && s.id !== utenId)
    .filter(s => gruppe === null || s.kvalGruppe === gruppe)
    .map(s => s.id);
}

/** En spiller går tidlig: beholder resultatene, tas ut av resten. */
export async function trekkSpiller(d, spillerId) {
  const t = d.turnering;
  const gruppe = iGrupper(d) ? (spillerMap(d).get(spillerId)?.kvalGruppe ?? null) : null;
  await nyttProgram(d, aktiveIGruppe(d, gruppe, { utenId: spillerId }), [statusOp(t.id, spillerId, 'trukket'), turneringOp(t.id, { snitt: true })], gruppe);
}

/** Angre at en spiller er trukket. */
export async function gjeninnsettSpiller(d, spillerId) {
  const t = d.turnering;
  const gruppe = iGrupper(d) ? (spillerMap(d).get(spillerId)?.kvalGruppe ?? null) : null;
  await nyttProgram(d, aktiveIGruppe(d, gruppe, { medId: spillerId }), [statusOp(t.id, spillerId, 'aktiv')], gruppe);
}

/** Sen ankomst: legges inn i rundene som gjenstår (i valgt gruppe). */
export async function leggTilSpiller(d, navn, gruppe = null) {
  const t = d.turnering;
  const g = iGrupper(d) ? gruppe : null;
  const ref = nySpillerRef(t.id);
  const aktive = [...aktiveIGruppe(d, g), ref.id];
  const rekkefolge = Math.max(0, ...kvalSpillere(d).map(s => s.rekkefolge ?? 0)) + 1;
  await nyttProgram(d, aktive, [
    nySpillerOp(ref, { navn, status: 'aktiv', utenfra: false, rekkefolge, kvalGruppe: g }),
    turneringOp(t.id, { snitt: true }),
  ], g);
}

/** Kamper som hindrer at kvalifiseringen kan avsluttes. */
export function kvalHindringer(d) {
  const t = d.turnering;
  const trukket = new Set(kvalSpillere(d).filter(s => s.status === 'trukket').map(s => s.id));
  const uferdige = kvalKamper(d).filter(k => k.status !== 'godkjent' && ![...k.lag1, ...k.lag2].some(id => trukket.has(id)));
  const { uavklart } = kvalResultat(d);
  // Grupper som ikke har kommet til siste runde
  const ikkeSiste = gruppeRundeStatus(d).filter(g => !g.siste).map(g => g.gruppe);
  return { ikkeSisteRunde: ikkeSiste.length > 0, ikkeSiste, uferdige, uavklart };
}

/** Avslutter kvalifiseringen og lager forslag til nivåer og lag. */
export async function avsluttKvalifisering(d) {
  const t = d.turnering;
  const { rader } = kvalResultat(d);
  const rekkefolge = rader.filter(r => r.status !== 'trukket').map(r => r.id);
  const utkast = lagForslag(d, rekkefolge, t.metoder ?? { 1: 'seedet', 2: 'seedet' }, t.innstillinger.nivaa1);
  await oppdaterTurnering(t.id, {
    fase: 'nivaa',
    rekkefolge,
    lagForslag: utkast,
    lagUtkast: utkast,
    metoder: t.metoder ?? { 1: 'seedet', 2: 'seedet' },
  });
}

// ── Nivåinndeling ──

/** Lager et nytt lagforslag fra rangeringen. */
export function lagForslag(d, rekkefolge, metoder, nivaa1) {
  const t = d.turnering;
  const u = t.innstillinger?.utenfra;
  const deling = delINivaa({ rekkefolge, nivaa1, utenfraNivaa: u?.nivaa ?? null });
  return lagUtkast({ deling, metoder, utenfra: u?.spillere ? u : null });
}

/** Nytt forslag for ett nivå med de gitte spillerne (sortert etter plass). */
export function lagForslagForNivaa(d, nivaa, ids, metode) {
  const u = d.turnering.innstillinger?.utenfra;
  const utenfra = u?.spillere && u.nivaa === nivaa ? u : null;
  const plass = plassMap(d);
  const deling = nivaa === 1
    ? delINivaa({ rekkefolge: ids, nivaa1: ids.length + (utenfra ? 2 : 0), utenfraNivaa: utenfra ? 1 : null })
    : { n1: { A: [], B: [] }, n2: ids };
  deling.plass = plass;
  return lagUtkast({ deling, metoder: { 1: metode, 2: metode }, utenfra })[nivaa];
}

/** Plassering fra kvalifiseringen (id → plass). */
export function plassMap(d) {
  return new Map((d.turnering?.rekkefolge ?? []).map((id, i) => [id, i + 1]));
}

/** Har admin valgt én gruppe (alle mot alle) i nivået, og går det med antall lag? */
export function enGruppeValgt(d, nivaa, antallLag) {
  return !!d.turnering?.enGruppe?.[nivaa] && kanSpilleIEnGruppe(antallLag);
}

/** Gruppene slik de blir med dagens utkast. → { 1: Map(kode → gruppe), 2: … } */
export function grupperForUtkast(d, utkast) {
  const plass = plassMap(d);
  const fordel = n => fordelGrupper(utkast[n] ?? [], plass, { enGruppe: enGruppeValgt(d, n, (utkast[n] ?? []).length) });
  return { 1: fordel(1), 2: fordel(2) };
}

/** Lagrer lagene, fordeler i grupper og lager gruppespillkampene. */
export async function bekreftLag(d) {
  const t = d.turnering;
  const utkast = t.lagUtkast;
  const grupper = grupperForUtkast(d, utkast);
  const lag = [1, 2].flatMap(n => (utkast[n] ?? []).map(l => ({
    nivaa: n, pulje: l.pulje ?? null, kode: l.kode, spillere: l.spillere,
    gruppe: grupper[n].get(l.kode), utenfra: !!l.utenfra,
  })));
  const lagret = await lagreLagOgKamper(t.id, lag, idPerNivaa => {
    const kamper = [];
    for (const n of [1, 2]) for (const g of [1, 2]) {
      const koder = lag.filter(l => l.nivaa === n && l.gruppe === g).map(l => l.kode).sort();
      for (const k of alleMotAlle(koder.map(kode => idPerNivaa[n].get(kode)))) {
        kamper.push({ fase: 'gruppe', nivaa: n, gruppe: g, runde: k.runde, lag1Id: k.lag1Id, lag2Id: k.lag2Id });
      }
    }
    return kamper;
  }, [turneringOp(t.id, { fase: 'gruppespill' })]);
  if (!lagret) throw new Error('Lagene er allerede bekreftet (kanskje fra en annen telefon).');
}

// ── Gruppespill og sluttspill ──

/** Kan sluttspillet i et nivå starte? */
export function sluttspillKlar(d, nivaa) {
  const g = gruppeData(d, nivaa);
  return { ferdig: g.ferdig, uavklart: g.uavklart, antallLag: g.antallLag, enGruppe: enGruppeSpilt(g), valg: modusValg(g.antallLag, enGruppeSpilt(g)), startet: !!d.turnering?.sluttspill?.[nivaa] };
}

/** Ble gruppespillet i nivået spilt i én gruppe? (fra gruppeData) */
export function enGruppeSpilt(g) {
  return g.antallLag > 0 && !g[2].lag.length;
}

/**
 * Starter sluttspillet i et nivå – i én transaksjon, så det ikke kan
 * startes to ganger (f.eks. av to admin-telefoner samtidig).
 */
export async function startSluttspill(d, nivaa, modus) {
  const t = d.turnering;
  const g = gruppeData(d, nivaa);
  const opps = oppsett(g.antallLag, modus);
  if (!opps.kamper.length) throw new Error('Formatet passer ikke til antall lag.');
  const kamper = opps.kamper.map((k, i) => ({ fase: 'slutt', nivaa, kode: k.kode, rekkefolge: i }));
  const startet = await skrivHvis(t.id, fersk => {
    if (fersk.sluttspill?.[nivaa]) return null;
    if (fersk.fase !== 'gruppespill' && fersk.fase !== 'sluttspill') return null;
    const sluttspill = { ...(fersk.sluttspill ?? {}), [nivaa]: { modus } };
    const alle = nivaaerMedLag(d).every(n => sluttspill[n]);
    return [
      ...kamper.map(k => nyKampOp(t.id, k)),
      turneringOp(t.id, { [`sluttspill.${nivaa}`]: { modus }, ...(alle ? { fase: 'sluttspill' } : {}) }),
    ];
  });
  if (!startet) throw new Error(`Sluttspillet i nivå ${nivaa} er allerede startet (kanskje fra en annen telefon).`);
}

/** Bytter sluttspillformat (bare før noen kamp er registrert). */
export async function byttSluttspillModus(d, nivaa, modus) {
  const t = d.turnering;
  const gamle = d.kamper.filter(k => k.fase === 'slutt' && k.nivaa === nivaa);
  if (gamle.some(k => kampStatus(k) !== 'planlagt')) throw new Error('Sluttspillet har allerede resultater.');
  const g = gruppeData(d, nivaa);
  const opps = oppsett(g.antallLag, modus);
  if (!opps.kamper.length) throw new Error('Formatet passer ikke til antall lag.');
  const kamper = opps.kamper.map((k, i) => ({ fase: 'slutt', nivaa, kode: k.kode, rekkefolge: i }));
  await erstattKamper(t.id, gamle.map(k => k.id), kamper, [turneringOp(t.id, { [`sluttspill.${nivaa}`]: { modus } })]);
}

/** Nivåene som har lag (ett eller to). */
export function nivaaerMedLag(d) {
  return [1, 2].filter(n => (d.lag ?? []).some(l => l.nivaa === n));
}

/** Er sluttspillet ferdig i alle nivåer som har lag? */
export function turneringFerdig(d) {
  const n = nivaaerMedLag(d);
  return n.length > 0 && n.every(x => sluttData(d, x)?.rangering);
}

/**
 * Avslutter turneringen og lagrer resultatet for arkivet.
 *   tidlig: true = avsluttes før alt er spilt. Kamper som mangler blir ikke spilt.
 */
export async function avsluttTurnering(d, { tidlig = false } = {}) {
  const t = d.turnering;
  const lm = lagMap(d), sm = spillerMap(d);
  const resultat = {};
  for (const n of [1, 2]) {
    const s = sluttData(d, n);
    resultat[n] = (s?.rangering ?? []).flatMap(r => r.lagIds.map(id => ({ plass: r.plass, navn: parTekst(d, lm.get(id)?.spillere ?? [], sm) })));
  }
  await oppdaterTurnering(t.id, {
    fase: 'ferdig',
    resultat,
    avbrutt: tidlig,
    avsluttetIFase: t.fase,
    avsluttet: Date.now(),
  });
}

// ── Felles ──

/** Trekker lodd for alle som står helt likt. */
export function trekkLodd(d, grupperAvIds) {
  const t = d.turnering;
  const endring = {};
  for (const gruppe of grupperAvIds) for (const id of gruppe) endring[`lodd.${id}`] = Math.random();
  return oppdaterTurnering(t.id, endring);
}

/** Låser storskjermen til én visning ('auto' = rundgang). */
export function settStorskjermVisning(d, visning) {
  return oppdaterTurnering(d.turnering.id, { storskjerm: { visning } });
}

export function endreFormat(d, felt, format) {
  return oppdaterTurnering(d.turnering.id, { [`innstillinger.${felt}`]: format });
}
