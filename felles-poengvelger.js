// ════════════════════════════════════════════════════════
// felles-poengvelger.js — poengvelgeren (samme som i Americano-appen)
//
// To bokser (lag 1 og lag 2) og et rutenett med tall.
// Ved fast poengsum fylles det andre laget inn automatisk.
// Ved «til 11» foreslås det andre laget når det kan regnes ut
// (7 → 11, 10 → 12, 13 → 11). Forslaget er merket AUTO og kan endres.
// ════════════════════════════════════════════════════════

import { esc } from './felles-hjelpere.js';
import { hoyestePoeng, autoPoeng, erSumFormat, foreslaMotpoeng } from './regel-kampformat.js';

/**
 * Lager HTML for poengvelgeren.
 *   valgt: { p1, p2, aktiv: 1|2, auto: 1|2|null }  auto = siden som er fylt inn av appen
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
    const erAuto = !erAktiv && v !== null && v !== undefined && (sum || valgt.auto === nr);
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
    <div class="pv-etikett">Poeng – ${esc(navn[aktiv - 1])}${sum ? ' (det andre laget fylles inn)' : ' (det andre laget foreslås når det går)'}</div>
    <div class="poeng-picker" style="grid-template-columns:repeat(${kolonner},minmax(0,1fr))">
      ${tall.map(t => `<button type="button" class="poeng-picker-tall ${t === verdi ? 'valgt' : ''}" data-h="pvTall" data-v="${t}">${t}</button>`).join('')}
    </div>`;
}

/** Oppdaterer valget når et tall trykkes. Returnerer nytt valg. */
export function velgTall(format, valgt, tall) {
  const ny = { ...valgt };
  const aktiv = ny.aktiv ?? 1;
  const annen = aktiv === 1 ? 2 : 1;
  const sett = (nr, v) => { if (nr === 1) ny.p1 = v; else ny.p2 = v; };
  const verdi = nr => (nr === 1 ? ny.p1 : ny.p2);
  sett(aktiv, tall);
  if (ny.auto === aktiv) ny.auto = null; // man har valgt selv
  if (erSumFormat(format)) {
    sett(annen, autoPoeng(format, tall));
    ny.auto = annen;
    return ny;
  }
  const annenTom = verdi(annen) === null || verdi(annen) === undefined;
  if (annenTom || ny.auto === annen) {
    const forslag = foreslaMotpoeng(format, tall);
    if (forslag !== null) {
      sett(annen, forslag);
      ny.auto = annen;
    } else {
      if (ny.auto === annen) sett(annen, null); // gammelt forslag passer ikke lenger
      ny.auto = null;
      ny.aktiv = annen; // hopp videre til det andre laget
    }
  }
  return ny;
}
