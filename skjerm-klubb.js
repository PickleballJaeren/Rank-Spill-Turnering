// ════════════════════════════════════════════════════════
// skjerm-klubb.js — klubbsiden: turneringer som pågår, kode og arkiv
// Admin får også «Ny turnering», klubblenke, QR-kode per turnering
// og antall resultater som venter.
// ════════════════════════════════════════════════════════

import { tilstand, sett } from './tilstand.js';
import { esc, ikon, kobleHandlinger, datoTekst } from './felles-hjelpere.js';
import { naviger, registrerSkjerm } from './felles-navigasjon.js';
import { toast, visFeil, bekreft } from './felles-meldinger.js';
import { erAdmin, krevAdmin, loggUtAdmin } from './felles-admin.js';
import { topp, tom, boks, standardHandlinger } from './felles-visning.js';
import { visDeling } from './felles-deling.js';
import { velgTurnering, apneMedKode, lenkeTilTurnering, lenkeTilKlubb, lagLedigKode } from './felles-valg.js';
import { FASER, faseNavn, kampStatus } from './utregning.js';
import { lyttKamper } from './data-kamper.js';
import { hentTurneringerUtenKlubb, flyttTilKlubb } from './data-turneringer.js';

const el = () => document.getElementById('skjerm-klubb');
let koblet = false;
let opptatt = false;
let utenKlubb = null;          // eldre turneringer uten klubb (hentes for admin)
const venter = new Map();      // turnering-id → { stopp, antall }

/** Lytter på antall resultater som venter i hver turnering som pågår (bare for admin). */
function folgVenter(aktive) {
  const skal = new Set(erAdmin() ? aktive.map(t => t.id) : []);
  for (const [tid, v] of venter) {
    if (!skal.has(tid)) { v.stopp(); venter.delete(tid); }
  }
  for (const tid of skal) {
    if (venter.has(tid)) continue;
    const v = { antall: null, stopp: () => {} };
    venter.set(tid, v);
    v.stopp = lyttKamper(tid, kamper => {
      const n = kamper.filter(k => kampStatus(k) === 'venter').length;
      if (n !== v.antall) { v.antall = n; sett({}); }
    }, e => console.warn('[klubb] venter', e));
  }
}

async function hentUtenKlubb() {
  if (utenKlubb !== null) return;
  utenKlubb = [];
  try { utenKlubb = await hentTurneringerUtenKlubb(); sett({}); }
  catch (e) { console.warn('[klubb] uten klubb', e); }
}

function faseLinje(t) {
  const i = FASER.findIndex(f => f.id === t.fase);
  return `
    <div class="fase-linje fase-linje-kort" aria-label="Fase: ${esc(faseNavn(t.fase))}">
      ${FASER.map((f, j) => `
        <div class="fase-steg ${j < i ? 'ferdig' : j === i ? 'aktiv' : ''}">
          <div class="fase-strek"></div><span>${j === i && t.fase === 'kvalifisering' ? `Kval. ${t.aktivRunde ?? 1}/${t.innstillinger?.runder ?? 5}` : f.kort}</span>
        </div>`).join('')}
    </div>`;
}

function underTekst(t) {
  const deler = [];
  if (t.dato) deler.push(datoTekst(t.dato));
  if (t.fase === 'kvalifisering') deler.push(`runde ${t.aktivRunde ?? 1} av ${t.innstillinger?.runder ?? 5}`);
  else deler.push(faseNavn(t.fase).toLowerCase());
  return deler.join(' · ');
}

function turneringKort(t, { stor, admin }) {
  const v = venter.get(t.id)?.antall;
  const merke = admin && v !== null && v !== undefined
    ? `<span class="pill ${v ? 'pill-gul' : 'pill-gra'}">${v} venter</span>` : '';
  const hode = stor
    ? `<span class="hjem-status-dot aktiv"></span><span class="tk-navn-stor">${esc(t.navn)}</span>${merke}${admin ? '' : ikon('pil', 22)}`
    : `<span class="hjem-status-dot aktiv tk-dot-liten"></span><span class="tk-tekst"><span class="tk-navn">${esc(t.navn)}</span><span class="tk-under">${esc(underTekst(t))}</span></span>${merke}${admin ? '' : ikon('pil', 20)}`;
  const kropp = stor ? `<div class="tk-under tk-under-stor">${esc(underTekst(t))}${admin && t.kode ? ` · <span class="ingen-brudd">kode ${esc(t.kode)}</span>` : ''}</div>${faseLinje(t)}` : '';
  return `
    <div class="turnering-kort ${stor ? 'stor' : ''}">
      <button type="button" class="tk-apne" data-h="apne" data-id="${t.id}">
        <span class="tk-hode">${hode}</span>${kropp}
      </button>
      ${admin ? `
        <div class="tk-knapper">
          <button type="button" data-h="adminFor" data-id="${t.id}">Admin${v ? ` · godkjenn ${v}` : ''}</button>
          <button type="button" data-h="qr" data-id="${t.id}">${ikon('qr', 16)} QR-kode</button>
        </div>` : ''}
    </div>`;
}

function tegn() {
  const rot = el();
  if (!koblet) {
    kobleHandlinger(rot, handlinger);
    rot.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'kk-kode') { e.preventDefault(); handlinger.kode(); } });
    koblet = true;
  }
  const d = tilstand();
  const klubb = d.klubb;
  if (!klubb) {
    rot.innerHTML = `${topp({ tittel: 'Klubb' })}<div class="scroll-omrade">
      ${d.lastet ? tom('Ingen klubb valgt') : '<div class="laster"><div class="laster-snurr"></div>Henter klubben…</div>'}
      <button type="button" class="knapp knapp-primaer" data-h="byttKlubb">Velg klubb</button></div>`;
    return;
  }
  const admin = erAdmin();
  const aktive = d.turneringer.filter(t => t.fase !== 'ferdig');
  const ferdige = d.turneringer.filter(t => t.fase === 'ferdig');
  folgVenter(aktive);
  if (admin) hentUtenKlubb();

  const hode = topp({
    tittel: esc(klubb.navn),
    under: admin ? '<span class="admin-merke">ADMIN · PIN OK</span>' : 'Klubbside',
    venstre: 'logo',
    hoyre: '<button type="button" class="lenke-knapp" data-h="byttKlubb">Bytt klubb</button>',
  });

  let pagar;
  if (!d.turneringerLastet) pagar = '<div class="laster"><div class="laster-snurr"></div>Henter turneringer…</div>';
  else if (!aktive.length) pagar = tom('Ingen turnering pågår', admin ? 'Trykk «Ny turnering» for å starte en.' : 'Turneringene vises her når de starter.');
  else pagar = aktive.map((t, i) => turneringKort(t, { stor: i === 0, admin })).join('');

  const arkiv = !d.turneringerLastet ? '' : ferdige.length ? `
    <div class="kort arkiv-liste"><div class="kort-innhold">
      ${ferdige.slice(0, 3).map(t => `
        <button type="button" class="arkiv-linje" data-h="arkiv" data-id="${t.id}">
          <span class="arkiv-venstre">
            <span class="arkiv-kort-tittel gull">${esc(t.navn)}</span>
            <span class="arkiv-kort-dato">${esc(datoTekst(t.dato))}${t.resultat?.[1]?.[0]?.navn ? ` · Nivå 1: ${esc(t.resultat[1].find(r => r.plass === 1)?.navn ?? '')}` : ''}</span>
          </span>${ikon('pil', 18)}
        </button>`).join('')}
      <button type="button" class="lenke-knapp arkiv-alle" data-h="gaTil" data-til="arkiv">Vis alle (${d.turneringer.length})</button>
    </div></div>` : '<div class="hjelp">Ingen avsluttede turneringer ennå.</div>';

  const flytt = admin && utenKlubb?.length
    ? `<div class="boks boks-advarsel">${ikon('info', 18)}<span>${utenKlubb.length} turnering${utenKlubb.length > 1 ? 'er' : ''} fra før klubbene kom tilhører ingen klubb.
        <button type="button" class="lenke-knapp" data-h="flytt" ${opptatt ? 'disabled' : ''} style="display:block;padding:8px 0 0">Flytt til ${esc(klubb.navn)} →</button></span></div>`
    : '';

  rot.innerHTML = `${hode}
    <div class="scroll-omrade">
      ${d.feil ? boks(esc(d.feil), 'feil') : ''}
      ${admin ? `
        <div class="to-kol" style="margin-bottom:6px">
          <button type="button" class="knapp knapp-gronn knapp-lav" data-h="nyTurnering">${ikon('pluss', 18)} Ny turnering</button>
          <button type="button" class="knapp knapp-omriss" data-h="klubblenke">${ikon('qr', 18)} Klubblenke</button>
        </div>` : ''}
      ${flytt}
      <div class="etikett">Pågår nå</div>
      <div class="stabel">${pagar}</div>
      <div class="kode-rad">
        <label for="kk-kode" class="skjult">Turneringskode</label>
        <input class="tekstfelt" id="kk-kode" placeholder="Har du en kode? F.eks. JAER-K7P" autocomplete="off" autocapitalize="characters">
        <button type="button" class="knapp-liten-omriss" data-h="kode">Gå</button>
      </div>
      <div class="etikett">Arkiv</div>
      ${arkiv}
      ${admin
        ? `<button type="button" class="lenke-knapp lenke-dempet" data-h="loggUt">${ikon('logUt', 16)} Logg ut av admin</button>`
        : `<button type="button" class="lenke-knapp lenke-dempet" data-h="loggInn">${ikon('las', 16)} Logg inn som admin</button>`}
    </div>`;
}

const finn = id => tilstand().turneringer.find(t => t.id === id);

const handlinger = {
  ...standardHandlinger(),
  byttKlubb: () => naviger('velg-klubb'),
  apne: e => {
    const t = finn(e.dataset.id);
    if (!t) return;
    velgTurnering(t.id);
    naviger('hjem');
  },
  adminFor: async e => {
    const t = finn(e.dataset.id);
    if (!t || !(await krevAdmin())) return;
    velgTurnering(t.id);
    naviger('admin');
  },
  qr: e => {
    const t = finn(e.dataset.id);
    if (!t) return;
    if (!t.kode) return toast('Turneringen har ingen kode', 'advarsel');
    visDeling({
      url: lenkeTilTurnering(t),
      kode: t.kode,
      tittel: t.navn,
      tekst: 'Spillerne skanner QR-koden og kommer rett inn i turneringen. De kan også skrive inn koden på klubbsiden.',
    });
  },
  klubblenke: () => {
    const k = tilstand().klubb;
    visDeling({ url: lenkeTilKlubb(k.id), tittel: k.navn, tekst: 'Lenken åpner klubbsiden med alle turneringene til klubben.' });
  },
  arkiv: e => naviger('arkiv', { apen: e.dataset.id }),
  kode: async () => {
    const felt = el().querySelector('#kk-kode');
    const kode = felt?.value.trim();
    if (!kode) return felt?.focus();
    try {
      const t = await apneMedKode(kode);
      if (!t) return toast(`Fant ingen turnering med koden ${kode.toUpperCase()}`, 'advarsel');
      naviger('hjem');
    } catch (err) { visFeil(err, 'Kunne ikke hente turneringen'); }
  },
  nyTurnering: async () => { if (await krevAdmin('Ny turnering')) naviger('ny-turnering'); },
  loggInn: async () => { if (await krevAdmin()) tegn(); },
  loggUt: () => { loggUtAdmin(); toast('Logget ut av admin'); },
  flytt: async () => {
    const k = tilstand().klubb;
    const liste = utenKlubb ?? [];
    if (!liste.length || opptatt) return;
    const ok = await bekreft({
      tittel: `Flytte til ${esc(k.navn)}?`,
      tekst: `${liste.map(t => `«${esc(t.navn)}»`).join(', ')} blir en del av ${esc(k.navn)}, med arkiv og resultater.`,
      ok: 'Flytt',
    });
    if (!ok) return;
    opptatt = true; tegn();
    try {
      await flyttTilKlubb(liste, k.id, () => lagLedigKode(k.navn));
      toast(`${liste.length} turnering${liste.length > 1 ? 'er' : ''} flyttet`);
      utenKlubb = [];
    } catch (err) { visFeil(err, 'Kunne ikke flytte turneringene'); }
    finally { opptatt = false; tegn(); }
  },
};

registrerSkjerm('klubb', { tegn, meny: null });
