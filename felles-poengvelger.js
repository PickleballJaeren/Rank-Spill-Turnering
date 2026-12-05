// ════════════════════════════════════════════════════════
// felles-poengvelger.js — poengvelgeren (samme som i Americano-appen)
//
// To bokser (lag 1 og lag 2) og et rutenett med tall.
// Ved fast poengsum fylles det andre laget inn automatisk.
// ════════════════════════════════════════════════════════

import { esc } from './felles-hjelpere.js';
import { hoyestePoeng, autoPoeng, erSumFormat } from './regel-kampformat.js';

/**
 * Lager HTML for poengvelgeren.
 *   valgt: { p1, p2, aktiv: 1|2 }
 *   navn:  ['Kari L. & Ola N.', 'Per S. & Siri H.']
 */
export function poengvelgerHtml({ format, valgt, navn }) {
  const sum = erSumFormat(format);
  const maks = hoyestePoeng(format);
  const aktiv = valgt.aktiv ?? 1;
  const verdi = aktiv === 1 ? valgt.p1 : valgt.p2;
  const boks = (nr) => {
    const v = nr === 1 ? valgt.p1 : valgt.p2;
    const erAktiv = aktiv === nr;
    const erAuto = sum && !erAktiv && v !== null && v !== undefined;
    return `
      <div class="pv-side">
        <div class="pv-navn ${erAktiv ? 'aktiv' : ''}">${esc(navn[nr - 1])}</div>
        <button type="button" class="poeng-velger-boks ${erAktiv ? 'aktiv' : ''} ${erAuto ? 'auto' : ''}" data-h="pvBoks" data-nr="${nr}" aria-label="Poeng for ${esc(navn[nr - 1])}">
          ${v ?? '–'}${erAuto ? '<span class="pv-auto">AUTO</span>' : ''}
        </button>
      </div>`;
  };
  const kolonner = maks + 1 <= 12 ? 6 : 8;
  const tall = Array.from({ length: maks + 1 }, (_, i) => i);
  return `
    <div class="kamp-kort pv-kort">
      <div class="pv-rad">${boks(1)}<div class="vs-deler">–</div>${boks(2)}</div>
    </div>
    <div class="pv-etikett">Poeng – ${esc(navn[aktiv - 1])}${sum ? ' (det andre laget fylles inn)' : ''}</div>
    <div class="poeng-picker" style="grid-template-columns:repeat(${kolonner},minmax(0,1fr))">
      ${tall.map(t => `<button type="button" class="poeng-picker-tall ${t === verdi ? 'valgt' : ''}" data-h="pvTall" data-v="${t}">${t}</button>`).join('')}
    </div>`;
}

/** Oppdaterer valget når et tall trykkes. Returnerer nytt valg. */
export function velgTall(format, valgt, tall) {
  const ny = { ...valgt };
  const aktiv = ny.aktiv ?? 1;
  if (aktiv === 1) ny.p1 = tall; else ny.p2 = tall;
  if (erSumFormat(format)) {
    const rest = autoPoeng(format, tall);
    if (aktiv === 1) ny.p2 = rest; else ny.p1 = rest;
  } else if (aktiv === 1 && (ny.p2 === null || ny.p2 === undefined)) {
    ny.aktiv = 2; // hopp videre til lag 2
  }
  return ny;
}
