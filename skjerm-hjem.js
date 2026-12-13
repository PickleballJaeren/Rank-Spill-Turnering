// ════════════════════════════════════════════════════════
// skjerm-hjem.js — hjem-skjermen for turneringen man følger
// ════════════════════════════════════════════════════════

import { tilstand, megId, settMeg } from './tilstand.js';
import { esc, ikon, initialer, datoTekst } from './felles-hjelpere.js';
import { naviger, registrerSkjerm } from './felles-navigasjon.js';
import { krevAdmin, erAdmin } from './felles-admin.js';
import { velg, toast } from './felles-meldinger.js';

const toastUtenKode = () => toast('Turneringen har ingen kode. Flytt den til klubben fra klubbsiden (admin).', 'advarsel');
import { kampKort, standardHandlinger, boks } from './felles-visning.js';
import { FASER, faseNavn, minNeste, kvalSpillere, spillerMap, venterGodkjenning, antallRunder, gruppensRunde, rundeSpennTekst, venterPaMeg, kampSpillere, parTekst } from './utregning.js';
import { kobleHandlinger } from './felles-hjelpere.js';
import { visDeling } from './felles-deling.js';
import { lenkeTilTurnering } from './felles-valg.js';

const el = () => document.getElementById('skjerm-hjem');
let koblet = false;

/** Hvilken skjerm «Kamper» skal gå til i hver fase. */
export function kampSkjerm(fase) {
  if (fase === 'nivaa') return 'nivaa';
  if (fase === 'gruppespill') return 'gruppespill';
  if (fase === 'sluttspill' || fase === 'ferdig') return 'sluttspill';
  return 'kvalifisering';
}

function tegn() {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  const d = tilstand();
  const t = d.turnering;

  const logo = `
    <div class="hjem-logo-blokk">
      <img src="logo.svg" alt="" class="hjem-logo" width="120" height="120">
      <div class="hjem-tittel">Rank &amp; Play</div>
      <div class="hjem-undertittel">Pickleball Tournament</div>
    </div>`;

  if (!d.lastet) {
    rot.innerHTML = `<div class="scroll-omrade">${logo}<div class="laster"><div class="laster-snurr"></div>Kobler til…</div></div>`;
    return;
  }

  if (d.feil) {
    rot.innerHTML = `<div class="scroll-omrade">${logo}${boks(`Får ikke kontakt med databasen. ${esc(d.feil)}`, 'feil')}</div>`;
    return;
  }

  const tilKlubb = d.klubb
    ? `<button type="button" class="tilbake-klubb" data-h="klubb">${ikon('tilbake', 18)} ${esc(d.klubb.navn)}</button>`
    : '';

  if (!t) {
    rot.innerHTML = `
      <div class="scroll-omrade">
        ${tilKlubb}
        ${logo}
        <div class="hjem-status-boks">
          <div class="hjem-status-dot"></div>
          <div><div class="hjem-status-tekst">Ingen turnering valgt</div>
          <div class="hjem-status-sub">Velg en turnering på klubbsiden</div></div>
        </div>
        <button type="button" class="knapp knapp-primaer" data-h="klubb">Til klubbsiden</button>
      </div>`;
    return;
  }

  const meg = megId();
  const sm = spillerMap(d);
  const megSpiller = meg ? sm.get(meg) : null;
  const faseIndeks = FASER.findIndex(f => f.id === t.fase);
  const minGruppe = megSpiller?.kvalGruppe ?? null;
  const underTekst = t.fase !== 'kvalifisering' ? faseNavn(t.fase)
    : minGruppe ? `Kvalifisering · gruppe ${minGruppe} · runde ${gruppensRunde(t, minGruppe)} av ${antallRunder(d)}`
      : `Kvalifisering · ${rundeSpennTekst(t)}`;

  const fremdrift = `
    <div class="fase-linje" aria-label="Fase: ${esc(faseNavn(t.fase))}">
      ${FASER.map((f, i) => `
        <div class="fase-steg ${i < faseIndeks ? 'ferdig' : i === faseIndeks ? 'aktiv' : ''}">
          <div class="fase-strek"></div><span>${f.kort}</span>
        </div>`).join('')}
    </div>`;

  const identitet = megSpiller
    ? `<div class="identitet">
        <div class="avatar">${esc(initialer(megSpiller.navn))}</div>
        <div class="identitet-tekst">Du er <strong>${esc(megSpiller.navn)}</strong></div>
        <button type="button" class="knapp-liten-omriss" data-h="velgMeg">Bytt</button>
      </div>`
    : `<button type="button" class="identitet identitet-tom" data-h="velgMeg">
        <div class="avatar">?</div>
        <div class="identitet-tekst">Hvem er du? <span class="dempet">Velg deg selv for å se dine kamper</span></div>
      </button>`;

  let neste = '';
  if (megSpiller) {
    const n = minNeste(d, meg);
    if (n?.kamp) {
      neste = `<div class="etikett">Din neste kamp</div>${kampKort(d, n.kamp, { meg, sm })}`;
    } else if (n?.pause) {
      neste = `<div class="etikett">Din neste kamp</div>${boks(`Du har pause i runde ${n.pause}.`, 'info')}`;
    }
  }

  const venter = erAdmin() ? venterGodkjenning(d).length : 0;

  // Resultater motstanderen har sendt inn, som denne spilleren kan bekrefte
  const aaBekrefte = megSpiller ? venterPaMeg(d, meg).map(({ kamp, forslag }) => {
    const [l1, l2] = kampSpillere(d, kamp);
    const motstander = l1.includes(meg) ? l2 : l1;
    return `<button type="button" class="boks boks-advarsel boks-knapp" data-h="apneKamp" data-id="${kamp.id}">${ikon('hake', 18)}<span><strong>Bekreft resultatet ${forslag.p1}–${forslag.p2}</strong><br>mot ${esc(parTekst(d, motstander, sm))}</span></button>`;
  }).join('') : '';

  rot.innerHTML = `
    <div class="scroll-omrade">
      ${tilKlubb}
      ${logo}
      <div class="hjem-status-boks">
        <div class="hjem-status-dot ${t.fase !== 'ferdig' ? 'aktiv' : ''}"></div>
        <div style="flex:1">
          <div class="hjem-status-tekst">${esc(t.navn)}</div>
          <div class="hjem-status-sub">${esc(underTekst)}${t.dato ? ` · ${esc(datoTekst(t.dato))}` : ''}</div>
        </div>
        <button type="button" class="lenke-knapp" data-h="folg">Følg live ›</button>
      </div>
      ${fremdrift}
      ${identitet}
      ${aaBekrefte}
      ${neste}
      ${venter ? `<button type="button" class="boks boks-advarsel boks-knapp" data-h="admin">${ikon('advarsel', 18)}<span>${venter} resultat${venter > 1 ? 'er' : ''} venter godkjenning</span></button>` : ''}
      <div class="hjem-knapp-grid">
        <button type="button" class="hjem-nav-knapp" data-h="folg">${ikon('kamper', 24)}<span>Kamper</span></button>
        <button type="button" class="hjem-nav-knapp" data-h="gaTil" data-til="tabell">${ikon('tabell', 24)}<span>Tabell</span></button>
        <button type="button" class="hjem-nav-knapp" data-h="admin">${ikon('tannhjul', 24)}<span>Admin</span></button>
        <button type="button" class="hjem-nav-knapp" data-h="gaTil" data-til="arkiv">${ikon('arkiv', 24)}<span>Arkiv</span></button>
      </div>
      ${erAdmin() ? `<button type="button" class="knapp knapp-omriss" data-h="delApp" style="margin-top:12px">${ikon('qr', 18)} Del turneringen (QR-kode og lenke)</button>` : ''}
    </div>`;
}

const handlinger = {
  ...standardHandlinger(),
  folg: () => naviger(kampSkjerm(tilstand().turnering?.fase)),
  // Knappen vises bare for admin, men sjekk likevel (PIN kan ha gått ut)
  delApp: async () => {
    if (!(await krevAdmin('Del turneringen'))) return;
    const t = tilstand().turnering;
    if (!t?.kode) return toastUtenKode();
    visDeling({
      url: lenkeTilTurnering(t),
      kode: t.kode,
      tittel: t.navn,
      tekst: 'Spillerne skanner QR-koden og kommer rett inn i turneringen. De kan også skrive inn koden på klubbsiden.',
    });
  },
  velgMeg: async () => {
    const d = tilstand();
    const liste = [...kvalSpillere(d), ...d.spillere.filter(s => s.utenfra)]
      .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
    const id = await velg({
      tittel: 'Hvem er du?',
      tekst: 'Valget huskes på denne telefonen.',
      valg: [...liste.map(s => ({ tekst: s.navn, verdi: s.id })), ...(megId() ? [{ tekst: 'Ikke valgt', verdi: '__ingen' }] : [])],
    });
    if (id === '__ingen') settMeg(null);
    else if (id) settMeg(id);
  },
};

registrerSkjerm('hjem', { tegn, meny: 'hjem' });
