// ════════════════════════════════════════════════════════
// felles-visning.js — byggeklosser som går igjen på flere skjermer
// ════════════════════════════════════════════════════════

import { esc, ikon } from './felles-hjelpere.js';
import { parTekst, spillerMap, kampSpillere, kampSted, venterGodkjenning, kampStatus } from './utregning.js';
import { tilstand } from './tilstand.js';
import { erAdmin, krevAdmin } from './felles-admin.js';
import { naviger, tilbake } from './felles-navigasjon.js';

/**
 * Toppfelt.
 *   venstre: 'logo' (til hjem) | 'tilbake'
 *   hoyre:   ekstra HTML til høyre
 */
export function topp({ tittel, under = '', venstre = 'logo', hoyre = '' }) {
  const v = venstre === 'tilbake'
    ? `<button type="button" class="tilbake-btn" data-h="tilbake" aria-label="Tilbake">←</button>`
    : `<button type="button" class="app-logo" data-h="hjem" aria-label="Til turneringens hjem">RP</button>`;
  return `
    <header class="app-header">
      ${v}
      <div class="topp-tekst">
        <h1 class="app-name">${tittel}</h1>
        ${under ? `<div class="app-sub">${under}</div>` : ''}
      </div>
      <div class="header-right">${hoyre}</div>
    </header>`;
}

/** Tannhjulet til admin, med antall resultater som venter. */
export function adminKnapp(d) {
  const antall = venterGodkjenning(d).length;
  const merke = antall && erAdmin() ? `<span class="nav-badge">${antall}</span>` : '';
  return `<button type="button" class="ikon-knapp" data-h="admin" aria-label="Admin${antall ? `, ${antall} venter` : ''}">${ikon('tannhjul')}${merke}</button>`;
}

/** Fargemerke for status på en kamp. */
export function statusMerke(k, { min = false } = {}) {
  const s = kampStatus(k);
  if (s === 'godkjent') return '<span class="pill pill-gronn">Godkjent</span>';
  if (s === 'venter') return '<span class="pill pill-gul">Venter godkjenning</span>';
  if (k.fase !== 'kval' && k.igang && k.bane) return `<span class="pill pill-bla pill-na">Bane ${k.bane} · nå</span>`;
  if (min) return '<span class="pill pill-bla">Din kamp</span>';
  return '<span class="pill pill-gra">Ikke spilt</span>';
}

/** Poengene som vises på kortet (godkjent resultat, ellers siste forslag). */
export function visPoeng(k) {
  if (k.resultat) return [k.resultat.p1, k.resultat.p2];
  const f = k.forslag?.[k.forslag.length - 1];
  if (f) return [f.p1, f.p2];
  return [null, null];
}

/**
 * Kort for én kamp.
 *   tittel: tekst i hodet (standard: kampens sted)
 *   klikk:  true = hele kortet er en knapp (data-h="apneKamp")
 */
export function kampKort(d, k, { meg = null, tittel = null, klikk = true, sm = spillerMap(d) } = {}) {
  const [l1, l2] = kampSpillere(d, k);
  const min = meg && [...l1, ...l2].includes(meg);
  const [p1, p2] = visPoeng(k);
  const vant1 = p1 !== null && p1 > p2;
  const status = kampStatus(k);
  const farge = status === 'godkjent' ? 'gronn' : status === 'venter' ? 'gul' : '';
  const rad = (ids, p, vinner) => `
    <div class="lag-linje">
      <span class="${vinner ? 'vinner' : ''}">${ids.length ? esc(parTekst(d, ids, sm)) : '<span class="dempet">Avgjøres senere</span>'}</span>
      <span class="score ${farge} ${vinner ? 'vinner' : ''}">${p ?? '–'}</span>
    </div>`;
  const innhold = `
    <div class="kamp-hode"><span>${esc(tittel ?? kampSted(d, k))}</span>${statusMerke(k, { min })}</div>
    <div class="kamp-kropp">${rad(l1, p1, p1 !== null && vant1)}${rad(l2, p2, p2 !== null && !vant1)}</div>`;
  const klasser = `kamp-kort ${min ? 'min' : ''} ${status === 'venter' ? 'venter' : ''}`;
  if (!klikk) return `<div class="${klasser}">${innhold}</div>`;
  return `<button type="button" class="${klasser} klikkbar" data-h="apneKamp" data-id="${k.id}">${innhold}</button>`;
}

/** Faner for nivå 1 / nivå 2. */
export function nivaaFaner(aktiv, handling = 'nivaa') {
  return `
    <div class="faner" role="tablist">
      ${[1, 2].map(n => `<button type="button" role="tab" aria-selected="${aktiv === n}" class="fane ${aktiv === n ? `aktiv nivaa${n}` : ''}" data-h="${handling}" data-n="${n}">Nivå ${n}</button>`).join('')}
    </div>`;
}

/** Tom tilstand med ikon og tekst. */
export function tom(tittel, tekst = '') {
  return `<div class="tom-tilstand"><div class="tom-tittel">${tittel}</div>${tekst ? `<div class="tom-tekst">${tekst}</div>` : ''}</div>`;
}

/** Infolinje (blå), advarsel (gul) eller feil (rød). */
export function boks(tekst, type = 'info') {
  const i = type === 'info' ? 'info' : type === 'ok' ? 'hake' : 'advarsel';
  return `<div class="boks boks-${type}">${ikon(i, 18)}<span>${tekst}</span></div>`;
}

/** Handlinger som finnes på nesten alle skjermer. */
export function standardHandlinger() {
  return {
    hjem: () => naviger(tilstand().turnering ? 'hjem' : 'klubb'),
    klubb: () => naviger('klubb'),
    tilbake: () => tilbake(),
    admin: async () => { if (await krevAdmin()) naviger('admin'); },
    apneKamp: el => naviger('registrer', { kampId: el.dataset.id }),
    gaTil: el => naviger(el.dataset.til, el.dataset.n ? { nivaa: Number(el.dataset.n) } : {}),
  };
}
