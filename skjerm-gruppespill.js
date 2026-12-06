// ════════════════════════════════════════════════════════
// skjerm-gruppespill.js — grupper, tabeller og kamper per nivå
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { topp, adminKnapp, kampKort, nivaaFaner, standardHandlinger, tom, boks } from './felles-visning.js';
import { formatHjelp } from './regel-kampformat.js';
import { gruppeData, spillerMap } from './utregning.js';
import { gruppeTabellHtml } from './skjerm-tabell.js';
import { erAdmin } from './felles-admin.js';

const el = () => document.getElementById('skjerm-gruppespill');
let koblet = false;
let nivaa = 1;

/** Velger nivået spilleren selv er med i, første gang skjermen vises. */
function mittNivaa(d, meg) {
  return d.lag.find(l => l.spillere.includes(meg))?.nivaa ?? null;
}
let nivaaSatt = false;

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;
  const meg = megId();
  if (params.nivaa) { nivaa = params.nivaa; nivaaSatt = true; }
  else if (!nivaaSatt && meg && mittNivaa(d, meg)) { nivaa = mittNivaa(d, meg); nivaaSatt = true; }

  if (!t || !d.lag.length) {
    rot.innerHTML = `${topp({ tittel: 'Gruppespill', hoyre: t ? adminKnapp(d) : '' })}<div class="scroll-omrade">${tom('Gruppespillet har ikke startet', 'Kampene vises når lagene er bekreftet.')}</div>`;
    return;
  }

  const g = gruppeData(d, nivaa);
  const sm = spillerMap(d);
  const spilt = g[1].kamper.concat(g[2].kamper).filter(k => k.status === 'godkjent').length;
  const totalt = g[1].kamper.length + g[2].kamper.length;
  const sluttStartet = !!t.sluttspill?.[nivaa];

  const gruppe = nr => {
    const gr = g[nr];
    if (!gr.lag.length) return '';
    const kamper = gr.kamper.map(k => {
      const a = g.lm.get(k.lag1Id)?.kode ?? '', b = g.lm.get(k.lag2Id)?.kode ?? '';
      return kampKort(d, k, { meg, sm, tittel: `${a} – ${b}` });
    }).join('');
    return `
      <div class="kort gruppe-kort">
        <div class="gruppe-hode"><h2 class="gruppe-tittel g${nr}">${g[2].lag.length ? `Gruppe ${nr}` : 'Alle mot alle'}</h2>
          <span class="dempet">${gr.kamper.filter(k => k.status === 'godkjent').length} av ${gr.kamper.length} kamper</span></div>
        ${gruppeTabellHtml(d, gr, { meg })}
        <div class="under-etikett" style="padding:10px 14px 4px">Kamper</div>
        <div class="kort-liste" style="padding:0 10px 10px">${kamper}</div>
      </div>`;
  };

  let slutt = '';
  if (sluttStartet) slutt = `<button type="button" class="knapp knapp-primaer" data-h="gaTil" data-til="sluttspill" data-n="${nivaa}">Til sluttspillet – nivå ${nivaa} →</button>`;
  else if (g.ferdig && erAdmin()) slutt = `<button type="button" class="knapp knapp-gronn" data-h="admin">Start sluttspillet fra Admin →</button>`;
  else if (g.ferdig) slutt = boks('Gruppespillet er ferdig. Admin starter sluttspillet.', 'ok');

  rot.innerHTML = `
    ${topp({ tittel: 'Gruppespill', under: `Nivå ${nivaa} · ${spilt} av ${totalt} kamper`, hoyre: adminKnapp(d) })}
    <div class="scroll-omrade">
      ${nivaaFaner(nivaa)}
      <div class="poeng-tips">Gruppespill: ${esc(formatHjelp(t.innstillinger?.gruppeFormat).replace('Spill til', 'til'))}</div>
      ${g.uavklart.length ? boks('Noen lag står helt likt. Admin trekker lodd.', 'advarsel') : ''}
      ${gruppe(1)}
      ${gruppe(2)}
      ${slutt}
    </div>`;
}

const handlinger = {
  ...standardHandlinger(),
  nivaa: e => { nivaa = Number(e.dataset.n); nivaaSatt = true; tegn(); },
};

registrerSkjerm('gruppespill', { tegn, meny: 'kamper' });
