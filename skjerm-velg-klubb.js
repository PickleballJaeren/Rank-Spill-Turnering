// ════════════════════════════════════════════════════════
// skjerm-velg-klubb.js — velg klubb (vises første gang, eller ved «Bytt klubb»)
// Den som drifter appen kan opprette nye klubber herfra (drifts-PIN).
// ════════════════════════════════════════════════════════

import { tilstand } from './tilstand.js';
import { esc, ikon, kobleHandlinger, klubbIdFraNavn, klubbKort } from './felles-hjelpere.js';
import { naviger, registrerSkjerm } from './felles-navigasjon.js';
import { toast, visFeil, apneArk } from './felles-meldinger.js';
import { krevDrift, pinHash } from './felles-admin.js';
import { boks } from './felles-visning.js';
import { velgKlubb } from './felles-valg.js';
import { opprettKlubb, klubbFinnes } from './data-klubber.js';
import { hentAktiveTurneringer } from './data-turneringer.js';

const el = () => document.getElementById('skjerm-velg-klubb');
let koblet = false;
let sok = '';
let aktive = null;        // Map(klubbId → antall turneringer som pågår)
let hentetAktive = 0;

const logo = `
  <div class="hjem-logo-blokk">
    <img src="logo.svg" alt="" class="hjem-logo" width="120" height="120">
    <div class="hjem-tittel">Rank &amp; Play</div>
    <div class="hjem-undertittel">Pickleball Tournament</div>
  </div>`;

/** Henter hvor mange turneringer som pågår i hver klubb (høyst hvert femte sekund). */
async function hentAktive() {
  if (Date.now() - hentetAktive < 5000) return;
  hentetAktive = Date.now();
  try {
    const liste = await hentAktiveTurneringer();
    aktive = new Map();
    for (const t of liste) if (t.klubbId) aktive.set(t.klubbId, (aktive.get(t.klubbId) ?? 0) + 1);
    oppdaterListe();
  } catch (e) { console.warn('[velg-klubb] Kunne ikke hente aktive turneringer', e); }
}

function listeHtml() {
  const d = tilstand();
  const s = sok.trim().toLowerCase();
  const klubber = d.klubber.filter(k => !s || k.navn.toLowerCase().includes(s));
  if (!d.klubber.length) return `<div class="hjelp sentrert" style="padding:16px 0">Ingen klubber er opprettet ennå.</div>`;
  if (!klubber.length) return `<div class="hjelp sentrert" style="padding:16px 0">Ingen klubb heter «${esc(sok)}».</div>`;
  return klubber.map(k => {
    const n = aktive?.get(k.id) ?? 0;
    const under = aktive === null ? '' : n ? `<span class="klubb-rad-under gronn">${n} turnering${n > 1 ? 'er' : ''} pågår</span>` : '<span class="klubb-rad-under">Ingen turnering nå</span>';
    return `
      <button type="button" class="klubb-rad" data-h="velg" data-id="${esc(k.id)}">
        <span class="klubb-merke">${esc(k.kort ?? klubbKort(k.navn))}</span>
        <span class="klubb-rad-tekst"><span class="klubb-rad-navn">${esc(k.navn)}</span>${under}</span>
        ${ikon('pil', 20)}
      </button>`;
  }).join('');
}

function oppdaterListe() {
  const liste = el().querySelector('#vk-liste');
  if (liste) liste.innerHTML = listeHtml();
}

/** Når skjermen vises: hent ferske tall. */
function tegn() {
  hentetAktive = 0;
  oppdater();
}

/** Når data endres mens skjermen vises. */
function oppdater() {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  if (!d.lastet) {
    rot.innerHTML = `<div class="scroll-omrade">${logo}<div class="laster"><div class="laster-snurr"></div>Kobler til…</div></div>`;
    return;
  }
  hentAktive();
  // Bare listen tegnes på nytt mens man skriver i søkefeltet
  if (rot.querySelector('#vk-sok') && document.activeElement?.id === 'vk-sok') { oppdaterListe(); return; }
  rot.innerHTML = `
    <div class="scroll-omrade">
      ${logo}
      ${d.feil ? boks(`Får ikke kontakt med databasen. ${esc(d.feil)}`, 'feil') : ''}
      <h1 class="vk-tittel">Velg klubben din</h1>
      ${d.klubber.length > 4 ? `
        <label class="sokeboks">
          ${ikon('sok', 18)}
          <span class="skjult">Søk etter klubb</span>
          <input id="vk-sok" data-endre="sok" value="${esc(sok)}" placeholder="Søk etter klubb" autocomplete="off">
        </label>` : ''}
      <div id="vk-liste" class="stabel-tett">${listeHtml()}</div>
      ${boks('Valget huskes på denne telefonen. Har du fått en QR-kode i hallen, skann den – da kommer du rett inn i turneringen.', 'info')}
      <div class="hjelp sentrert" style="margin-top:18px">Klubben din mangler? Kontakt den som drifter appen.</div>
      <button type="button" class="lenke-knapp lenke-dempet" data-h="nyKlubb">${ikon('pluss', 16)} Opprett klubb</button>
    </div>`;
}

/** Skjema for ny klubb. → Promise<{ navn, pin } | null> */
function klubbSkjema() {
  return new Promise(svar => {
    let besvart = false;
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">Ny klubb</h2>
        <div class="modal-tekst">Klubben får sin egen side, sitt eget arkiv og sin egen admin-PIN.</div>
        <label class="felt"><span class="config-etikett">Navn</span>
          <input class="tekstfelt" id="nk-navn" placeholder="F.eks. Jæren Pickleball" autocomplete="off" maxlength="60"></label>
        <label class="felt" style="margin-top:12px"><span class="config-etikett">Admin-PIN (4 siffer)</span>
          <input class="tekstfelt" id="nk-pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off"></label>
        <div class="modal-knapper" style="margin-top:18px">
          <button type="button" class="knapp knapp-omriss" data-h="lukk">Avbryt</button>
          <button type="button" class="knapp knapp-gronn" data-h="ok">Opprett</button>
        </div>`,
      handlinger: {
        ok: () => {
          const navn = ark.el.querySelector('#nk-navn').value.trim().replace(/\s+/g, ' ');
          const pin = ark.el.querySelector('#nk-pin').value.trim();
          if (!navn) return toast('Skriv inn navnet på klubben', 'advarsel');
          if (!/^\d{4}$/.test(pin)) return toast('PIN-en må være 4 siffer', 'advarsel');
          besvart = true; ark.lukk(); svar({ navn, pin });
        },
      },
      vedLukk: () => { if (!besvart) svar(null); },
    });
    setTimeout(() => ark.el.querySelector('#nk-navn')?.focus(), 50);
  });
}

const handlinger = {
  sok: e => { sok = e.value; oppdaterListe(); },
  velg: e => {
    velgKlubb(e.dataset.id);
    naviger('klubb');
  },
  nyKlubb: async () => {
    if (!(await krevDrift('Opprett klubb', 'Bare den som drifter appen kan opprette klubber. Skriv inn drifts-PIN-en.'))) return;
    const svar = await klubbSkjema();
    if (!svar) return;
    try {
      const d = tilstand();
      if (d.klubber.some(k => k.navn.toLowerCase() === svar.navn.toLowerCase())) return toast('Det finnes alt en klubb med det navnet', 'advarsel');
      const grunn = klubbIdFraNavn(svar.navn);
      let id = grunn;
      for (let i = 2; await klubbFinnes(id); i++) id = `${grunn}-${i}`;
      const hash = await pinHash(id, svar.pin);
      if (!hash) return toast('Appen må åpnes over https for å lagre PIN-en', 'feil');
      await opprettKlubb(id, { navn: svar.navn, kort: klubbKort(svar.navn), pinHash: hash });
      toast(`${svar.navn} er opprettet`);
      velgKlubb(id);
      naviger('klubb');
    } catch (e) { visFeil(e, 'Kunne ikke opprette klubben'); }
  },
};

registrerSkjerm('velg-klubb', { tegn, oppdater, meny: null });
