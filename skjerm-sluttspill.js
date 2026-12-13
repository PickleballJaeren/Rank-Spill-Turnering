// ════════════════════════════════════════════════════════
// skjerm-sluttspill.js — sluttspill per nivå og endelig rangering
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { toast, visFeil, velg } from './felles-meldinger.js';
import { erAdmin } from './felles-admin.js';
import { topp, adminKnapp, kampKort, nivaaFaner, standardHandlinger, tom, boks } from './felles-visning.js';
import { formatHjelp } from './regel-kampformat.js';
import { RUNDER, kildeTekst, modusTekst, modusValg } from './regel-sluttspill.js';
import { sluttData, lagMap, spillerMap, lagTekst, kampStatus } from './utregning.js';
import { byttSluttspillModus, enGruppeSpilt } from './drift-turnering.js';

const el = () => document.getElementById('skjerm-sluttspill');
let koblet = false;
let nivaa = 1;
let nivaaSatt = false;

/** Sluttrangeringen som HTML (brukes også i arkivet). */
export function rangeringHtml(rader) {
  return rader.map(r => `
    <div class="rang-rad">
      <span class="rang-nummer rn-${Math.min(r.plass, 4)}">${r.plass}</span>
      <span class="rang-navn">${r.tekst}</span>
    </div>`).join('');
}

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;
  const meg = megId();
  if (params.nivaa) { nivaa = params.nivaa; nivaaSatt = true; }
  else if (!nivaaSatt && meg) {
    const n = d.lag.find(l => l.spillere.includes(meg))?.nivaa;
    if (n) { nivaa = n; nivaaSatt = true; }
  }
  if (!t) {
    rot.innerHTML = `${topp({ tittel: 'Sluttspill' })}<div class="scroll-omrade">${tom('Ingen aktiv turnering')}</div>`;
    return;
  }

  const s = sluttData(d, nivaa);
  const hode = topp({ tittel: 'Sluttspill', under: `Nivå ${nivaa}${s ? ` · ${esc(modusTekst(s.modus, s.grupper.antallLag))}` : ''}`, hoyre: adminKnapp(d) });
  if (!s) {
    rot.innerHTML = `${hode}<div class="scroll-omrade">${nivaaFaner(nivaa)}
      ${tom('Sluttspillet har ikke startet', 'Det starter når gruppespillet i dette nivået er ferdig.')}
      <button type="button" class="knapp knapp-omriss" data-h="gaTil" data-til="gruppespill" data-n="${nivaa}">← Til gruppespillet</button></div>`;
    return;
  }

  const lm = lagMap(d), sm = spillerMap(d);
  const kodeNavn = id => (id ? lm.get(id)?.kode : null);
  const seksjoner = RUNDER.map(r => {
    let kort = '';
    if (r.id === 'direkte') {
      kort = s.oppsett.direkte.map(x => {
        const id = s.plasser[x.kilde.g]?.[x.kilde.p - 1];
        return `<div class="rang-rad"><span class="rang-nummer rn-gronn">1</span><span class="rang-navn">${id ? `<span class="kode">${esc(kodeNavn(id))}</span> ${esc(lagTekst(d, id, lm, sm))}` : ''}<span class="rang-under">${kildeTekst(x.kilde)}</span></span></div>`;
      }).join('');
    } else {
      kort = s.oppsett.kamper.filter(k => k.runde === r.id).map(def => {
        const doc = s.perKode.get(def.kode);
        if (!doc) return '';
        const x = s.los.get(def.kode);
        const tittel = `${def.navn} · ${x.a && x.b ? `${kodeNavn(x.a)} – ${kodeNavn(x.b)}` : `${kildeTekst(def.a)} – ${kildeTekst(def.b)}`}`;
        return kampKort(d, doc, { meg, sm, tittel, klikk: !!(x.a && x.b) });
      }).join('');
    }
    return kort ? `<div class="etikett">${r.navn}</div><div class="kort-liste">${kort}</div>` : '';
  }).join('');

  const rangering = s.rangering
    ? `<div class="etikett">Sluttresultat</div><div class="kort"><div class="kort-innhold">${rangeringHtml(s.rangering.flatMap(r => r.lagIds.map(id => ({ plass: r.plass, tekst: `<span class="kode">${esc(kodeNavn(id))}</span> ${esc(lagTekst(d, id, lm, sm))}` }))))}</div></div>`
    : '';

  const kanBytte = erAdmin() && modusValg(s.grupper.antallLag, enGruppeSpilt(s.grupper)).length > 1 && [...s.perKode.values()].every(k => kampStatus(k) === 'planlagt');

  rot.innerHTML = `${hode}
    <div class="scroll-omrade">
      ${nivaaFaner(nivaa)}
      <div class="poeng-tips">Sluttspill: ${esc(formatHjelp(t.innstillinger?.sluttFormat).replace('Spill til', 'til'))}</div>
      ${rangering}
      ${seksjoner}
      ${s.oppsett.deltPlass ? `<div class="hjelp">${s.oppsett.deltPlass}</div>` : ''}
      ${kanBytte ? `<button type="button" class="knapp knapp-omriss" data-h="byttModus" style="margin-top:12px">Bytt sluttspillformat</button>` : ''}
      <button type="button" class="knapp knapp-omriss" data-h="gaTil" data-til="gruppespill" data-n="${nivaa}" style="margin-top:10px">← Gruppespillet</button>
    </div>`;
}

const handlinger = {
  ...standardHandlinger(),
  nivaa: e => { nivaa = Number(e.dataset.n); nivaaSatt = true; tegn(); },
  byttModus: async () => {
    const d = tilstand();
    const s = sluttData(d, nivaa);
    const modus = await velg({
      tittel: 'Sluttspillformat',
      valg: modusValg(s.grupper.antallLag, enGruppeSpilt(s.grupper)).map(m => ({ tekst: modusTekst(m, s.grupper.antallLag), under: m === s.modus ? 'Brukes nå' : '', verdi: m })),
    });
    if (!modus || modus === s.modus) return;
    try { await byttSluttspillModus(d, nivaa, modus); toast('Formatet er byttet'); }
    catch (e) { visFeil(e, 'Kunne ikke bytte format'); }
  },
};

registrerSkjerm('sluttspill', { tegn, meny: 'kamper' });
