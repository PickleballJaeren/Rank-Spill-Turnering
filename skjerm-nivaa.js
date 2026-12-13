// ════════════════════════════════════════════════════════
// skjerm-nivaa.js — nivåinndeling, lag, bytter og grupper
// Admin velger metode (1+8 eller tilfeldig), bytter spillere og bekrefter.
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger } from './felles-hjelpere.js';
import { naviger, registrerSkjerm } from './felles-navigasjon.js';
import { toast, visFeil, bekreft } from './felles-meldinger.js';
import { erAdmin } from './felles-admin.js';
import { topp, standardHandlinger, tom, boks, adminKnapp } from './felles-visning.js';
import { byttSpillere, flyttedeSpillere, sigma, kanSpilleIEnGruppe, gruppeKamper } from './regel-lag.js';
import { sjekkDeling } from './regel-nivaa.js';
import { oppdaterTurnering } from './data-turneringer.js';
import { lagForslag, lagForslagForNivaa, grupperForUtkast, plassMap, bekreftLag, enGruppeValgt } from './drift-turnering.js';
import { navn as kortNavn, spillerMap } from './utregning.js';

const el = () => document.getElementById('skjerm-nivaa');
let koblet = false;
let valgt = null;
let opptatt = false;

function lagRad(d, l, { gruppe, plass, sm, flyttet, kanBytte, meg }) {
  const chip = id => {
    if (!id) return '<span class="sp-chip tom">Mangler makker</span>';
    const p = plass.get(id);
    const klasser = ['sp-chip', id === valgt ? 'valgt' : '', flyttet.has(id) ? 'flyttet' : '', id === meg ? 'meg' : ''].join(' ');
    const tekst = `${esc(kortNavn(d, id, sm))}${p ? ` <span class="sp-plass">(${p})</span>` : ''}`;
    return kanBytte
      ? `<button type="button" class="${klasser}" data-h="spiller" data-id="${id}">${tekst}</button>`
      : `<span class="${klasser}">${tekst}</span>`;
  };
  const s = sigma(l, plass);
  return `
    <div class="lag-rad-n">
      <span class="kode">${esc(l.kode)}</span>
      <span class="lag-spillere">${chip(l.spillere[0])}<span class="og">&amp;</span>${chip(l.spillere[1])}</span>
      <span class="sigma">${l.utenfra ? 'Utenfra' : `Σ${s}`}</span>
      <span class="gr-merke g${gruppe}">G${gruppe}</span>
    </div>`;
}

/** Valget mellom to grupper og én gruppe (alle mot alle) for 6–7 lag. */
function gruppeValg(d, n, antallLag, admin) {
  if (!kanSpilleIEnGruppe(antallLag)) return '';
  const en = enGruppeValgt(d, n, antallLag);
  const tekst = e => {
    const x = gruppeKamper(antallLag, e);
    const per = x.perLag[0] === x.perLag[1] ? x.perLag[0] : `${x.perLag[0]}–${x.perLag[1]}`;
    return `${per} kamper per lag · ${x.totalt} totalt`;
  };
  if (!admin) return `<div class="hjelp">Gruppespill: ${en ? 'én gruppe, alle mot alle' : 'to grupper'} · ${tekst(en)}</div>`;
  return `
    <div class="config-etikett" style="margin-top:6px">Gruppespill</div>
    <div class="velger-rad">
      <button type="button" class="vk ${!en ? 'aktiv' : ''}" data-h="enGruppe" data-n="${n}" data-v="0">To grupper<span class="valg-under" style="display:block">${tekst(false)}</span></button>
      <button type="button" class="vk ${en ? 'aktiv' : ''}" data-h="enGruppe" data-n="${n}" data-v="1">Én gruppe, alle mot alle<span class="valg-under" style="display:block">${tekst(true)}</span></button>
    </div>
    <div class="hjelp">${en
      ? 'Flere kamper og en sikrere tabell, men gruppespillet tar lengre tid. Sluttspillet blir semifinaler 1–4 og 2–3, eller rene plasseringskamper.'
      : 'Grupper på 3 gir bare 2 kamper per lag, og står alle likt på seire, avgjør poengforskjellen.'}</div>`;
}

function nivaaKort(d, n, utkast, grupper, { admin, flyttet, plass, sm, meg, forslag = utkast }) {
  const lag = utkast[n] ?? [];
  const opprinnelig = forslag[n] ?? lag;
  const metode = d.turnering.metoder?.[n] ?? 'seedet';
  const seedTekst = n === 1 ? '1+8 · 2+7 · 3+6 …' : (() => {
    const p = [...opprinnelig.flatMap(l => l.spillere)].map(id => plass.get(id)).filter(Boolean).sort((a, b) => a - b);
    return p.length ? `${p[0]}+${p[p.length - 1]} · ${p[1]}+${p[p.length - 2]} …` : 'Best + dårligst';
  })();
  const rader = liste => liste.map(l => lagRad(d, l, { gruppe: grupper[n].get(l.kode), plass, sm, flyttet, kanBytte: admin, meg })).join('');
  const antallSpillere = lag.reduce((s, l) => s + l.spillere.filter(Boolean).length, 0);
  let innhold;
  if (n === 1) {
    const A = lag.filter(l => l.pulje === 'A'), B = lag.filter(l => l.pulje === 'B');
    // Plassområdet til puljen slik appen foreslo det (bytter endrer ikke puljens plasser)
    const pA = opprinnelig.filter(l => l.pulje === 'A').flatMap(l => l.spillere).map(id => plass.get(id)).filter(Boolean);
    const pB = opprinnelig.filter(l => l.pulje === 'B').flatMap(l => l.spillere).map(id => plass.get(id)).filter(Boolean);
    const omrade = p => (p.length ? `plass ${Math.min(...p)}–${Math.max(...p)}` : '');
    innhold = `<div class="under-etikett">Pulje A · ${omrade(pA)}</div>${rader(A)}
               <div class="under-etikett">Pulje B · ${omrade(pB)}${B.some(l => l.utenfra) ? ' + lag utenfra' : ''}</div>${rader(B)}`;
  } else {
    innhold = rader(lag);
  }
  return `
    <div class="kort nivaa-kort n${n}"><div class="kort-innhold stabel-tett">
      <div class="nivaa-hode"><h2 class="nivaa-tittel n${n}">Nivå ${n}</h2><span class="dempet">${antallSpillere} spillere · ${lag.length} lag</span></div>
      ${admin ? `<div class="velger-rad">
        <button type="button" class="vk ${metode === 'seedet' ? 'aktiv' : ''}" data-h="metode" data-n="${n}" data-m="seedet">${seedTekst}</button>
        <button type="button" class="vk ${metode === 'tilfeldig' ? 'aktiv' : ''}" data-h="metode" data-n="${n}" data-m="tilfeldig">Tilfeldig</button>
      </div>` : ''}
      ${gruppeValg(d, n, lag.length, admin)}
      ${innhold}
    </div></div>`;
}

function tegn() {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;
  if (!t) {
    rot.innerHTML = `${topp({ tittel: 'Nivåinndeling' })}<div class="scroll-omrade">${tom('Ingen aktiv turnering')}</div>`;
    return;
  }
  const sm = spillerMap(d);
  const meg = megId();
  const hode = topp({ tittel: 'Nivåinndeling', under: 'Lag og bytter', hoyre: adminKnapp(d) });

  if (t.fase === 'kvalifisering') {
    rot.innerHTML = `${hode}<div class="scroll-omrade">${tom('Kvalifiseringen pågår', 'Lagene settes sammen når kvalifiseringen er ferdig.')}</div>`;
    return;
  }

  // Etter at lagene er bekreftet: vis de faktiske lagene
  if (t.fase !== 'nivaa') {
    const utkast = { 1: [], 2: [] };
    const grupper = { 1: new Map(), 2: new Map() };
    for (const l of d.lag) {
      utkast[l.nivaa].push(l);
      grupper[l.nivaa].set(l.kode, l.gruppe);
    }
    for (const n of [1, 2]) utkast[n].sort((a, b) => String(a.kode).localeCompare(String(b.kode), 'nb', { numeric: true }));
    const plass = plassMap(d);
    rot.innerHTML = `${hode}<div class="scroll-omrade">
      ${boks('Lagene er bekreftet.', 'ok')}
      ${[1, 2].map(n => nivaaKort(d, n, utkast, grupper, { admin: false, flyttet: new Set(), plass, sm, meg })).join('')}
      <button type="button" class="knapp knapp-primaer" data-h="gaTil" data-til="gruppespill">Til gruppespillet →</button>
    </div>`;
    return;
  }

  const admin = erAdmin();
  const utkast = t.lagUtkast ?? { 1: [], 2: [] };
  const forslag = t.lagForslag ?? utkast;
  const grupper = grupperForUtkast(d, utkast);
  const plass = plassMap(d);
  const flyttet = flyttedeSpillere(forslag, utkast);
  const mangler = [1, 2].some(n => (utkast[n] ?? []).some(l => l.spillere.some(id => !id)));
  const totalt = (t.rekkefolge?.length ?? 0) + (t.innstillinger?.utenfra?.spillere ? 2 : 0);
  const deling = sjekkDeling(totalt, t.innstillinger?.nivaa1 ?? 16);
  const valgtNavn = valgt ? sm.get(valgt)?.navn : null;

  rot.innerHTML = `${hode}
    <div class="scroll-omrade">
      ${admin
        ? boks('Trykk på to spillere for å bytte dem – også mellom pulje A og B og mellom nivå 1 og 2. Tallet i parentes er plassen fra kvalifiseringen, Σ er lagets samlede rangering.', 'info')
        : boks('Admin setter sammen lagene. Dette er et foreløpig forslag.', 'info')}
      ${valgtNavn ? `<div class="valgt-banner"><span><strong>${esc(valgtNavn)}</strong> er valgt – trykk på spilleren du vil bytte med</span><button type="button" class="knapp-liten-omriss" data-h="avbrytValg">Avbryt</button></div>` : ''}
      ${!deling.ok ? boks(esc(deling.feil.join(' ')), 'advarsel') : ''}
      ${mangler ? boks('Ett lag mangler makker (oddetall spillere). Endre antall i nivå 1, eller sett inn en spiller igjen fra Admin.', 'feil') : ''}
      ${admin ? `
        <div class="kort"><div class="kort-innhold to-kol to-kol-midt">
          <div><div class="config-etikett">Spillere i nivå 1</div>
            <div class="trinn"><button type="button" class="trinn-knapp" data-h="nivaa1" data-d="-1" aria-label="Færre">−</button>
            <div class="trinn-verdi">${t.innstillinger?.nivaa1 ?? 16}</div>
            <button type="button" class="trinn-knapp" data-h="nivaa1" data-d="1" aria-label="Flere">+</button></div></div>
          <div class="hjelp">Endring lager et nytt forslag og fjerner byttene.</div>
        </div></div>` : ''}
      ${[1, 2].map(n => nivaaKort(d, n, utkast, grupper, { admin, flyttet, plass, sm, meg, forslag })).join('')}
      <div class="boks boks-info">
        <span class="gr-merke g1">G1</span><span class="gr-merke g2">G2</span>
        <span>Gruppene fordeles etter samlet rangering: beste lag i gruppe 1, nest beste i gruppe 2, så fram og tilbake.</span>
      </div>
      ${admin ? `
        <div class="knapp-rad">
          <button type="button" class="knapp knapp-omriss" data-h="tilbakestill" ${opptatt ? 'disabled' : ''}>Tilbakestill</button>
          ${[1, 2].some(n => t.metoder?.[n] === 'tilfeldig') ? `<button type="button" class="knapp knapp-omriss" data-h="trekkPaNytt" ${opptatt ? 'disabled' : ''}>Trekk på nytt</button>` : ''}
        </div>
        <button type="button" class="knapp knapp-gronn" data-h="bekreft" ${opptatt || mangler ? 'disabled' : ''}>Bekreft lag →</button>` : ''}
    </div>`;
}

async function lagre(endring, melding) {
  if (opptatt) return;
  opptatt = true; tegn();
  try {
    await oppdaterTurnering(tilstand().turnering.id, endring);
    if (melding) toast(melding);
  } catch (e) { visFeil(e, 'Kunne ikke lagre'); }
  finally { opptatt = false; tegn(); }
}

/**
 * Nytt forslag for valgte nivåer. Spillerne som står i nivået nå beholdes
 * (også de som er byttet inn), og settes sammen på nytt etter plassering.
 */
function nyttForslag(nivaaer, metoder = tilstand().turnering.metoder) {
  const d = tilstand();
  const t = d.turnering;
  const plass = plassMap(d);
  const forslag = { ...(t.lagForslag ?? {}) }, utkast = { ...(t.lagUtkast ?? {}) };
  for (const n of nivaaer) {
    const ids = (utkast[n] ?? []).filter(l => !l.utenfra).flatMap(l => l.spillere).filter(Boolean)
      .sort((a, b) => (plass.get(a) ?? 999) - (plass.get(b) ?? 999));
    const ny = lagForslagForNivaa(d, n, ids, metoder[n]);
    forslag[n] = ny; utkast[n] = ny;
  }
  return { lagForslag: forslag, lagUtkast: utkast };
}

/** Nytt forslag for begge nivåer fra hele rangeringen (ved endret antall i nivå 1). */
function heltNyttForslag(metoder, nivaa1) {
  const d = tilstand();
  const ny = lagForslag(d, d.turnering.rekkefolge ?? [], metoder, nivaa1);
  return { lagForslag: ny, lagUtkast: ny };
}

const handlinger = {
  ...standardHandlinger(),
  avbrytValg: () => { valgt = null; tegn(); },
  spiller: e => {
    const id = e.dataset.id;
    if (!valgt) { valgt = id; tegn(); return; }
    if (valgt === id) { valgt = null; tegn(); return; }
    const t = tilstand().turnering;
    const nytt = byttSpillere(t.lagUtkast, valgt, id);
    valgt = null;
    lagre({ lagUtkast: nytt });
  },
  metode: e => {
    const n = Number(e.dataset.n), m = e.dataset.m;
    const t = tilstand().turnering;
    const metoder = { ...(t.metoder ?? { 1: 'seedet', 2: 'seedet' }), [n]: m };
    valgt = null;
    lagre({ metoder, ...nyttForslag([n], metoder) });
  },
  enGruppe: e => {
    valgt = null;
    lagre({ [`enGruppe.${e.dataset.n}`]: e.dataset.v === '1' });
  },
  trekkPaNytt: () => {
    const t = tilstand().turnering;
    const nivaaer = [1, 2].filter(n => t.metoder?.[n] === 'tilfeldig');
    valgt = null;
    lagre(nyttForslag(nivaaer), 'Nytt forslag');
  },
  tilbakestill: () => {
    valgt = null;
    lagre({ lagUtkast: tilstand().turnering.lagForslag }, 'Tilbakestilt til forslaget');
  },
  nivaa1: e => {
    const t = tilstand().turnering;
    const ny = Math.max(2, (t.innstillinger?.nivaa1 ?? 16) + Number(e.dataset.d) * 2);
    valgt = null;
    lagre({ 'innstillinger.nivaa1': ny, ...heltNyttForslag(t.metoder, ny) });
  },
  bekreft: async () => {
    const ok = await bekreft({ tittel: 'Bekrefte lagene?', tekst: 'Lag og grupper låses, og kampene i gruppespillet opprettes.', ok: 'Bekreft' });
    if (!ok) return;
    opptatt = true; tegn();
    try {
      await bekreftLag(tilstand());
      toast('Lagene er bekreftet – gruppespillet kan starte');
      naviger('gruppespill');
    } catch (e) { visFeil(e, 'Kunne ikke bekrefte lagene'); }
    finally { opptatt = false; }
  },
};

registrerSkjerm('nivaa', { tegn, meny: 'kamper' });
