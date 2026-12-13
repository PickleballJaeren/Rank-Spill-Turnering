// ════════════════════════════════════════════════════════
// skjerm-admin.js — godkjenning og admin-handlinger
// ════════════════════════════════════════════════════════

import { tilstand } from './tilstand.js';
import { esc, ikon, kobleHandlinger } from './felles-hjelpere.js';
import { naviger, registrerSkjerm, tilbake } from './felles-navigasjon.js';
import { toast, visFeil, bekreft, velg, apneArk } from './felles-meldinger.js';
import { erAdmin, krevAdmin, loggUtAdmin } from './felles-admin.js';
import { topp, standardHandlinger, kampKort, tom, boks } from './felles-visning.js';
import { TIL_11, TIL_15, formatTekst } from './regel-kampformat.js';
import { modusTekst } from './regel-sluttspill.js';
import { visDeling } from './felles-deling.js';
import { lenkeTilTurnering, lenkeTilStorskjerm } from './felles-valg.js';
import { VISNINGER } from './utregning-storskjerm.js';
import {
  venterGodkjenning, kvalSpillere, kvalResultat, spillerMap, faseNavn, kampSted, antallRunder, gruppeData, kvalGrupper,
  banerOversikt, nesteKamper, kampForLedigeBaner, baneDelingTekst, baneTildelinger, pauseKrav, kampLagIds, lagMap, lagTekst, gruppeRundeStatus,
} from './utregning.js';
import { merkInnsending } from './drift-selvgaende.js';
import {
  godkjennKamp, settPaBane, startNesteRunde, trekkSpiller, gjeninnsettSpiller, leggTilSpiller, kvalHindringer,
  avsluttKvalifisering, sluttspillKlar, settStorskjermVisning, startSluttspill, turneringFerdig, avsluttTurnering, trekkLodd, endreFormat,
} from './drift-turnering.js';

const el = () => document.getElementById('skjerm-admin');
let koblet = false;
let opptatt = false;

const meny = (h, ikonNavn, tittel, under, { klasse = '', data = '', av = false } = {}) => `
  <button type="button" class="meny-rad ${klasse}" data-h="${h}" ${data} ${av || opptatt ? 'disabled' : ''}>
    ${ikon(ikonNavn, 20)}
    <span><strong>${tittel}</strong>${under ? `<span class="meny-under">${under}</span>` : ''}</span>
  </button>`;

/** Ulike innsendte resultater for en kamp. */
function ulike(k) {
  const m = new Map();
  for (const f of [...(k.forslag ?? [])].reverse()) {
    const n = `${f.p1}-${f.p2}`;
    if (!m.has(n)) m.set(n, f);
  }
  return [...m.values()];
}

function godkjenningHtml(d) {
  const venter = venterGodkjenning(d).sort((a, b) => (a.runde ?? 0) - (b.runde ?? 0));
  if (!venter.length) return boks('Ingen resultater venter godkjenning.', 'ok');
  return venter.map(k => {
    const f = ulike(k);
    const konflikt = f.length > 1;
    return `
      <div class="godkjenn-kort ${konflikt ? 'konflikt' : ''}">
        ${kampKort(d, k, { klikk: false, tittel: kampSted(d, k) })}
        ${konflikt ? `<div class="hjelp" style="padding:0 14px">Ulike resultater er sendt inn – velg det riktige:</div>` : ''}
        <div class="godkjenn-knapper">
          ${f.map(x => `<button type="button" class="knapp-liten-gronn" data-h="godkjenn" data-id="${k.id}" data-p1="${x.p1}" data-p2="${x.p2}">
            Godkjenn ${x.p1}–${x.p2}${konflikt ? ` <span class="dempet-hvit">(${esc(x.av)})</span>` : ''}</button>`).join('')}
          <button type="button" class="knapp-liten-omriss" data-h="apneKamp" data-id="${k.id}">Overskriv</button>
        </div>
      </div>`;
  }).join('');
}

/** Banene i gruppespill og sluttspill: hva som spilles, og neste kamp til ledige baner. */
function banerHtml(d) {
  const t = d.turnering;
  if (t.fase !== 'gruppespill' && t.fase !== 'sluttspill') return '';
  const oversikt = banerOversikt(d);
  if (!oversikt.length) return '';
  const neste = nesteKamper(d);
  const forslag = new Map(kampForLedigeBaner(d).map(x => [x.bane, x]));
  const autoNa = new Set(baneTildelinger(d).map(x => x.bane));
  const pause = pauseKrav(d);
  const lm = lagMap(d), sm = spillerMap(d);
  const lagene = k => kampLagIds(d, k).map(id => `${lm.get(id)?.kode ?? '?'} ${lagTekst(d, id, lm, sm)}`).join(' – ');
  const rader = oversikt.map(b => {
    if (b.kamp) {
      return `
        <div class="bane-rad">
          <span class="bane-nr">${b.bane}</span>
          <span class="bane-info"><strong>${esc(kampSted(d, b.kamp))}</strong><span class="meny-under">${esc(lagene(b.kamp))}</span></span>
          <button type="button" class="knapp-liten-omriss" data-h="fjernBane" data-id="${b.kamp.id}" ${opptatt ? 'disabled' : ''}>Ta av</button>
        </div>`;
    }
    const x = forslag.get(b.bane);
    const k = x?.kamp;
    return `
      <div class="bane-rad ledig">
        <span class="bane-nr">${b.bane}</span>
        <span class="bane-info"><strong>Ledig${x?.laant ? ' · lånes ut' : ''}</strong><span class="meny-under">${k ? `Neste: ${esc(kampSted(d, k))} · ${esc(lagene(k))}${t.innstillinger?.autoBaner && pause && !autoNa.has(b.bane) ? ` · starter når lagene har hatt ${pause} min pause` : ''}` : 'Ingen kamper er klare'}</span></span>
        ${k ? `<button type="button" class="knapp-liten-gronn" data-h="settBane" data-id="${k.id}" data-bane="${b.bane}" ${opptatt ? 'disabled' : ''}>Start</button>` : ''}
      </div>`;
  }).join('');
  const iKo = neste.length - forslag.size;
  const auto = !!t.innstillinger?.autoBaner;
  const deling = t.innstillinger?.baneDeling === 'nivaa';
  const delingTekst = baneDelingTekst(d);
  return `
    <div class="etikett" style="margin-top:6px">Baner</div>
    <div class="stabel-tett">${rader}</div>
    <div class="hjelp" style="margin:6px 0 8px">${iKo > 0 ? `${iKo} kamp${iKo > 1 ? 'er' : ''} til er klar${iKo > 1 ? 'e' : ''}. ` : ''}Banen blir ledig når resultatet er sendt inn. Lag som har ventet lengst, går først, og ingen settes rett på igjen så lenge andre kamper er klare.</div>
    <div class="stabel">
      ${meny('autoBaner', 'neste', `Fyll ledige baner automatisk · ${auto ? 'på' : 'av'}`, auto ? 'Neste kamp i køen settes på banen med en gang' : 'Du trykker «Start» for hver bane')}
      ${meny('minPause', 'klokke', `Pause mellom kamper · ${pause ? `minst ${pause} min` : 'ingen krav'}`, pause ? 'Banen venter heller litt enn at et lag går rett på igjen' : 'Lag kan gå rett på igjen hvis ingen andre kamper er klare')}
      ${meny('baneDeling', 'tabell', `Faste baner per nivå · ${deling ? 'på' : 'av'}`, deling ? (delingTekst || 'Bare ett nivå – alle baner brukes') + ' · ledige baner lånes ut' : 'Alle nivåer bruker alle baner')}
    </div>`;
}

/** Rundene i kvalifiseringen: hvor hver gruppe er, og hvem som mangler resultat. */
function runderHtml(d) {
  const t = d.turnering;
  const auto = !!t.innstillinger?.autoRunde;
  const rader = gruppeRundeStatus(d).map(g => {
    // Det viktigste som mangler: resultat i runden nå, så kamper som aldri ble spilt, så godkjenning
    let status, klasse = '', kamp = null;
    const ikkeSpilt = g.ikkeSpilt.length ? `Runde ${[...new Set(g.ikkeSpilt.map(k => k.runde))].join(' og ')} mangler resultat` : '';
    if (g.ferdig) { status = 'Ferdig'; klasse = 'ok'; }
    else if (!g.klar) { status = `Mangler resultat${ikkeSpilt ? ` · også ${ikkeSpilt.charAt(0).toLowerCase()}${ikkeSpilt.slice(1)}` : ''}`; klasse = 'mangler'; kamp = g.mangler[0]; }
    else if (ikkeSpilt) { status = `${ikkeSpilt} – åpne og registrer`; klasse = 'mangler'; kamp = g.ikkeSpilt[0]; }
    else if (g.venter.length) { status = `${g.venter.length} resultat${g.venter.length > 1 ? 'er' : ''} venter godkjenning`; klasse = 'mangler'; kamp = g.venter[0]; }
    else if (g.siste) { status = 'Siste runde sendt inn'; klasse = 'ok'; }
    else { status = auto ? 'Sendt inn · neste runde starter straks' : 'Sendt inn · klar for neste runde'; klasse = 'ok'; }
    return `
      <div class="runde-rad">
        <span class="bane-nr">${g.gruppe}</span>
        <span class="bane-info"><strong>Gruppe ${g.gruppe} · runde ${g.runde}/${g.antall}</strong><span class="meny-under runde-status ${klasse}">${status}</span></span>
        ${kamp ? `<button type="button" class="knapp-liten-omriss" data-h="apneKamp" data-id="${kamp.id}">Åpne</button>` : ''}
        ${!g.siste && (!g.klar || !auto) ? `<button type="button" class="knapp-liten-omriss" data-h="nesteRunde" data-g="${g.gruppe}" data-fra="${g.runde}" data-mangler="${g.mangler.length}" aria-label="Start runde ${g.runde + 1} i gruppe ${g.gruppe}" ${opptatt ? 'disabled' : ''}>Neste ›</button>` : ''}
      </div>`;
  }).join('');
  return `
    <div class="etikett" style="margin-top:6px">Runder</div>
    <div class="stabel-tett">${rader}</div>
    <div class="stabel" style="margin-top:8px">
      ${meny('autoRunde', 'neste', `Automatisk rundestart · ${auto ? 'på' : 'av'}`, auto ? 'Neste runde starter når banen har sendt inn resultat' : 'Du starter neste runde for hver gruppe')}
    </div>`;
}

function kvalHandlinger(d) {
  const h = kvalHindringer(d);
  const { uavklart } = kvalResultat(d);
  let html = '';
  // Loddtrekning gir bare mening når alle kampene er spilt
  if (uavklart.length && !h.ikkeSisteRunde && !h.uferdige.length) html += meny('loddKval', 'lodd', 'Trekk lodd', `${uavklart.length} gruppe${uavklart.length > 1 ? 'r' : ''} står helt likt`, { klasse: 'gul' });
  const kanAvslutte = !h.ikkeSisteRunde && !h.uferdige.length && !h.uavklart.length;
  const grunn = h.ikkeSisteRunde ? `Gruppe ${h.ikkeSiste.join(', ')} er ikke i siste runde ennå`
    : h.uferdige.length ? `${h.uferdige.length} kamp${h.uferdige.length > 1 ? 'er' : ''} er ikke godkjent`
    : h.uavklart.length ? 'Trekk lodd først' : 'Nivåinndeling og sammensetting av lag';
  html += meny('avsluttKval', 'personer', 'Avslutt kvalifisering', grunn, { klasse: 'lilla', av: !kanAvslutte });
  if (d.turnering.innstillinger?.kvalGrupper) {
    const gp = d.turnering.innstillinger?.kvalRangering === 'gruppeplass';
    html += meny('kvalRangering', 'tabell', 'Rangering', gp ? 'Plass i gruppen først' : 'Én samlet tabell');
  }
  html += meny('trekk', 'logUt', 'Spiller må gå', 'Beholder resultatene, tas ut av resten');
  html += meny('leggTil', 'pluss', 'Sen ankomst', 'Legges inn i rundene som gjenstår');
  return html;
}

function gruppeHandlinger(d) {
  let html = '';
  for (const n of [1, 2]) {
    const s = sluttspillKlar(d, n);
    if (s.startet || !s.antallLag) continue;
    if (s.uavklart.length) html += meny('loddGruppe', 'lodd', `Trekk lodd – nivå ${n}`, 'Lag står helt likt i gruppen', { klasse: 'gul', data: `data-n="${n}"` });
    html += meny('startSlutt', 'neste', `Start sluttspill – nivå ${n}`,
      !s.ferdig ? 'Venter på at gruppespillet blir ferdig' : s.uavklart.length ? 'Trekk lodd først' : `${s.antallLag} lag · velg format`,
      { data: `data-n="${n}"`, av: !s.ferdig || s.uavklart.length > 0 });
  }
  return html;
}

function tegn() {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  if (!erAdmin()) {
    rot.innerHTML = `${topp({ tittel: 'Admin', venstre: 'tilbake' })}<div class="scroll-omrade">${tom('Krever PIN')}<button type="button" class="knapp knapp-primaer" data-h="admin">Skriv inn PIN</button></div>`;
    return;
  }
  const d = tilstand();
  const t = d.turnering;
  const hode = topp({ tittel: 'Admin <span class="admin-merke">PIN OK</span>', under: t ? esc(faseNavn(t.fase)) : 'Ingen aktiv turnering', venstre: 'tilbake' });

  let turnering = '';
  if (!t) {
    turnering = meny('gaTil', 'pil', 'Til klubbsiden', 'Velg turnering eller opprett en ny', { data: 'data-til="klubb"' });
  } else {
    if (t.fase === 'kvalifisering') turnering = kvalHandlinger(d);
    if (t.fase === 'nivaa') turnering = meny('gaTil', 'personer', 'Sett sammen lag', 'Nivåer, bytter og grupper', { klasse: 'lilla', data: 'data-til="nivaa"' });
    if (t.fase === 'gruppespill' || t.fase === 'sluttspill') turnering = gruppeHandlinger(d);
    if (t.fase === 'sluttspill' || t.fase === 'gruppespill') {
      if (turneringFerdig(d)) turnering += meny('avsluttTurnering', 'hake', 'Avslutt turneringen', 'Resultatet lagres i arkivet', { klasse: 'gronn' });
    }
    if (t.fase === 'ferdig') turnering = meny('gaTil', 'pil', 'Til klubbsiden', 'Denne turneringen er ferdig · ny turnering opprettes der', { data: 'data-til="klubb"' });
    if (t.fase !== 'ferdig' && !turneringFerdig(d)) turnering += meny('avsluttNa', 'advarsel', 'Avslutt turneringen nå', 'Kamper som mangler blir ikke spilt', { klasse: 'rod' });
    if (t.fase !== 'ferdig') turnering += meny('format', 'klokke', 'Kampformat', `Gruppespill: ${formatTekst(t.innstillinger?.gruppeFormat)} · Sluttspill: ${formatTekst(t.innstillinger?.sluttFormat)}`);
  }

  rot.innerHTML = `${hode}
    <div class="scroll-omrade">
      ${t ? `<div class="etikett">Venter godkjenning · ${venterGodkjenning(d).length}</div>${godkjenningHtml(d)}` : ''}
      ${t?.fase === 'kvalifisering' ? runderHtml(d) : ''}
      ${t ? banerHtml(d) : ''}
      <div class="etikett" style="margin-top:6px">Turnering</div>
      <div class="stabel">${turnering}</div>
      <div class="etikett" style="margin-top:6px">Deling og enhet</div>
      <div class="stabel">
        ${t ? meny('delApp', 'qr', 'Del turneringen', t.kode ? `QR-kode og lenke · kode ${esc(t.kode)}` : 'Flytt turneringen til klubben først (klubbsiden)', { av: !t.kode }) : ''}
        ${t?.kode ? meny('storskjerm', 'tabell', 'Storskjerm', t.storskjerm?.visning && t.storskjerm.visning !== 'auto' ? `Låst: ${VISNINGER[t.storskjerm.visning] ?? t.storskjerm.visning}` : 'Bytter visning av seg selv · lenke og valg av visning') : ''}
        ${meny('loggUt', 'logUt', 'Logg ut av admin', 'PIN kreves neste gang')}
      </div>
    </div>`;
}

/** Kjører en handling med «opptatt»-sperre og feilmelding. */
async function kjor(hva, f) {
  if (opptatt) return;
  opptatt = true; tegn();
  try { await f(); }
  catch (e) { visFeil(e, hva); }
  finally { opptatt = false; tegn(); }
}

const handlinger = {
  ...standardHandlinger(),
  admin: async () => { if (await krevAdmin()) tegn(); },
  nyTurnering: () => naviger('ny-turnering'),
  loggUt: () => { loggUtAdmin(); toast('Logget ut av admin'); naviger('klubb'); },
  godkjenn: e => kjor('Kunne ikke godkjenne', async () => {
    const d = tilstand();
    const k = d.kamper.find(x => x.id === e.dataset.id);
    if (!k) return;
    const r = await godkjennKamp(d, k, { p1: Number(e.dataset.p1), p2: Number(e.dataset.p2) });
    merkInnsending();
    toast(`Godkjent ${e.dataset.p1}–${e.dataset.p2}${r.iKo ? ' · sendes når du er på nett' : ''}`);
  }),
  settBane: e => kjor('Kunne ikke sette kampen på bane', async () => {
    const d = tilstand();
    const k = d.kamper.find(x => x.id === e.dataset.id);
    if (!k) return;
    const ok = await settPaBane(d, k, Number(e.dataset.bane));
    if (ok) toast(`Bane ${e.dataset.bane}: ${kampSted(d, k)}`);
    else toast('Banen ble tatt, eller et av lagene spiller allerede. Oversikten er oppdatert.', 'advarsel');
  }),
  fjernBane: e => kjor('Kunne ikke ta kampen av banen', async () => {
    const d = tilstand();
    const k = d.kamper.find(x => x.id === e.dataset.id);
    if (k) await settPaBane(d, k, null);
  }),
  nesteRunde: async e => {
    const g = Number(e.dataset.g), fra = Number(e.dataset.fra), mangler = Number(e.dataset.mangler);
    if (mangler) {
      const ok = await bekreft({ tittel: `Start runde ${fra + 1} i gruppe ${g}?`, tekst: 'Kampen i denne runden har ikke sendt inn resultat. Den kan registreres i etterkant.', ok: 'Start likevel' });
      if (!ok) return;
    }
    kjor('Kunne ikke starte runden', async () => {
      const startet = await startNesteRunde(tilstand(), g, fra);
      toast(startet ? `Gruppe ${g}: runde ${fra + 1} er startet` : 'Runden var allerede startet', startet ? 'ok' : 'advarsel');
    });
  },
  autoRunde: () => kjor('Kunne ikke endre', async () => {
    const d = tilstand();
    const pa = !d.turnering.innstillinger?.autoRunde;
    await endreFormat(d, 'autoRunde', pa);
    toast(pa ? 'Rundene starter automatisk' : 'Du starter rundene selv');
    if (pa) merkInnsending();
  }),
  minPause: async () => {
    const naa = pauseKrav(tilstand());
    const valg = await velg({
      tittel: 'Pause mellom kamper',
      tekst: 'Gjelder når ledige baner fylles automatisk. Du kan alltid starte en kamp selv med «Start».',
      valg: [0, 3, 5].map(m => ({ tekst: m ? `Minst ${m} min` : 'Ingen krav', under: m === naa ? 'Brukes nå' : m === 3 ? 'Anbefalt' : '', verdi: String(m) })),
    });
    if (valg === null || Number(valg) === naa) return;
    kjor('Kunne ikke endre', async () => {
      await endreFormat(tilstand(), 'minPause', Number(valg));
      toast(Number(valg) ? `Minst ${valg} min pause mellom kampene` : 'Ingen krav til pause');
      merkInnsending();
    });
  },
  baneDeling: () => kjor('Kunne ikke endre', async () => {
    const d = tilstand();
    const pa = d.turnering.innstillinger?.baneDeling !== 'nivaa';
    await endreFormat(d, 'baneDeling', pa ? 'nivaa' : 'felles');
    toast(pa ? 'Hvert nivå har faste baner' : 'Alle nivåer bruker alle baner');
    merkInnsending();
  }),
  autoBaner: () => kjor('Kunne ikke endre', async () => {
    const d = tilstand();
    const pa = !d.turnering.innstillinger?.autoBaner;
    await endreFormat(d, 'autoBaner', pa);
    toast(pa ? 'Ledige baner fylles automatisk' : 'Du starter kampene på banene selv');
    if (pa) merkInnsending();
  }),
  loddKval: () => kjor('Loddtrekning feilet', async () => {
    const d = tilstand();
    await trekkLodd(d, kvalResultat(d).uavklart);
    toast('Lodd er trukket');
  }),
  loddGruppe: e => kjor('Loddtrekning feilet', async () => {
    const d = tilstand();
    await trekkLodd(d, gruppeData(d, Number(e.dataset.n)).uavklart);
    toast('Lodd er trukket');
  }),
  avsluttKval: async () => {
    const ok = await bekreft({ tittel: 'Avslutte kvalifiseringen?', tekst: 'Tabellen låses, og du går videre til nivåinndeling og sammensetting av lag.', ok: 'Avslutt' });
    if (!ok) return;
    kjor('Kunne ikke avslutte', async () => { await avsluttKvalifisering(tilstand()); naviger('nivaa'); });
  },
  trekk: async () => {
    const d = tilstand();
    const sp = kvalSpillere(d).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
    const id = await velg({
      tittel: 'Hvem må gå?',
      tekst: 'Resultatene beholdes og rangeres på snitt per kamp. Rundene som gjenstår settes opp på nytt.',
      valg: sp.map(s => ({ tekst: s.navn, under: s.status === 'trukket' ? 'Trukket – trykk for å sette inn igjen' : '', verdi: s.id })),
    });
    if (!id) return;
    const s = spillerMap(d).get(id);
    if (s.status === 'trukket') {
      kjor('Kunne ikke sette inn igjen', async () => { await gjeninnsettSpiller(d, id); toast(`${s.navn} er med igjen`); });
    } else {
      const ok = await bekreft({ tittel: `Trekke ${esc(s.navn)}?`, tekst: 'Rundene som ikke har startet settes opp på nytt uten denne spilleren.', ok: 'Trekk', fare: true });
      if (ok) kjor('Kunne ikke trekke spilleren', async () => { await trekkSpiller(d, id); toast(`${s.navn} er trukket`); });
    }
  },
  leggTil: () => {
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">Sen ankomst</h2>
        <div class="modal-tekst">Spilleren legges inn i rundene som ikke har startet. Rangeringen bruker snitt per kamp.</div>
        <input class="tekstfelt" id="ny-spiller-navn" placeholder="Fullt navn" autocomplete="off">
        <div class="modal-knapper" style="margin-top:16px">
          <button type="button" class="knapp knapp-omriss" data-h="lukk">Avbryt</button>
          <button type="button" class="knapp knapp-gronn" data-h="ok">Legg til</button>
        </div>`,
      handlinger: {
        ok: () => {
          const navn = ark.el.querySelector('#ny-spiller-navn').value.trim().replace(/\s+/g, ' ');
          if (!navn) return toast('Skriv inn et navn', 'advarsel');
          ark.lukk();
          (async () => {
            const d = tilstand();
            let gruppe = null;
            const grupper = kvalGrupper(d);
            if (grupper.length) {
              gruppe = await velg({
                tittel: `Hvilken gruppe skal ${esc(navn)} i?`,
                valg: grupper.map(g => ({ tekst: `Gruppe ${g.gruppe} · Bane ${g.gruppe}`, under: `${g.spillere.filter(s => s.status !== 'trukket').length} spillere`, verdi: g.gruppe })),
              });
              if (!gruppe) return;
            }
            kjor('Kunne ikke legge til', async () => { await leggTilSpiller(tilstand(), navn, gruppe); toast(`${navn} er lagt til`); });
          })();
        },
      },
    });
    setTimeout(() => ark.el.querySelector('#ny-spiller-navn')?.focus(), 50);
  },
  startSlutt: async e => {
    const n = Number(e.dataset.n);
    const d = tilstand();
    const s = sluttspillKlar(d, n);
    let modus = s.valg[0];
    if (s.valg.length > 1) {
      modus = await velg({
        tittel: `Sluttspill – nivå ${n}`,
        tekst: `${s.antallLag} lag. Velg format:`,
        valg: s.valg.map(m => ({ tekst: modusTekst(m, s.antallLag), under: { kryss: 'Kvartfinaler, semifinaler og finaler', semi: 'Semifinaler direkte, så finaler', fast: s.antallLag === 4 ? 'Bare finaler' : 'Krysskamper, så semifinaler', '1mot1': 'Plasseringskamper på tvers av gruppene', semiEn: `Semifinaler, finaler og kamp om 5. plass${s.antallLag === 7 ? ' · nr. 7 får 7. plass' : ''}`, plassEn: `Bare plasseringskamper: 1–2, 3–4 og 5–6${s.antallLag === 7 ? ' · nr. 7 får 7. plass' : ''}` }[m], verdi: m })),
      });
      if (!modus) return;
    }
    if (!modus) return toast('Sluttspill støttes for 4–10 lag.', 'advarsel');
    kjor('Kunne ikke starte sluttspillet', async () => { await startSluttspill(d, n, modus); naviger('sluttspill', { nivaa: n }); });
  },
  delApp: () => {
    const t = tilstand().turnering;
    if (!t?.kode) return;
    visDeling({
      url: lenkeTilTurnering(t),
      kode: t.kode,
      tittel: t.navn,
      tekst: 'Spillerne skanner QR-koden og kommer rett inn i turneringen. De kan også skrive inn koden på klubbsiden.',
    });
  },
  avsluttNa: async () => {
    const t = tilstand().turnering;
    const ok = await bekreft({
      tittel: 'Avslutte turneringen nå?',
      tekst: `«${esc(t.navn)}» avsluttes under ${esc(faseNavn(t.fase).toLowerCase())} og flyttes til arkivet. Kamper som ikke er spilt, blir ikke spilt.<br><br><strong>Kan ikke angres.</strong>`,
      ok: 'Avslutt nå',
      fare: true,
    });
    if (ok) kjor('Kunne ikke avslutte', async () => { await avsluttTurnering(tilstand(), { tidlig: true }); toast('Turneringen er avsluttet'); naviger('klubb'); });
  },
  avsluttTurnering: async () => {
    const ok = await bekreft({ tittel: 'Avslutte turneringen?', tekst: 'Resultatet lagres i arkivet.', ok: 'Avslutt' });
    if (ok) kjor('Kunne ikke avslutte', async () => { await avsluttTurnering(tilstand()); toast('Turneringen er avsluttet'); naviger('klubb'); });
  },
  storskjerm: async () => {
    const t = tilstand().turnering;
    const naa = t.storskjerm?.visning ?? 'auto';
    const valg = await velg({
      tittel: 'Storskjerm',
      tekst: 'Åpne lenken i nettleseren på PC-en eller TV-boksen som er koblet til TV-en. Skjermen oppdaterer seg selv.',
      valg: [
        { tekst: 'Vis lenke og QR-kode', under: 'Til PC-en eller TV-boksen', verdi: '__lenke' },
        { tekst: 'Bytt visning av seg selv', under: naa === 'auto' ? 'Brukes nå' : 'Visningene som passer fasen, hvert 18. sekund', verdi: 'auto' },
        ...Object.entries(VISNINGER).map(([v, navn]) => ({ tekst: `Lås: ${navn}`, under: naa === v ? 'Brukes nå' : '', verdi: v })),
      ],
    });
    if (!valg) return;
    if (valg === '__lenke') {
      return visDeling({ url: lenkeTilStorskjerm(t), tittel: 'Storskjerm', kode: t.kode, tekst: 'Åpne denne lenken på maskinen som er koblet til TV-en, og sett nettleseren i fullskjerm (F11).' });
    }
    if (valg === naa) return;
    kjor('Kunne ikke endre storskjermen', async () => {
      await settStorskjermVisning(tilstand(), valg);
      toast(valg === 'auto' ? 'Storskjermen bytter visning av seg selv' : `Storskjermen viser: ${VISNINGER[valg]}`);
    });
  },
  kvalRangering: async () => {
    const naa = tilstand().turnering.innstillinger?.kvalRangering === 'gruppeplass' ? 'gruppeplass' : 'samlet';
    const valg = await velg({
      tittel: 'Rangering etter kvalifiseringen',
      tekst: 'Bestemmer rekkefølgen i tabellen, og dermed hvem som går til nivå 1.',
      valg: [
        { tekst: 'Plass i gruppen først', under: `Alle gruppevinnere, så alle toere …${naa === 'gruppeplass' ? ' · brukes nå' : ''}`, verdi: 'gruppeplass' },
        { tekst: 'Én samlet tabell', under: `Alle sammenlignes direkte${naa === 'samlet' ? ' · brukes nå' : ''}`, verdi: 'samlet' },
      ],
    });
    if (!valg || valg === naa) return;
    kjor('Kunne ikke endre rangering', async () => {
      await endreFormat(tilstand(), 'kvalRangering', valg);
      toast(valg === 'gruppeplass' ? 'Rangeres etter plass i gruppen' : 'Rangeres i én samlet tabell');
    });
  },
  format: () => {
    const d = tilstand();
    const i = d.turnering.innstillinger;
    const knapper = (felt, aktiv) => [TIL_11, TIL_15].map(f => `
      <button type="button" class="vk ${aktiv?.til === f.til ? 'aktiv' : ''}" data-h="settFormat" data-felt="${felt}" data-til="${f.til}">Til ${f.til} · maks ${f.maks}</button>`).join('');
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">Kampformat</h2>
        <div class="modal-tekst">Gjelder kamper som ikke er spilt ennå, på begge nivåer.</div>
        <div class="config-etikett">Gruppespill</div><div class="velger-rad">${knapper('gruppeFormat', i.gruppeFormat)}</div>
        <div class="config-etikett" style="margin-top:14px">Sluttspill</div><div class="velger-rad">${knapper('sluttFormat', i.sluttFormat)}</div>
        <button type="button" class="knapp knapp-omriss" data-h="lukk" style="margin-top:18px">Lukk</button>`,
      handlinger: {
        settFormat: async b => {
          const f = Number(b.dataset.til) === 15 ? TIL_15 : TIL_11;
          try {
            await endreFormat(tilstand(), b.dataset.felt, { ...f });
            toast(`${b.dataset.felt === 'gruppeFormat' ? 'Gruppespill' : 'Sluttspill'}: ${formatTekst(f)}`);
            ark.lukk();
          } catch (e) { visFeil(e, 'Kunne ikke endre format'); }
        },
      },
    });
  },
};

registrerSkjerm('admin', { tegn, meny: 'kamper' });
