// ════════════════════════════════════════════════════════
// felles-valg.js — hvilken klubb og turnering man ser på
//
// Valgt klubb og turnering huskes på enheten. Lenker kan velge for en:
//   …/?t=JAER-K7P         rett inn i turneringen (QR-koden i hallen)
//   …/?klubb=jaeren-pickleball   klubbsiden
// Her startes og stoppes lytterne mot databasen når valget endres.
// ════════════════════════════════════════════════════════

import { sett, tilstand } from './tilstand.js';
import { lyttKlubber } from './data-klubber.js';
import { lyttTurneringer, finnTurneringMedKode } from './data-turneringer.js';
import { lagTurneringskode } from './felles-hjelpere.js';
import { lyttSpillere } from './data-spillere.js';
import { lyttKamper } from './data-kamper.js';
import { lyttLag } from './data-lag.js';

const KLUBB_NOKKEL = 'rp_klubb';
const turneringNokkel = kid => `rp_turnering_${kid}`;

const les = n => { try { return localStorage.getItem(n); } catch { return null; } };
const skriv = (n, v) => { try { if (v) localStorage.setItem(n, v); else localStorage.removeItem(n); } catch { /* privat modus */ } };

let klubbId = null;
let turneringId = null;
let stoppKlubb = null;
let stoppTurnering = [];

const feilmelding = e => (e?.code === 'permission-denied'
  ? 'Databasen avviser tilgang. Lim inn reglene fra firestore.rules i Firebase Console.'
  : (e?.message ?? String(e)));

function feil(e) {
  console.error(e);
  sett({ feil: feilmelding(e) });
}

// ── Turneringen man følger ──

function oppdaterTurnering() {
  const t = turneringId ? (tilstand().turneringer.find(x => x.id === turneringId) ?? null) : null;
  if (t !== tilstand().turnering) sett({ turnering: t });
}

function lyttPaTurnering(tid) {
  stoppTurnering.forEach(f => { try { f(); } catch { /* allerede stoppet */ } });
  stoppTurnering = [];
  sett({ spillere: [], kamper: [], lag: [] });
  if (!tid) return;
  stoppTurnering.push(lyttSpillere(tid, spillere => sett({ spillere }), feil));
  stoppTurnering.push(lyttKamper(tid, kamper => sett({ kamper }), feil));
  stoppTurnering.push(lyttLag(tid, lag => sett({ lag }), feil));
}

/** Velger turneringen man følger (null = ingen). Huskes per klubb. */
export function velgTurnering(tid) {
  if (klubbId) skriv(turneringNokkel(klubbId), tid);
  if (tid === turneringId) { oppdaterTurnering(); return; }
  turneringId = tid ?? null;
  lyttPaTurnering(turneringId);
  oppdaterTurnering();
}

// ── Klubben ──

/** Velger klubb (null = ingen). Huskes på enheten. */
export function velgKlubb(kid) {
  kid = kid ?? null;
  skriv(KLUBB_NOKKEL, kid);
  const klubb = kid ? (tilstand().klubber.find(k => k.id === kid) ?? null) : null;
  if (kid === klubbId) { sett({ klubb }); return; }
  klubbId = kid;
  stoppKlubb?.();
  stoppKlubb = null;
  turneringId = null;
  lyttPaTurnering(null);
  sett({ klubb, turneringer: [], turneringerLastet: false, turnering: null });
  if (!kid) return;
  const huskes = les(turneringNokkel(kid));
  stoppKlubb = lyttTurneringer(kid, turneringer => {
    sett({ turneringer, turneringerLastet: true, feil: null });
    // Husket turnering: følg den igjen hvis den fortsatt finnes
    if (turneringId === null && huskes && turneringer.some(t => t.id === huskes)) velgTurnering(huskes);
    else oppdaterTurnering();
  }, feil);
}

export function valgtKlubbId() {
  return klubbId;
}

/**
 * Finner turneringen med koden og velger klubben og turneringen.
 * → turnering | null
 */
export async function apneMedKode(kode) {
  const t = await finnTurneringMedKode(kode);
  if (!t) return null;
  if (t.klubbId) velgKlubb(t.klubbId);
  // Turneringen kommer med i klubbens liste straks lytteren svarer
  turneringId = null;
  velgTurnering(t.id);
  if (!tilstand().turnering) sett({ turnering: t });
  return t;
}

/** En turneringskode som ikke er i bruk. */
export async function lagLedigKode(klubbNavn) {
  for (let i = 0; i < 8; i++) {
    const kode = lagTurneringskode(klubbNavn);
    if (!(await finnTurneringMedKode(kode))) return kode;
  }
  throw new Error('Fant ingen ledig turneringskode. Prøv igjen.');
}

// ── Lenker ──

/** Adressen til appen (uten ?… og #…). */
export function appAdresse() {
  return location.origin + location.pathname.replace(/[^/]*$/, '');
}

export function lenkeTilTurnering(t) {
  return `${appAdresse()}?t=${encodeURIComponent(t.kode ?? '')}`;
}

/** Lenke til storskjermen for en turnering. */
export function lenkeTilStorskjerm(t) {
  return `${appAdresse()}?skjerm=${encodeURIComponent(t.kode ?? '')}`;
}

export function lenkeTilKlubb(kid) {
  return `${appAdresse()}?klubb=${encodeURIComponent(kid)}`;
}

/**
 * Starter appen: henter klubbene, og velger klubb og turnering ut fra
 * lenken eller det som er husket.
 * → Promise<'turnering' | 'storskjerm' | 'klubb' | 'velg-klubb' | { feil: tekst }>  (hvor appen skal starte)
 */
export function start() {
  return new Promise(svar => {
    let forste = true;
    lyttKlubber(async klubber => {
      sett({ klubber, lastet: true, feil: null });
      if (klubbId) sett({ klubb: klubber.find(k => k.id === klubbId) ?? null });
      if (!forste) return;
      forste = false;

      const url = new URL(location.href);
      // Storskjermen beholder ?skjerm=… i adressen, så den starter likt etter en omstart
      const skjerm = url.searchParams.get('skjerm');
      if (skjerm) {
        try {
          const t = await apneMedKode(skjerm);
          return svar(t ? 'storskjerm' : { feil: `Fant ingen turnering med koden ${skjerm.toUpperCase()}.` });
        } catch (e) { feil(e); return svar({ feil: 'Får ikke kontakt med databasen.' }); }
      }
      const kode = url.searchParams.get('t');
      const fraLenke = url.searchParams.get('klubb');
      // Fjern ?t=… og ?klubb=… fra adressefeltet, så det ikke velges på nytt ved oppdatering
      if (kode || fraLenke) history.replaceState(null, '', url.pathname);

      if (kode) {
        try {
          const t = await apneMedKode(kode);
          if (t) return svar('turnering');
          return svar({ feil: `Fant ingen turnering med koden ${kode.toUpperCase()}.` });
        } catch (e) { feil(e); }
      }
      const kid = (fraLenke && klubber.some(k => k.id === fraLenke)) ? fraLenke : les(KLUBB_NOKKEL);
      if (kid && klubber.some(k => k.id === kid)) {
        velgKlubb(kid);
        return svar('klubb');
      }
      svar('velg-klubb');
    }, e => { sett({ lastet: true }); feil(e); svar('velg-klubb'); });
  });
}
