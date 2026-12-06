// ════════════════════════════════════════════════════════
// skjerm-arkiv.js — tidligere turneringer (kun lesing)
// ════════════════════════════════════════════════════════

import { tilstand } from './tilstand.js';
import { esc, ikon, kobleHandlinger, datoTekst } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { visFeil, bekreft, toast } from './felles-meldinger.js';
import { erAdmin, krevAdmin } from './felles-admin.js';
import { slettTurnering } from './data-turneringer.js';
import { topp, standardHandlinger, tom, kampKort } from './felles-visning.js';
import { faseNavn, kvalKamper, kampSted, spillerMap, gruppeData } from './utregning.js';
import { hentSpillere } from './data-spillere.js';
import { hentKamper } from './data-kamper.js';
import { hentLag } from './data-lag.js';
import { kvalTabellHtml, gruppeTabellHtml } from './skjerm-tabell.js';
import { rangeringHtml } from './skjerm-sluttspill.js';

const el = () => document.getElementById('skjerm-arkiv');
let koblet = false;
let apen = null;              // id for turneringen som er åpnet
let fane = 'resultat';
const buffer = new Map();     // id → { spillere, kamper, lag }
const laster = new Set();
let sletter = null;           // id for turneringen som slettes nå
let sistApnet = null;         // turneringen klubbsiden sist ba om å åpne

async function last(t) {
  if (buffer.has(t.id) || laster.has(t.id)) return;
  laster.add(t.id);
  try {
    const [spillere, kamper, lag] = await Promise.all([hentSpillere(t.id), hentKamper(t.id), hentLag(t.id)]);
    buffer.set(t.id, { spillere, kamper, lag });
  } catch (e) { visFeil(e, 'Kunne ikke hente turneringen'); }
  finally { laster.delete(t.id); tegn(); }
}

/** Data for en turnering: aktiv turnering er alltid fersk. */
function dataFor(t) {
  const d = tilstand();
  if (d.turnering?.id === t.id) return d;
  const b = buffer.get(t.id);
  return b ? { turnering: t, ...b } : null;
}

function vinnerTekst(t) {
  if (t.avbrutt) return `Avsluttet under ${faseNavn(t.avsluttetIFase).toLowerCase()}`;
  const v = n => t.resultat?.[n]?.find(r => r.plass === 1)?.navn;
  return [v(1) ? `Nivå 1: ${v(1)}` : '', v(2) ? `Nivå 2: ${v(2)}` : ''].filter(Boolean).join(' · ');
}

function detalj(t) {
  const d = dataFor(t);
  if (!d) { last(t); return '<div class="laster"><div class="laster-snurr"></div>Henter…</div>'; }
  const faner = ['resultat', 'kvalifisering', 'kamper'].map(f => `
    <button type="button" class="fane ${fane === f ? 'aktiv' : ''}" data-h="fane" data-f="${f}">${f === 'resultat' ? 'Resultat' : f === 'kvalifisering' ? 'Kvalifisering' : 'Kamper'}</button>`).join('');
  let innhold = '';
  if (fane === 'resultat') {
    innhold = [1, 2].map(n => {
      const rader = (t.resultat?.[n] ?? []).map(r => ({ plass: r.plass, tekst: esc(r.navn) }));
      return `<div class="under-etikett n${n}">Nivå ${n}</div>${rader.length ? rangeringHtml(rader) : `<div class="hjelp">${t.avbrutt ? 'Sluttspillet ble ikke ferdig' : 'Ikke ferdig'}</div>`}`;
    }).join('');
    if (d.lag?.length) {
      innhold += [1, 2].map(n => {
        const g = gruppeData(d, n);
        return g.antallLag ? `<div class="under-etikett">Gruppespill nivå ${n}</div>${[1, 2].map(nr => `<div class="hjelp">Gruppe ${nr}</div>${gruppeTabellHtml(d, g[nr])}`).join('')}` : '';
      }).join('');
    }
  } else if (fane === 'kvalifisering') {
    innhold = kvalTabellHtml(d, { visGrense: false });
  } else {
    const sm = spillerMap(d);
    const kv = kvalKamper(d);
    const andre = d.kamper.filter(k => k.fase !== 'kval').sort((a, b) => (a.fase === 'gruppe' ? 0 : 1) - (b.fase === 'gruppe' ? 0 : 1) || (a.nivaa ?? 0) - (b.nivaa ?? 0) || (a.rekkefolge ?? a.runde ?? 0) - (b.rekkefolge ?? b.runde ?? 0));
    innhold = [...kv, ...andre].map(k => kampKort(d, k, { sm, klikk: false, tittel: kampSted(d, k) })).join('') || tom('Ingen kamper');
  }
  const slett = erAdmin()
    ? `<button type="button" class="knapp knapp-omriss knapp-slett" data-h="slett" data-id="${t.id}" ${sletter ? 'disabled' : ''}>${sletter === t.id ? 'Sletter…' : `${ikon('soppel', 18)} Slett turneringen`}</button>`
    : '';
  return `<div class="faner">${faner}</div><div class="stabel">${innhold}</div>${slett}`;
}

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  if (params.apen && params.apen !== sistApnet) { apen = params.apen; sistApnet = params.apen; fane = 'resultat'; }
  const d = tilstand();
  const liste = d.turneringer ?? [];
  const under = esc(d.klubb?.navn ?? 'Tidligere turneringer');
  if (!liste.length) {
    rot.innerHTML = `${topp({ tittel: 'Arkiv', under })}<div class="scroll-omrade">${tom(d.turneringerLastet ? 'Ingen turneringer ennå' : 'Henter…')}</div>`;
    return;
  }
  rot.innerHTML = `
    ${topp({ tittel: 'Arkiv', under })}
    <div class="scroll-omrade stabel">
      ${liste.map(t => {
        const erApen = apen === t.id;
        const pagar = t.fase !== 'ferdig';
        return `
          <div class="kort arkiv-kort ${erApen ? 'apen' : ''} ${pagar ? 'pagar' : ''}">
            <button type="button" class="arkiv-hode" data-h="apne" data-id="${t.id}" aria-expanded="${erApen}">
              <span class="arkiv-venstre">
                <span class="arkiv-kort-tittel ${t.fase === 'ferdig' ? 'gull' : ''}">${esc(t.navn)}</span>
                <span class="arkiv-kort-dato">${esc(datoTekst(t.dato))}${pagar ? '' : vinnerTekst(t) ? ` · ${esc(vinnerTekst(t))}` : ''}</span>
              </span>
              ${pagar ? `<span class="pill pill-gronn">${esc(faseNavn(t.fase))}</span>` : ''}
              ${ikon(erApen ? 'pilOpp' : 'pilNed', 18)}
            </button>
            ${erApen ? `<div class="kort-innhold">${detalj(t)}</div>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

const handlinger = {
  ...standardHandlinger(),
  apne: e => { apen = apen === e.dataset.id ? null : e.dataset.id; fane = 'resultat'; tegn(); },
  fane: e => { fane = e.dataset.f; tegn(); },
  slett: async e => {
    const t = (tilstand().turneringer ?? []).find(x => x.id === e.dataset.id);
    if (!t || sletter) return;
    if (!(await krevAdmin('Slett turnering'))) return;
    const pagar = t.fase !== 'ferdig';
    const ok = await bekreft({
      tittel: 'Slette turneringen?',
      tekst: `«${esc(t.navn)}»${t.dato ? ` (${esc(datoTekst(t.dato))})` : ''} slettes for godt, med alle spillere, kamper og resultater.`
        + (pagar ? '<br><br><strong>Turneringen pågår.</strong> Alle som følger den, mister den.' : '')
        + '<br><br><strong>Kan ikke angres.</strong>',
      ok: 'Slett',
      fare: true,
    });
    if (!ok) return;
    sletter = t.id; tegn();
    try {
      await slettTurnering(t.id);
      buffer.delete(t.id);
      if (apen === t.id) apen = null;
      toast(`«${t.navn}» er slettet`);
    } catch (feil) {
      visFeil(feil, 'Kunne ikke slette turneringen');
    } finally {
      sletter = null; tegn();
    }
  },
};

registrerSkjerm('arkiv', { tegn, meny: 'arkiv' });
