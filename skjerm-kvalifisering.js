// ════════════════════════════════════════════════════════
// skjerm-kvalifisering.js — runder, baner og pauser
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { topp, adminKnapp, kampKort, standardHandlinger, tom, boks } from './felles-visning.js';
import { formatHjelp } from './regel-kampformat.js';
import { kvalSpillere, antallRunder, rundeStatus, spillerMap, navn, kvalGrupper } from './utregning.js';

const el = () => document.getElementById('skjerm-kvalifisering');
let koblet = false;
let valgtRunde = null;
let sistAktiv = null;

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;
  if (params.runde) valgtRunde = params.runde;

  if (!t) {
    rot.innerHTML = `${topp({ tittel: 'Kamper' })}<div class="scroll-omrade">${tom('Ingen aktiv turnering', 'Admin oppretter en ny turnering fra hjem-skjermen.')}</div>`;
    return;
  }

  const aktiv = t.aktivRunde ?? 1;
  const antall = antallRunder(d);
  // Følg med når admin starter en ny runde
  if (sistAktiv !== aktiv) {
    if (valgtRunde === null || valgtRunde === sistAktiv) valgtRunde = aktiv;
    sistAktiv = aktiv;
  }
  if (!valgtRunde || valgtRunde > antall) valgtRunde = Math.min(aktiv, antall || 1);
  const r = valgtRunde;
  const meg = megId();
  const sm = spillerMap(d);
  const status = rundeStatus(d, r);
  const ferdigKval = t.fase !== 'kvalifisering';

  const chips = Array.from({ length: antall }, (_, i) => i + 1).map(n => {
    const st = rundeStatus(d, n);
    const klasse = n === r ? 'valgt' : st.kamper.length && st.godkjent === st.kamper.length ? 'ferdig' : n <= aktiv ? 'igang' : '';
    return `<button type="button" class="runde-chip ${klasse}" data-h="runde" data-r="${n}" aria-pressed="${n === r}" aria-label="Runde ${n}">${n}</button>`;
  }).join('');

  let indikator;
  if (ferdigKval) indikator = `<div class="runde-indikator dempet-ind">Kvalifiseringen er ferdig</div>`;
  else if (r < aktiv) indikator = `<div class="runde-indikator dempet-ind">Runde ${r} · ${status.godkjent} av ${status.kamper.length} godkjent</div>`;
  else if (r === aktiv) indikator = `<div class="runde-indikator"><div class="runde-prikk-live"></div>Runde ${r} pågår · ${status.innsendt} av ${status.kamper.length} baner har sendt inn</div>`;
  else indikator = `<div class="runde-indikator dempet-ind">Runde ${r} – starter senere</div>`;

  const spilte = new Set(status.kamper.flatMap(k => [...k.lag1, ...k.lag2]));
  const pause = kvalSpillere(d).filter(s => s.status !== 'trukket' && !spilte.has(s.id));

  const kort = status.kamper.map(k => {
    const kanApnes = r <= aktiv && !ferdigKval;
    return kampKort(d, k, { meg, sm, tittel: k.kvalGruppe ? `Gruppe ${k.kvalGruppe} · Bane ${k.bane}` : `Bane ${k.bane}`, klikk: kanApnes });
  }).join('');

  rot.innerHTML = `
    ${topp({ tittel: `Runde ${r}`, under: 'Kvalifisering', hoyre: adminKnapp(d) })}
    <div class="scroll-omrade">
      ${indikator}
      <div class="runde-chips" style="grid-template-columns:repeat(${Math.max(antall, 1)},minmax(0,1fr))">${chips}</div>
      <div class="poeng-tips">${esc(formatHjelp(t.innstillinger?.kvalFormat))}</div>
      ${pause.length ? `
        <div class="venteliste-boks">
          <div class="venteliste-tittel">Pause denne runden</div>
          <div class="pause-rutenett">${pause.map(s => `<span class="${s.id === meg ? 'meg' : ''}">${esc(navn(d, s.id, sm))}</span>`).join('')}</div>
        </div>` : ''}
      ${r > aktiv && !ferdigKval ? boks('Du kan se oppsettet nå. Resultater registreres når runden starter.', 'info') : ''}
      <div class="etikett">Baner</div>
      <div class="kort-liste">${kort || tom('Ingen kamper i denne runden')}</div>
      ${gruppeOversikt(d, meg, sm)}
    </div>`;
}

/** Hvem som er i hvilken gruppe (når det spilles i grupper). */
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
  runde: e => { valgtRunde = Number(e.dataset.r); tegn(); },
};

registrerSkjerm('kvalifisering', { tegn, meny: 'kamper' });
