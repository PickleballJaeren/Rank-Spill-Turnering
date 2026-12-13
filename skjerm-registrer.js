// ════════════════════════════════════════════════════════
// skjerm-registrer.js — registrere resultat for én kamp
// Spillere sender inn (venter godkjenning). Admin godkjenner direkte.
// Når én spiller fra hvert lag har sendt inn det samme, godkjennes det automatisk.
// Skjermen tegnes på nytt når data endres, så man ser det med en gang
// hvis kampen blir godkjent mens man står her.
// ════════════════════════════════════════════════════════

import { tilstand, megId } from './tilstand.js';
import { esc, kobleHandlinger, ikon } from './felles-hjelpere.js';
import { registrerSkjerm, tilbake } from './felles-navigasjon.js';
import { toast, visFeil } from './felles-meldinger.js';
import { erAdmin, krevAdmin } from './felles-admin.js';
import { topp, standardHandlinger, tom, boks } from './felles-visning.js';
import { poengvelgerHtml, velgTall } from './felles-poengvelger.js';
import { validerResultat, formatHjelp } from './regel-kampformat.js';
import { sendInnResultat, godkjennKamp } from './drift-turnering.js';
import { kampSpillere, kampSted, kampFormat, parTekst, spillerMap, kampStatus, kanRettes, gruppensRunde, kampGruppe, tilBekreftelse } from './utregning.js';
import { merkInnsending } from './drift-selvgaende.js';

const el = () => document.getElementById('skjerm-registrer');
let koblet = false;
let kampId = null;
let valgt = { p1: null, p2: null, aktiv: 1 };
let overskriv = false;
let lagrer = false;

function finnKamp() {
  return tilstand().kamper.find(k => k.id === kampId) ?? null;
}

/** Ulike innsendte resultater (siste først). */
function ulikeForslag(k) {
  const sett = new Map();
  for (const f of [...(k.forslag ?? [])].reverse()) {
    const n = `${f.p1}-${f.p2}`;
    if (!sett.has(n)) sett.set(n, { ...f, antall: 0 });
    sett.get(n).antall++;
  }
  return [...sett.values()];
}

function tegn(params = {}) {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  if (params.kampId && params.kampId !== kampId) {
    kampId = params.kampId;
    overskriv = false;
    const k = finnKamp();
    const fra = k?.resultat ?? k?.forslag?.[k.forslag.length - 1] ?? null;
    valgt = { p1: fra?.p1 ?? null, p2: fra?.p2 ?? null, aktiv: 1 };
  }
  const d = tilstand();
  const k = finnKamp();
  if (!k) {
    rot.innerHTML = `${topp({ tittel: 'Kamp', venstre: 'tilbake' })}<div class="scroll-omrade">${tom('Fant ikke kampen')}</div>`;
    return;
  }
  const t = d.turnering;
  const sm = spillerMap(d);
  const [l1, l2] = kampSpillere(d, k);
  const navn = [parTekst(d, l1, sm), parTekst(d, l2, sm)];
  const format = kampFormat(d, k);
  const admin = erAdmin();
  const tittel = k.fase === 'kval' ? `Bane ${k.bane}` : kampSted(d, k).split(' · ').pop();
  const under = k.fase === 'kval' ? `Gruppe ${kampGruppe(k)} · Runde ${k.runde}` : kampSted(d, k).split(' · ')[0];
  const hode = topp({ tittel: esc(tittel), under: esc(under), venstre: 'tilbake' });

  if (!l1.length || !l2.length) {
    rot.innerHTML = `${hode}<div class="scroll-omrade">${tom('Lagene er ikke klare ennå', 'Kampen kan registreres når de tidligere kampene er ferdige.')}</div>`;
    return;
  }
  if (k.fase === 'kval' && k.runde > gruppensRunde(t, kampGruppe(k)) && !admin) {
    const tekst = t.innstillinger?.autoRunde
      ? 'Runden starter av seg selv når forrige runde på banen har sendt inn resultat.'
      : 'Resultatet kan registreres når admin starter runden.';
    rot.innerHTML = `${hode}<div class="scroll-omrade">${tom(`Runde ${k.runde} har ikke startet`, tekst)}</div>`;
    return;
  }

  const godkjent = kampStatus(k) === 'godkjent';
  const rett = kanRettes(d, k);
  if (godkjent && (!overskriv || !rett.ok)) {
    overskriv = false;
    const r = k.resultat;
    rot.innerHTML = `${hode}
      <div class="scroll-omrade">
        ${boks('Resultatet er godkjent.', 'ok')}
        <div class="kamp-kort"><div class="kamp-kropp">
          <div class="lag-linje"><span class="${r.p1 > r.p2 ? 'vinner' : ''}">${esc(navn[0])}</span><span class="score gronn">${r.p1}</span></div>
          <div class="lag-linje"><span class="${r.p2 > r.p1 ? 'vinner' : ''}">${esc(navn[1])}</span><span class="score gronn">${r.p2}</span></div>
        </div></div>
        ${rett.ok
          ? `<button type="button" class="knapp knapp-omriss" data-h="overskriv">${ikon('blyant', 18)} Rett resultatet (admin)</button>`
          : `<div class="hjelp">${esc(rett.grunn)}</div>`}
        <button type="button" class="knapp knapp-omriss" data-h="tilbake" style="margin-top:10px">← Tilbake</button>
      </div>`;
    return;
  }
  const meg = megId();
  const erMed = !!meg && [...l1, ...l2].includes(meg);
  const paBane = k.fase !== 'kval' && k.igang && k.bane && kampStatus(k) === 'planlagt';

  const forslag = ulikeForslag(k);
  const forslagHtml = admin && forslag.length ? `
    <div class="etikett">Innsendt</div>
    <div class="stabel">
      ${forslag.map(f => `
        <div class="forslag-rad">
          <span class="score-mono">${f.p1} – ${f.p2}</span>
          <span class="dempet">${esc(f.av)}${f.antall > 1 ? ` (+${f.antall - 1})` : ''}</span>
          <button type="button" class="knapp-liten-gronn" data-h="godkjennForslag" data-p1="${f.p1}" data-p2="${f.p2}">Godkjenn</button>
        </div>`).join('')}
    </div>
    ${forslag.length > 1 ? boks('Spillerne har sendt inn ulike resultater. Velg det riktige, eller skriv inn selv under.', 'advarsel') : ''}` : '';

  // Motstanderen har sendt inn: bekreft med ett trykk
  const tilBekr = !admin ? tilBekreftelse(d, k, meg) : null;
  const bekreftHtml = tilBekr && validerResultat(format, tilBekr.p1, tilBekr.p2).ok ? `
    <div class="bekreft-kort">
      <div class="bekreft-tittel">${tilBekr.avId ? `${esc(tilBekr.av)} har sendt inn` : 'Resultat sendt inn'}</div>
      <div class="lag-linje"><span class="${tilBekr.p1 > tilBekr.p2 ? 'vinner' : ''}">${esc(navn[0])}</span><span class="score gul">${tilBekr.p1}</span></div>
      <div class="lag-linje"><span class="${tilBekr.p2 > tilBekr.p1 ? 'vinner' : ''}">${esc(navn[1])}</span><span class="score gul">${tilBekr.p2}</span></div>
      <button type="button" class="knapp knapp-gronn" data-h="bekreftForslag" data-p1="${tilBekr.p1}" data-p2="${tilBekr.p2}" ${lagrer ? 'disabled' : ''} style="margin-top:10px">Stemmer – bekreft ${tilBekr.p1} – ${tilBekr.p2}</button>
      <div class="hjelp sentrert" style="margin-top:8px">Stemmer det ikke? Skriv inn riktig resultat under, så avgjør admin.</div>
    </div>` : '';

  const sjekk = validerResultat(format, valgt.p1, valgt.p2);
  const klar = valgt.p1 !== null && valgt.p2 !== null;
  const knappTekst = admin ? `Godkjenn ${klar ? `${valgt.p1} – ${valgt.p2}` : ''}` : `Send inn ${klar ? `${valgt.p1} – ${valgt.p2}` : ''}`;

  const infoSpiller = erMed
    ? 'Når én spiller fra hvert lag har sendt inn samme resultat, godkjennes det automatisk. Ellers godkjenner admin.'
    : 'Resultatet sendes til admin og teller i tabellen når det er godkjent. Velg deg selv på hjem-skjermen, så kan resultatet godkjennes automatisk når begge lag er enige.';

  rot.innerHTML = `${hode}
    <div class="scroll-omrade">
      ${paBane ? boks(`Spilles nå på bane ${k.bane}.`, 'info') : ''}
      ${overskriv && rett.merknad ? boks(esc(rett.merknad), 'advarsel') : ''}
      <div class="poeng-tips">${esc(formatHjelp(format))}</div>
      ${forslagHtml}
      ${bekreftHtml}
      ${poengvelgerHtml({ format, valgt, navn })}
      ${klar && !sjekk.ok ? `<div class="feil-boks vis">${esc(sjekk.feil)}</div>` : ''}
      ${!admin ? boks(infoSpiller, 'advarsel') : ''}
      <button type="button" class="knapp knapp-gronn" data-h="send" ${!klar || !sjekk.ok || lagrer ? 'disabled' : ''}>${lagrer ? 'Lagrer…' : knappTekst}</button>
      <button type="button" class="knapp knapp-omriss" data-h="tilbake" style="margin-top:10px">← Tilbake</button>
    </div>`;
}

async function lagre(p1, p2) {
  const d = tilstand();
  const k = finnKamp();
  if (!k || lagrer) return;
  const sjekk = validerResultat(kampFormat(d, k), p1, p2);
  if (!sjekk.ok) return toast(sjekk.feil, 'advarsel');
  const admin = erAdmin();
  if (admin) {
    const rett = kanRettes(d, k, { p1, p2 });
    if (!rett.ok) return toast(rett.grunn, 'advarsel');
  } else if (kampStatus(k) === 'godkjent') {
    return toast('Kampen er allerede godkjent.', 'advarsel');
  }
  lagrer = true; tegn();
  try {
    let melding, r;
    if (admin) {
      r = await godkjennKamp(d, k, { p1, p2 });
      melding = `Godkjent ${p1} – ${p2}`;
    } else {
      r = await sendInnResultat(d, k, { p1, p2, meg: megId() });
      melding = r.godkjent ? `Begge lag har sendt inn ${p1} – ${p2}. Godkjent!` : 'Sendt til godkjenning';
    }
    toast(r.iKo ? `${melding} · sendes når du er på nett` : melding);
    merkInnsending();
    lagrer = false;
    kampId = null;
    tilbake();
  } catch (e) {
    lagrer = false;
    tegn();
    visFeil(e, 'Kunne ikke lagre');
  }
}

const handlinger = {
  ...standardHandlinger(),
  pvBoks: e => { valgt = { ...valgt, aktiv: Number(e.dataset.nr) }; tegn(); },
  pvTall: e => {
    const k = finnKamp();
    valgt = velgTall(kampFormat(tilstand(), k), valgt, Number(e.dataset.v));
    tegn();
  },
  send: () => lagre(valgt.p1, valgt.p2),
  godkjennForslag: e => lagre(Number(e.dataset.p1), Number(e.dataset.p2)),
  bekreftForslag: e => lagre(Number(e.dataset.p1), Number(e.dataset.p2)),
  overskriv: async () => {
    if (!(await krevAdmin('Rett resultat'))) return;
    overskriv = true;
    tegn();
  },
  tilbake: () => { kampId = null; tilbake(); },
};

registrerSkjerm('registrer', { tegn, meny: 'kamper' });
