// ════════════════════════════════════════════════════════
// skjerm-storskjerm.js — storskjerm i hallen (TV, liggende)
//
// Åpnes med …/?skjerm=JAER-K7P. Ingen trykk og ingen innlogging.
// Fast topp og bunn; midtfeltet bytter visning hvert 18. sekund
// (eller står fast hvis admin har låst den). Alt tegnes i 1920×1080
// og skaleres til skjermen, så det ser likt ut på alle TV-er.
// Tallene kommer fra utregning-storskjerm.js / utregning.js, så
// rangering og logikk er nøyaktig den samme som i appen.
// ════════════════════════════════════════════════════════

import { tilstand } from './tilstand.js';
import { esc, medFortegn } from './felles-hjelpere.js';
import { registrerSkjerm } from './felles-navigasjon.js';
import { tegnQr } from './felles-deling.js';
import { lenkeTilTurnering } from './felles-valg.js';
import { brukSnitt, rangererEtterGruppeplass, kvalResultat, forskjellForst, baneNivaa, baneDelingTekst, nesteUthvilt } from './utregning.js';
import { erSumFormat } from './regel-kampformat.js';
import { rekkefolgeTekst } from './regel-rangering.js';
import {
  visningerNa, faseTekst, kvalBaner, kvalTabellDelt, lagBaner, koen, fremdrift, gruppeTabeller,
  sluttKolonner, pall, sisteResultater,
} from './utregning-storskjerm.js';

const BYTT_ETTER = 18000;   // ms per visning
const el = () => document.getElementById('skjerm-storskjerm');

let bygdFor = null;          // turnering-id skjelettet er bygd for
let indeks = 0;              // hvilken visning i rundgangen
let sistBytte = 0;
let visningNa = null;
let tickerNokkel = '';
let qrFor = '';
let feilTekst = null;
const forrigePlass = new Map();   // spiller-id → plass (for piler i tabellen)
const flyttet = new Map();        // spiller-id → { opp, til }
let sistRader = null;

// ── Felles ──

const nivaaFarge = n => (n === 2 ? '#fb923c' : '#4ade80');
const klokke = () => new Date().toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });

function skaler() {
  const flate = el()?.querySelector('.ss-flate');
  if (!flate) return;
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  const x = (window.innerWidth - 1920 * s) / 2;
  const y = (window.innerHeight - 1080 * s) / 2;
  flate.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

function melding(tittel, tekst = '') {
  return `<div class="ss-melding"><div class="ss-melding-tittel">${esc(tittel)}</div>${tekst ? `<div class="ss-melding-tekst">${esc(tekst)}</div>` : ''}</div>`;
}

// ── Visningene ──

const STATUS_KVAL = { spiller: 'Spiller', sendt: 'Sendt inn', ferdig: 'Ferdig' };

function visKvalNa(d) {
  const baner = kvalBaner(d);
  if (!baner.length) return { tittel: 'Spilles nå', html: melding('Ingen kamper ennå') };
  const kol = baner.length <= 3 ? baner.length : baner.length <= 6 ? 3 : 4;
  const rader = Math.ceil(baner.length / kol);
  const kort = baner.map(b => `
    <div class="ss-bane s-${b.status}">
      <div class="ss-bane-hode">
        <div class="ss-bane-nr">${b.bane}</div>
        <div class="ss-bane-sted"><div class="ss-liten">Bane ${b.bane}</div><div>Gruppe ${b.gruppe} · runde ${b.runde}/${b.antall}</div></div>
        <span class="ss-pill">${STATUS_KVAL[b.status]}</span>
      </div>
      ${b.status === 'ferdig'
        ? '<div class="ss-lag"><div>Alle kampene er spilt</div><div class="ss-dempet">Venter på de andre gruppene</div></div>'
        : `<div class="ss-lag"><div>${esc(b.lag1)}</div><div class="ss-mot">mot</div><div>${esc(b.lag2)}</div></div>`}
      <div class="ss-pause">${b.pause.length ? `Pause: ${esc(b.pause.join(', '))}` : '&nbsp;'}</div>
    </div>`).join('');
  return {
    tittel: 'Spilles nå',
    under: d.turnering.innstillinger?.autoRunde
      ? 'Hver gruppe spiller på sin bane og går videre i sitt eget tempo'
      : 'Hver gruppe spiller på sin egen bane',
    html: `<div class="ss-rutenett ${rader > 2 ? 'ss-mange' : ''}" style="grid-template-columns: repeat(${kol}, minmax(0, 1fr)); grid-template-rows: repeat(${rader}, minmax(0, 1fr))">${kort}</div>`,
  };
}

/** Husker plassene og merker spillere som har klatret (vises i ett minutt). */
function oppdaterFlyttinger(d) {
  if (d.turnering?.fase !== 'kvalifisering') return;
  const { rader } = kvalResultat(d);
  if (rader === sistRader) return;
  sistRader = rader;
  const naa = Date.now();
  rader.filter(r => r.status !== 'trukket').forEach((r, i) => {
    const plass = i + 1;
    const for_ = forrigePlass.get(r.id);
    if (for_ && plass < for_ && r.kamper > 0) flyttet.set(r.id, { opp: for_ - plass, til: naa + 60000 });
    forrigePlass.set(r.id, plass);
  });
}

function visKvalTabell(d) {
  const t = d.turnering;
  const { nivaa1, nivaa2, grense, minKamper } = kvalTabellDelt(d);
  const snitt = brukSnitt(d);
  const sum = erSumFormat(t.innstillinger?.kvalFormat);
  const gp = rangererEtterGruppeplass(d);
  const flest = Math.max(nivaa1.length, nivaa2.length, 1);
  const hoyde = Math.max(28, Math.min(46, Math.floor(600 / flest)));
  const skrift = Math.max(20, Math.min(28, Math.round(hoyde * 0.66)));
  const naa = Date.now();
  const kolonner = `52px ${gp ? '88px ' : ''}minmax(0, 1fr) 50px 50px 78px${sum ? '' : ' 86px'}`;
  const rad = r => {
    const f = flyttet.get(r.id);
    const opp = f && f.til > naa ? f.opp : 0;
    const p = snitt ? (r.kamper ? r.snittPoeng.toFixed(1) : '–') : r.poeng;
    const dd = snitt ? (r.kamper ? medFortegn(r.snittDiff, 1) : '–') : medFortegn(r.diff);
    return `
      <div class="ss-trad ${opp ? 'ss-opp' : ''}" style="grid-template-columns: ${kolonner}; height: ${hoyde}px; font-size: ${skrift}px">
        <span class="ss-plass" style="color: ${r.plass === 1 ? '#eab308' : r.plass <= 3 ? '#60a5fa' : '#94a3b8'}">${r.plass}</span>
        ${gp ? `<span class="ss-mono ss-dempet">${r.gruppe ? `G${r.gruppe}·${r.gruppePlass}` : ''}</span>` : ''}
        <span class="ss-navn">${esc(r.navn)}${opp ? ` <span class="ss-pil">▲ ${opp}</span>` : ''}${r.fa ? ' <span class="ss-fa">få kamper</span>' : ''}</span>
        <span class="ss-mono ss-tall">${r.kamper}</span>
        <span class="ss-mono ss-tall ss-gronn">${r.seire}</span>
        <span class="ss-mono ss-tall">${p}</span>
        ${sum ? '' : `<span class="ss-mono ss-tall ss-dempet">${dd}</span>`}
      </div>`;
  };
  const kol = (farge, tittel, rader) => `
    <div class="ss-kort ss-tabell">
      <div class="ss-tabell-tittel" style="color: ${farge}">${tittel}<span style="background: ${farge}"></span></div>
      <div class="ss-trad ss-thode" style="grid-template-columns: ${kolonner}">
        <span>#</span>${gp ? '<span>Gr.</span>' : ''}<span>Spiller</span><span class="ss-tall">K</span><span class="ss-tall">S</span><span class="ss-tall">${snitt ? 'Snitt' : 'P'}</span>${sum ? '' : '<span class="ss-tall">+/−</span>'}
      </div>
      ${rader.map(rad).join('') || '<div class="ss-dempet" style="padding: 12px 8px">Ingen</div>'}
    </div>`;
  const forklaring = [
    (gp ? 'Plass i gruppen først · ' : '') + rekkefolgeTekst({ sum, forskjellForst: forskjellForst(d) }).replace(/^s/, 'S'),
    gp ? 'G3·1 = vinner av gruppe 3' : '',
    snitt ? `per kamp${minKamper > 1 ? ` · under ${minKamper} kamper står sist` : ''}` : '',
  ].filter(Boolean).join(' · ');
  return {
    tittel: t.fase === 'kvalifisering' ? 'Tabell' : 'Sluttabell',
    under: t.fase === 'nivaa' ? 'Lagene settes sammen nå' : forklaring,
    html: `<div class="ss-to">
      ${kol('#4ade80', `Nivå 1 · plass 1–${grense}`, nivaa1)}
      ${kol('#fb923c', `Nivå 2 · plass ${grense + 1}–${grense + nivaa2.length}`, nivaa2)}
    </div>`,
  };
}

function visBaner(d) {
  const t = d.turnering;
  const baner = lagBaner(d);
  const ko = koen(d, 4);
  const fr = fremdrift(d);
  const kol = baner.length <= 6 ? 3 : 4;
  const rader = Math.max(1, Math.ceil(baner.length / kol));
  const eier = baneNivaa(d);
  const vekk = nesteUthvilt(d);
  const kl = vekk ? new Date(vekk).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : '';
  const kort = baner.map(b => b.kamp ? `
    <div class="ss-bane s-spiller ss-bane-lag">
      <div class="ss-bane-hode">
        <div class="ss-bane-nr">${b.bane}</div>
        <div class="ss-bane-sted"><div class="ss-liten">Bane ${b.bane}</div><div style="color: ${nivaaFarge(b.kamp.nivaa)}">${esc(b.kamp.sted)}</div></div>
      </div>
      <div class="ss-lag"><div>${esc(b.kamp.lag1)}</div><div class="ss-mot">mot</div><div>${esc(b.kamp.lag2)}</div></div>
    </div>` : `
    <div class="ss-bane s-ledig ss-bane-lag">
      <div class="ss-bane-hode">
        <div class="ss-bane-nr">${b.bane}</div>
        <div class="ss-bane-sted"><div class="ss-liten">Bane ${b.bane}</div><div${eier ? ` style="color: ${nivaaFarge(eier.get(b.bane))}"` : ''}>${eier ? `Ledig · nivå ${eier.get(b.bane)}` : 'Ledig'}</div></div>
      </div>
      <div class="ss-lag ss-dempet"><div>${!ko.length ? 'Ingen kamp klar' : vekk ? `Pause for lagene · neste kamp ca. ${kl}` : 'Neste kamp kommer straks'}</div></div>
    </div>`).join('');
  const koHtml = ko.length ? ko.map((k, i) => `
    <div class="ss-ko-rad">
      <span class="ss-ko-nr">${i + 1}</span>
      <div style="min-width: 0">
        <div class="ss-ko-sted" style="color: ${nivaaFarge(k.nivaa)}">${esc(k.sted)}</div>
        <div class="ss-ko-lag">${esc(k.lag1)}</div>
        <div class="ss-ko-lag"><span class="ss-dempet">mot</span> ${esc(k.lag2)}</div>
      </div>
    </div>`).join('') : '<div class="ss-dempet" style="font-size: 24px">Ingen kamper i kø</div>';
  const frHtml = fr.map(f => `
    <div class="ss-fremdrift">
      <span style="color: ${nivaaFarge(f.nivaa)}">Nivå ${f.nivaa}</span>
      <span class="ss-stolpe"><span style="width: ${f.totalt ? Math.round(f.spilt / f.totalt * 100) : 0}%; background: ${nivaaFarge(f.nivaa)}"></span></span>
      <span class="ss-mono">${f.spilt}/${f.totalt}</span>
    </div>`).join('');
  return {
    tittel: 'Spilles nå',
    under: baneDelingTekst(d) || (t.innstillinger?.autoBaner ? 'Ledige baner får neste kamp i køen av seg selv' : 'Neste kamp settes på banen av admin'),
    html: `<div class="ss-baner-side">
      <div class="ss-rutenett" style="grid-template-columns: repeat(${kol}, minmax(0, 1fr)); grid-template-rows: repeat(${rader}, minmax(0, 1fr))">${kort || melding('Ingen baner')}</div>
      <aside class="ss-side">
        <div class="ss-kort ss-ko"><h2 class="ss-h2" style="color: #eab308">Neste på bane</h2><div class="ss-dempet ss-ko-under">${eier ? 'Settes på første ledige bane i sitt nivå' : 'Settes på første ledige bane'} · de som har ventet lengst først</div>${koHtml}</div>
        ${fr.length ? `<div class="ss-kort ss-fr"><div class="ss-etikett">Kamper spilt</div>${frHtml}</div>` : ''}
      </aside>
    </div>`,
  };
}

function visGruppeTabeller(d) {
  const tabeller = gruppeTabeller(d);
  if (!tabeller.length) return { tittel: 'Gruppetabeller', html: melding('Gruppespillet har ikke startet') };
  const kort = tabeller.map(g => `
    <div class="ss-kort ss-gruppe" style="border-color: ${g.nivaa === 2 ? 'rgba(234,88,12,.4)' : 'rgba(34,197,94,.35)'}">
      <div class="ss-gruppe-hode"><h2 class="ss-h2" style="color: ${nivaaFarge(g.nivaa)}">Nivå ${g.nivaa} · Gruppe ${g.gruppe}</h2><span class="ss-dempet">${g.spilt} av ${g.totalt} kamper</span></div>
      <div class="ss-grad ss-thode"><span>#</span><span>Lag</span><span></span><span class="ss-tall">K</span><span class="ss-tall">S</span><span class="ss-tall">+/−</span></div>
      ${g.rader.map(r => `
        <div class="ss-grad">
          <span class="ss-plass" style="color: ${r.plass === 1 ? '#eab308' : '#94a3b8'}">${r.plass}</span>
          <span class="ss-mono ss-dempet">${esc(r.kode)}</span>
          <span class="ss-navn">${esc(r.lag)}</span>
          <span class="ss-mono ss-tall">${r.kamper}</span>
          <span class="ss-mono ss-tall ss-gronn">${r.seire}</span>
          <span class="ss-mono ss-tall ss-dempet">${medFortegn(r.diff)}</span>
        </div>`).join('')}
    </div>`).join('');
  return {
    tittel: 'Gruppetabeller',
    under: 'Seire, så innbyrdes oppgjør, så poengforskjell',
    html: `<div class="ss-rutenett" style="grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(${Math.ceil(tabeller.length / 2)}, minmax(0, 1fr))">${kort}</div>`,
  };
}

function sluttKort(k) {
  return `
    <div class="ss-skamp st-${k.status} ${k.finale ? 'st-finale' : ''}">
      <div class="ss-skamp-hode"><span>${esc(k.navn)}</span><span class="ss-skamp-info">${esc(k.info)}</span></div>
      ${k.lag.map(l => `
        <div class="ss-slag ${l.ukjent ? 'ukjent' : l.vinner ? 'vinner' : ''}">
          <span class="ss-mono ss-dempet ss-kode">${esc(l.kode)}</span>
          <span class="ss-navn">${esc(l.navn)}</span>
          <span class="ss-mono">${l.poeng === '' || l.poeng === undefined ? '' : l.poeng}</span>
        </div>`).join('')}
    </div>`;
}

function visSluttspill(d) {
  const nivaaer = [1, 2].map(n => sluttKolonner(d, n)).filter(Boolean);
  if (!nivaaer.length) return { tittel: 'Sluttspill', html: melding('Sluttspillet har ikke startet') };
  const rad = s => {
    const maler = s.kolonner.map(k => (k.kort.length > 2 ? '2fr' : '1fr')).join(' ');
    return `
      <div class="ss-srad">
        <h2 class="ss-h2" style="color: ${nivaaFarge(s.nivaa)}">Nivå ${s.nivaa}</h2>
        <div class="ss-skolonner" style="grid-template-columns: ${maler}">
          ${s.kolonner.map(k => `
            <div class="ss-skolonne">
              <div class="ss-etikett ss-bla">${esc(k.tittel)}</div>
              <div class="${k.kort.length > 2 ? 'ss-sfire' : 'ss-sstabel'}">${k.kort.map(sluttKort).join('')}</div>
            </div>`).join('')}
        </div>
      </div>`;
  };
  const delt = nivaaer.find(s => s.deltPlass)?.deltPlass;
  return { tittel: 'Sluttspill', under: delt || 'Vinneren går videre', html: `<div class="ss-sluttspill">${nivaaer.map(rad).join('')}</div>` };
}

function visPall(d) {
  const nivaaer = [1, 2].map(n => ({ n, plasser: pall(d, n) })).filter(x => x.plasser.length);
  if (!nivaaer.length) return { tittel: 'Premieutdeling', html: melding('Sluttspillet er ikke ferdig') };
  const blokk = (plassering, h) => {
    const p = plassering;
    const klasse = p ? `ss-p${p.plass}` : '';
    return `
      <div class="ss-pall-kol">
        <div class="ss-pall-navn ${p?.plass === 1 ? 'stor' : ''}">${p ? p.spillere.map(esc).join('<br>') : '&nbsp;'}</div>
        <div class="ss-pall-blokk ${klasse}" style="height: ${h}px">${p ? p.plass : ''}</div>
      </div>`;
  };
  const kort = nivaaer.map(({ n, plasser }) => {
    const finn = pl => plasser.find(p => p.plass === pl);
    return `
      <div class="ss-kort ss-pall" style="border-color: ${n === 2 ? 'rgba(234,88,12,.4)' : 'rgba(34,197,94,.35)'}">
        <h2 class="ss-pall-tittel" style="color: ${nivaaFarge(n)}">Nivå ${n}</h2>
        <div class="ss-pall-rad">${blokk(finn(2), 230)}${blokk(finn(1), 320)}${blokk(finn(3), 170)}</div>
      </div>`;
  }).join('');
  return {
    tittel: 'Gratulerer!',
    under: `Sluttresultat · ${d.turnering.navn}`,
    html: `<div class="ss-rutenett" style="grid-template-columns: repeat(${nivaaer.length}, minmax(0, 1fr)); gap: 40px">${kort}</div>`,
  };
}

const VIS = {
  'kval-na': visKvalNa,
  'kval-tabell': visKvalTabell,
  'baner': visBaner,
  'gruppe-tabell': visGruppeTabeller,
  'sluttspill': visSluttspill,
  'pall': visPall,
};

// ── Skjelett, topp og bunn ──

function byggSkjelett(t) {
  el().innerHTML = `
    <div class="ss-flate">
      <header class="ss-topp">
        <div class="ss-logo">RP</div>
        <div class="ss-navn-blokk"><div class="ss-turnering"></div><div class="ss-klubb"></div></div>
        <div class="ss-fase"></div>
        <div class="ss-tid"><span class="ss-live"></span><span class="ss-klokke">${klokke()}</span></div>
      </header>
      <main class="ss-midt">
        <div class="ss-tittelrad"><h1 class="ss-tittel"></h1><span class="ss-under"></span><span class="ss-prikker" aria-hidden="true"></span></div>
        <div class="ss-innhold"></div>
      </main>
      <footer class="ss-bunn">
        <span class="ss-etikett ss-bla">Siste resultater</span>
        <div class="ss-band"></div>
        <div class="ss-folg">
          <div style="text-align: right"><div class="ss-folg-tekst">Følg på mobilen</div><div class="ss-folg-kode">${esc(t?.kode ?? '')}</div></div>
          <div class="ss-qr" role="img" aria-label="QR-kode til turneringen"></div>
        </div>
      </footer>
    </div>`;
  qrFor = '';
  tickerNokkel = '';
  skaler();
}

function oppdaterRamme(d) {
  const rot = el();
  const t = d.turnering;
  rot.querySelector('.ss-turnering').textContent = t.navn;
  rot.querySelector('.ss-klubb').textContent = d.klubb?.navn ?? '';
  rot.querySelector('.ss-fase').textContent = faseTekst(d);
  rot.querySelector('.ss-folg-kode').textContent = t.kode ?? '';

  // QR-koden lages bare når lenken endres
  const url = t.kode ? lenkeTilTurnering(t) : '';
  if (url && url !== qrFor) {
    qrFor = url;
    tegnQr(rot.querySelector('.ss-qr'), url, 72).catch(() => {});
  }

  // Båndet tegnes bare på nytt når resultatene endres (ellers starter rullingen om igjen)
  const res = sisteResultater(d, 8);
  const nokkel = JSON.stringify(res);
  if (nokkel !== tickerNokkel) {
    tickerNokkel = nokkel;
    const band = rot.querySelector('.ss-band');
    if (!res.length) { band.innerHTML = '<span class="ss-dempet">Resultatene vises her etter hvert</span>'; return; }
    const tekst = res.map(r => `<span class="ss-res"><span class="ss-gronn ss-sterk">${esc(r.sted)}</span>&nbsp; ${esc(r.lag1)} <span class="ss-mono">${r.p1}–${r.p2}</span> ${esc(r.lag2)}</span>`).join('<span class="ss-skille">|</span>');
    band.innerHTML = `<div class="ss-rull" style="animation-duration: ${Math.max(20, res.length * 9)}s">${tekst}<span class="ss-skille">|</span>${tekst}<span class="ss-skille">|</span></div>`;
  }
}

/** Tegner midtfeltet. ny = visningen er nettopp byttet (tones inn). */
function tegnInnhold(d, ny) {
  const liste = visningerNa(d);
  if (!liste.length) return;
  if (indeks >= liste.length) indeks = 0;
  const visning = liste[indeks];
  if (visning !== visningNa) { visningNa = visning; ny = true; }
  const v = VIS[visning](d);
  const rot = el();
  rot.querySelector('.ss-tittel').textContent = v.tittel;
  rot.querySelector('.ss-under').textContent = v.under ?? '';
  rot.querySelector('.ss-prikker').innerHTML = liste.length > 1
    ? liste.map((_, i) => `<span class="${i === indeks ? 'aktiv' : ''}"></span>`).join('') : '';
  const innhold = rot.querySelector('.ss-innhold');
  innhold.innerHTML = v.html;
  if (ny) { innhold.classList.remove('ss-tone'); void innhold.offsetWidth; innhold.classList.add('ss-tone'); }
}

// ── Skjermen ──

function tegn(params = {}) {
  if (params.feil) feilTekst = params.feil;
  oppdater();
}

function oppdater() {
  const rot = el();
  const d = tilstand();
  const t = d.turnering;
  if (!t) {
    bygdFor = null;
    rot.innerHTML = `<div class="ss-flate ss-tom">${feilTekst ? melding(feilTekst, 'Sjekk koden i lenken, f.eks. …/?skjerm=JAER-K7P') : d.feil ? melding('Får ikke kontakt med databasen', d.feil) : melding('Kobler til …')}</div>`;
    skaler();
    return;
  }
  if (bygdFor !== t.id) { byggSkjelett(t); bygdFor = t.id; sistBytte = Date.now(); }
  oppdaterFlyttinger(d);
  oppdaterRamme(d);
  tegnInnhold(d, false);
}

/** Klokke og rundgang. */
function tikk() {
  const k = el()?.querySelector('.ss-klokke');
  if (k) k.textContent = klokke();
  const d = tilstand();
  if (!d.turnering || bygdFor !== d.turnering.id) return;
  const liste = visningerNa(d);
  if (liste.length > 1 && Date.now() - sistBytte >= BYTT_ETTER) {
    indeks = (indeks + 1) % liste.length;
    sistBytte = Date.now();
    tegnInnhold(d, true);
  }
}

/** Holder skjermen våken (der nettleseren støtter det). */
let vakelas = null;
async function holdVaken() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible' && !vakelas) {
      vakelas = await navigator.wakeLock.request('screen');
      vakelas.addEventListener('release', () => { vakelas = null; });
    }
  } catch { /* ikke støttet eller ikke tillatt */ }
}

/** Starter storskjerm-modus (kalles fra app.js når lenken har ?skjerm=). */
export function startStorskjerm() {
  document.body.classList.add('storskjerm');
  window.addEventListener('resize', skaler);
  setInterval(tikk, 1000);
  holdVaken();
  document.addEventListener('visibilitychange', holdVaken);
}

registrerSkjerm('storskjerm', { tegn, oppdater, meny: null });
