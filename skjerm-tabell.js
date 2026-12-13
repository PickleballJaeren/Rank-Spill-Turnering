// ════════════════════════════════════════════════════════
// skjerm-tabell.js — kvalifiseringstabell og gruppetabeller
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger, medFortegn } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { topp, standardHandlinger, tom, boks, adminKnapp } from './felles-visning.js';
import { kvalResultat, forskjellForst, brukSnitt, nivaaGrense, venterGodkjenning, gruppeData, lagTekst, spillerMap, rangererEtterGruppeplass } from './utregning.js';
import { erSumFormat } from './regel-kampformat.js';
import { rekkefolgeTekst } from './regel-rangering.js';

const el = () => document.getElementById('skjerm-tabell');
let koblet = false;
let fane = 'kval';

/** Kvalifiseringstabellen som HTML (brukes også i arkivet). */
export function kvalTabellHtml(d, { meg = null, visGrense = true } = {}) {
  const { rader, minKamper } = kvalResultat(d);
  const snitt = brukSnitt(d);
  const sum = erSumFormat(d.turnering?.innstillinger?.kvalFormat);
  const gruppeplass = rangererEtterGruppeplass(d);
  const rekkefolge = rekkefolgeTekst({ sum, forskjellForst: forskjellForst(d) });
  const grense = nivaaGrense(d);
  const aktive = rader.filter(r => r.status !== 'trukket');
  const trukket = rader.filter(r => r.status === 'trukket');
  const tall = (x, verdi, des = 1) => (snitt ? (x.kamper ? verdi.toFixed(des) : '–') : verdi);
  const rad = (x, plass) => {
    const erMeg = x.id === meg;
    return `
      <div class="tabell-rad ${erMeg ? 'meg' : ''} ${x.status === 'trukket' ? 'trukket' : ''}">
        <span class="t-plass ${plass === 1 ? 'gull' : plass <= 3 ? 'bla' : ''}">${plass ?? '–'}</span>
        <span class="t-navn">${gruppeplass && x.gruppe && x.status !== 'trukket' ? `<span class="kode">G${x.gruppe}·${x.gruppePlass}</span> ` : ''}${esc(x.navn)}${erMeg ? ' <span class="dempet">(deg)</span>' : ''}${x.status === 'trukket' ? ' <span class="pill pill-gra">Trukket</span>' : x.fa ? ' <span class="pill pill-gra">Få kamper</span>' : ''}</span>
        <span class="t-tall">${x.kamper}</span>
        <span class="t-tall gronn sterk">${x.seire}</span>
        <span class="t-tall">${snitt ? tall(x, x.snittPoeng) : x.poeng}</span>
        ${sum ? '' : `<span class="t-tall dempet">${snitt ? (x.kamper ? medFortegn(x.snittDiff, 1) : '–') : medFortegn(x.diff)}</span>`}
      </div>`;
  };
  const kol = sum ? 'tabell-4' : 'tabell-5';
  let html = `<div class="tabell ${kol}">
    <div class="tabell-rad tabell-hode"><span>#</span><span>Spiller</span><span>K</span><span>S</span><span>${snitt ? 'Snitt' : 'P'}</span>${sum ? '' : '<span>+/−</span>'}</div>`;
  if (visGrense) html += `<div class="skille nivaa1">Nivå 1 · plass 1–${grense}</div>`;
  aktive.forEach((x, i) => {
    if (visGrense && i === grense) html += `<div class="skille nivaa2">Nivå 2 · plass ${grense + 1}–${aktive.length}</div>`;
    html += rad(x, i + 1);
  });
  if (trukket.length) html += `<div class="skille">Trukket</div>${trukket.map(x => rad(x, null)).join('')}`;
  html += '</div>';
  html += `<div class="hjelp sentrert">K = kamper · S = seire · ${snitt ? 'Snitt = poeng per kamp' : 'P = poeng'}${sum ? '' : ' · +/− = poengforskjell'}</div>`;
  html += gruppeplass
    ? `<div class="hjelp sentrert">Rangert etter plass i gruppen: alle gruppevinnere først, så alle toere, og så videre. Plassen i gruppen avgjøres av ${rekkefolge}. Spillere med samme plass fra ulike grupper har ikke møtt hverandre, og sammenlignes på det samme uten innbyrdes oppgjør. G3·2 = nr. 2 i gruppe 3.</div>`
    : `<div class="hjelp sentrert">Rangert på ${rekkefolge}.</div>`;
  if (snitt) {
    html += `<div class="hjelp sentrert">Regnes per kamp fordi ikke alle har like mange kamper.${minKamper > 1 ? ` Spillere med færre enn ${minKamper} kamper står etter de andre.` : ''}</div>`;
  }
  return html;
}

/** Én gruppetabell som HTML (brukes også i arkivet og på gruppespill-skjermen). */
export function gruppeTabellHtml(d, gruppe, { meg = null } = {}) {
  const sm = spillerMap(d);
  const lm = new Map((d.lag ?? []).map(l => [l.id, l]));
  return `<div class="tabell tabell-gruppe">
    <div class="tabell-rad tabell-hode"><span>#</span><span>Lag</span><span>K</span><span>S</span><span>+/−</span></div>
    ${gruppe.tabell.rader.map((r, i) => {
      const l = lm.get(r.id);
      const erMeg = meg && l?.spillere.includes(meg);
      return `<div class="tabell-rad ${erMeg ? 'meg' : ''}">
        <span class="t-plass ${i === 0 ? 'gull' : ''}">${i + 1}</span>
        <span class="t-navn"><span class="kode">${esc(l?.kode ?? '')}</span> ${esc(lagTekst(d, r.id, lm, sm))}</span>
        <span class="t-tall">${r.kamper}</span>
        <span class="t-tall gronn sterk">${r.seire}</span>
        <span class="t-tall dempet">${medFortegn(r.diff)}</span>
      </div>`;
    }).join('')}
  </div>`;
}

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  if (params.fane) fane = params.fane;
  const d = tilstand();
  const t = d.turnering;
  if (!t) {
    rot.innerHTML = `${topp({ tittel: 'Tabell' })}<div class="scroll-omrade">${tom('Ingen aktiv turnering')}</div>`;
    return;
  }
  const meg = megId();
  const faner = `
    <div class="faner" role="tablist">
      <button type="button" role="tab" class="fane ${fane === 'kval' ? 'aktiv' : ''}" aria-selected="${fane === 'kval'}" data-h="fane" data-f="kval">Kvalifisering</button>
      <button type="button" role="tab" class="fane ${fane === '1' ? 'aktiv nivaa1' : ''}" aria-selected="${fane === '1'}" data-h="fane" data-f="1">Nivå 1</button>
      <button type="button" role="tab" class="fane ${fane === '2' ? 'aktiv nivaa2' : ''}" aria-selected="${fane === '2'}" data-h="fane" data-f="2">Nivå 2</button>
    </div>`;

  let innhold;
  if (fane === 'kval') {
    const venter = venterGodkjenning(d).filter(k => k.fase === 'kval').length;
    innhold = `
      ${venter ? boks(`${venter} resultat${venter > 1 ? 'er' : ''} venter godkjenning og er ikke med ennå.`, 'advarsel') : ''}
      ${kvalTabellHtml(d, { meg })}`;
  } else {
    const n = Number(fane);
    const g = gruppeData(d, n);
    if (!g.antallLag) innhold = tom('Gruppespillet har ikke startet', 'Tabellene vises når lagene er satt sammen.');
    else innhold = [1, 2].filter(nr => g[nr].lag.length).map(nr => `
      <div class="etikett">Gruppe ${nr}</div>
      ${gruppeTabellHtml(d, g[nr], { meg })}`).join('');
  }

  rot.innerHTML = `
    ${topp({ tittel: 'Tabell', under: fane === 'kval' ? (t.fase === 'kvalifisering' ? 'Kvalifisering · live' : 'Kvalifisering') : `Nivå ${fane} · gruppespill`, hoyre: adminKnapp(d) })}
    <div class="scroll-omrade">${faner}${innhold}</div>`;
}

const handlinger = {
  ...standardHandlinger(),
  fane: e => { fane = e.dataset.f; tegn(); },
};

registrerSkjerm('tabell', { tegn, meny: 'tabell' });
