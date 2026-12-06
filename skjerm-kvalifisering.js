// ════════════════════════════════════════════════════════
// skjerm-kvalifisering.js — gruppene, rundene og banene
//
// Hver gruppe spiller på sin egen bane og går videre i sitt eget tempo.
// «Nå» viser kampen hver gruppe spiller nå (din egen gruppe først).
// Rundeknappene viser hele oppsettet for én runde.
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { topp, adminKnapp, kampKort, standardHandlinger, tom, boks } from './felles-visning.js';
import { formatHjelp } from './regel-kampformat.js';
import {
  kvalSpillere, antallRunder, rundeStatus, spillerMap, navn, kvalGrupper, gruppensRunde, kampGruppe,
  gruppeRundeStatus, rundeSpennTekst,
} from './utregning.js';

const el = () => document.getElementById('skjerm-kvalifisering');
let koblet = false;
let valgt = 'na';            // 'na' eller et rundenummer

/** Spillere i gruppen som har pause i kampen/runden (ikke trukket). */
function pauseIGruppe(d, gruppe, kamper) {
  const spilte = new Set(kamper.flatMap(k => [...k.lag1, ...k.lag2]));
  return kvalSpillere(d).filter(s => s.kvalGruppe === gruppe && s.status !== 'trukket' && !spilte.has(s.id));
}

function pauseLinje(d, pause, meg, sm) {
  if (!pause.length) return '';
  return `<div class="pause-linje">Pause: ${pause.map(s => `<span class="${s.id === meg ? 'meg' : ''}">${esc(navn(d, s.id, sm))}</span>`).join(', ')}</div>`;
}

/** «Nå»: kampen hver gruppe spiller nå. */
function naVisning(d, meg, sm) {
  const t = d.turnering;
  const minGruppe = d.spillere.find(s => s.id === meg)?.kvalGruppe ?? null;
  const status = gruppeRundeStatus(d).sort((a, b) => (b.gruppe === minGruppe) - (a.gruppe === minGruppe) || a.gruppe - b.gruppe);
  if (!status.length) return tom('Ingen kamper', 'Kampoppsettet mangler.');
  return status.map(g => {
    const kort = g.kamper.map(k => kampKort(d, k, {
      meg, sm, tittel: `Gruppe ${g.gruppe} · Bane ${k.bane} · Runde ${g.runde}/${g.antall}`,
    })).join('');
    let merknad = '';
    if (g.ikkeSpilt.length) merknad = `<div class="gruppe-mangler">Runde ${[...new Set(g.ikkeSpilt.map(k => k.runde))].join(' og ')} mangler resultat – se rundeknappene over</div>`;
    else if (g.ferdig) merknad = '<div class="gruppe-ferdig">Gruppen er ferdig med kvalifiseringen</div>';
    else if (g.klar && !g.siste) {
      merknad = `<div class="gruppe-ferdig">${t.innstillinger?.autoRunde ? `Runde ${g.runde + 1} starter straks …` : `Venter på at admin starter runde ${g.runde + 1}`}</div>`;
    }
    return `<div class="gruppe-na ${g.gruppe === minGruppe ? 'min' : ''}">${kort}${pauseLinje(d, pauseIGruppe(d, g.gruppe, g.kamper), meg, sm)}${merknad}</div>`;
  }).join('');
}

/** Én runde: alle gruppenes kamper i den runden. */
function rundeVisning(d, r, meg, sm, ferdigKval) {
  const t = d.turnering;
  const status = rundeStatus(d, r);
  if (!status.kamper.length) return tom('Ingen kamper i denne runden');
  const perGruppe = new Map();
  for (const k of status.kamper) {
    const g = kampGruppe(k);
    if (!perGruppe.has(g)) perGruppe.set(g, []);
    perGruppe.get(g).push(k);
  }
  return [...perGruppe.entries()].sort((a, b) => a[0] - b[0]).map(([g, ks]) => {
    const startet = r <= gruppensRunde(t, g);
    const kort = ks.map(k => kampKort(d, k, {
      meg, sm, tittel: `Gruppe ${g} · Bane ${k.bane}${startet ? '' : ' · ikke startet'}`, klikk: startet && !ferdigKval,
    })).join('');
    return `<div class="gruppe-na">${kort}${pauseLinje(d, pauseIGruppe(d, g, ks), meg, sm)}</div>`;
  }).join('');
}

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;
  if (params.runde) valgt = params.runde;

  if (!t) {
    rot.innerHTML = `${topp({ tittel: 'Kamper' })}<div class="scroll-omrade">${tom('Ingen turnering valgt', 'Velg en turnering på klubbsiden.')}</div>`;
    return;
  }

  const antall = antallRunder(d);
  const ferdigKval = t.fase !== 'kvalifisering';
  if (ferdigKval && valgt === 'na') valgt = 1;
  if (valgt !== 'na' && (valgt < 1 || valgt > antall)) valgt = ferdigKval ? 1 : 'na';
  const meg = megId();
  const sm = spillerMap(d);
  const gs = gruppeRundeStatus(d);

  const chip = (verdi, tekst, klasse, etikett) => `<button type="button" class="runde-chip ${klasse}" data-h="runde" data-r="${verdi}" aria-pressed="${valgt === verdi}" aria-label="${etikett}">${tekst}</button>`;
  const chips = [
    ...(ferdigKval ? [] : [chip('na', 'Nå', valgt === 'na' ? 'valgt' : 'igang', 'Det som spilles nå')]),
    ...Array.from({ length: antall }, (_, i) => i + 1).map(n => {
      const st = rundeStatus(d, n);
      const klasse = n === valgt ? 'valgt'
        : st.kamper.length && st.godkjent === st.kamper.length ? 'ferdig'
          : gs.some(g => g.runde === n) ? 'igang' : '';
      return chip(n, n, klasse, `Runde ${n}`);
    }),
  ].join('');

  let indikator;
  if (ferdigKval) indikator = `<div class="runde-indikator dempet-ind">Kvalifiseringen er ferdig</div>`;
  else {
    const spiller = gs.filter(g => !g.klar).length;
    indikator = `<div class="runde-indikator"><div class="runde-prikk-live"></div>${esc(rundeSpennTekst(t).replace(/^r/, 'R'))} · ${spiller} av ${gs.length} baner spiller nå</div>`;
  }

  const innhold = valgt === 'na' ? naVisning(d, meg, sm) : rundeVisning(d, valgt, meg, sm, ferdigKval);
  const hjelp = ferdigKval ? '' : t.innstillinger?.autoRunde
    ? boks('Hver gruppe spiller i sitt eget tempo. Neste runde starter av seg selv når banen har sendt inn resultat.', 'info')
    : boks('Hver gruppe spiller i sitt eget tempo. Admin starter neste runde for hver gruppe.', 'info');

  rot.innerHTML = `
    ${topp({ tittel: valgt === 'na' ? 'Kvalifisering' : `Runde ${valgt}`, under: valgt === 'na' ? 'Spilles nå' : 'Kvalifisering', hoyre: adminKnapp(d) })}
    <div class="scroll-omrade">
      ${indikator}
      <div class="runde-chips" style="grid-template-columns:repeat(${antall + (ferdigKval ? 0 : 1)},minmax(0,1fr))">${chips}</div>
      <div class="poeng-tips">${esc(formatHjelp(t.innstillinger?.kvalFormat))}</div>
      ${valgt === 'na' ? hjelp : ''}
      <div class="kort-liste">${innhold}</div>
      ${gruppeOversikt(d, meg, sm)}
    </div>`;
}

/** Hvem som er i hvilken gruppe. */
function gruppeOversikt(d, meg, sm) {
  const grupper = kvalGrupper(d);
  if (!grupper.length) return '';
  return `
    <div class="etikett">Gruppene</div>
    <div class="kort"><div class="kort-innhold stabel-tett">
      ${grupper.map(g => `
        <div class="gruppe-oversikt-rad">
          <span class="gruppe-nr">Gruppe ${g.gruppe}</span>
          <span>${g.spillere.map(s => `<span class="${s.id === meg ? 'meg' : ''} ${s.status === 'trukket' ? 'trukket-navn' : ''}">${esc(navn(d, s.id, sm))}</span>`).join(', ')}</span>
        </div>`).join('')}
    </div></div>`;
}

const handlinger = {
  ...standardHandlinger(),
  runde: e => { valgt = e.dataset.r === 'na' ? 'na' : Number(e.dataset.r); tegn(); },
};

registrerSkjerm('kvalifisering', { tegn, meny: 'kamper' });
