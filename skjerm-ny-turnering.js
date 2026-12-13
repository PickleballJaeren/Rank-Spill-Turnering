// ════════════════════════════════════════════════════════
// skjerm-ny-turnering.js — opprette turnering (admin)
// ════════════════════════════════════════════════════════

import { STANDARD } from './config.js';
import { esc, ikon, idag, kobleHandlinger } from './felles-hjelpere.js';
import { naviger, registrerSkjerm } from './felles-navigasjon.js';
import { toast, visFeil, bekreft } from './felles-meldinger.js';
import { krevAdmin } from './felles-admin.js';
import { topp, standardHandlinger, boks } from './felles-visning.js';
import { TIL_11, TIL_15, SUM_VALG, sumFormat, formatTekst } from './regel-kampformat.js';
import { fordelIGrupper, kamperPerSpillerGrupper, lagGruppeProgram } from './regel-kvalifisering.js';
import { stokk } from './regel-tilfeldig.js';
import { foreslaaNivaa1, sjekkDeling } from './regel-nivaa.js';
import { opprettTurnering } from './data-turneringer.js';
import { tilstand } from './tilstand.js';
import { velgTurnering, lagLedigKode } from './felles-valg.js';

const el = () => document.getElementById('skjerm-ny-turnering');
let koblet = false;
let lagrer = false;

const nyttSkjema = () => ({
  navn: '',
  dato: idag(),
  spillereTekst: '',
  baner: STANDARD.baner,
  runder: STANDARD.runder,
  nivaa1: null,          // null = bruk forslaget
  kvalType: 'til',       // 'til' | 'sum'
  sum: 11,
  gruppe: 'til11',
  slutt: 'til15',
  utenfra: false,
  utenfraNavn1: '',
  utenfraNavn2: '',
  utenfraNivaa: 2,
  utenfraGruppe: 2,
  gruppeAv: {},          // navn → gruppe (0, 1, …) i kvalifiseringen
  kvalRangering: 'gruppeplass', // 'gruppeplass' | 'samlet'
  autoRunde: 'ja',       // neste runde starter av seg selv
  autoBaner: 'ja',       // ledige baner fylles av seg selv
  baneDeling: 'felles',  // 'felles' | 'nivaa' (faste baner per nivå)
  minPause: 3,           // minutter pause før et lag settes på igjen (0 = ingen krav)
});
let s = nyttSkjema();
let valgtNavn = null;   // spiller som er valgt for bytte/flytting i gruppene

const spillerListe = () => s.spillereTekst.split(/\n|,/).map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
const totalt = () => spillerListe().length + (s.utenfra ? 2 : 0);
const nivaa1 = () => s.nivaa1 ?? foreslaaNivaa1(totalt());
const FORMAT = { til11: TIL_11, til15: TIL_15 };

/**
 * Kvalifiseringsgruppene (én per bane). Spillere admin har plassert beholder
 * plassen sin; nye navn fyller opp gruppene i rekkefølge.
 */
function grupper() {
  const navn = spillerListe();
  const n = Math.max(1, s.baner);
  const g = Array.from({ length: n }, () => []);
  const uten = [];
  for (const x of navn) {
    const i = s.gruppeAv[x];
    if (Number.isInteger(i) && i < n) g[i].push(x); else uten.push(x);
  }
  const mal = fordelIGrupper(navn, n).map(a => a.length);
  for (const x of uten) {
    let i = g.findIndex((a, j) => a.length < mal[j]);
    if (i < 0) i = g.reduce((b, a, j) => (a.length < g[b].length ? j : b), 0);
    g[i].push(x);
    s.gruppeAv[x] = i;
  }
  return g;
}

function grupperHtml() {
  const g = grupper();
  if (!spillerListe().length) return '<div class="hjelp">Gruppene vises når du har lagt inn spillere.</div>';
  return `
    <div class="velger-rad" style="margin-bottom:10px">
      <button type="button" class="vk" data-h="fordel" data-hvordan="liste">I listerekkefølge</button>
      <button type="button" class="vk" data-h="fordel" data-hvordan="tilfeldig">Tilfeldig</button>
    </div>
    ${valgtNavn ? `<div class="valgt-banner"><span><strong>${esc(valgtNavn)}</strong> er valgt – trykk på en spiller for å bytte, eller «Flytt hit»</span><button type="button" class="knapp-liten-omriss" data-h="avbrytValg">Avbryt</button></div>` : ''}
    ${g.map((liste, i) => `
      <div class="kval-gruppe ${liste.length < 4 ? 'for-liten' : ''}">
        <div class="kval-gruppe-hode">
          <span><strong>Gruppe ${i + 1}</strong> <span class="dempet">· Bane ${i + 1} · ${liste.length} spillere</span></span>
          ${valgtNavn && s.gruppeAv[valgtNavn] !== i ? `<button type="button" class="knapp-liten-omriss" data-h="flyttHit" data-g="${i}">Flytt hit</button>` : ''}
        </div>
        <div class="kval-gruppe-spillere">
          ${liste.map(x => `<button type="button" class="sp-chip ${x === valgtNavn ? 'valgt' : ''}" data-h="gruppeSpiller" data-navn="${esc(x)}">${esc(x)}</button>`).join('')}
        </div>
      </div>`).join('')}`;
}

function sammendrag() {
  const n = spillerListe().length;
  const storrelser = grupper().map(g => g.length);
  const kps = kamperPerSpillerGrupper(storrelser, s.runder);
  const forLiten = storrelser.some(x => x < 4);
  const deling = sjekkDeling(totalt(), nivaa1());
  const dubletter = spillerListe().filter((x, i, a) => a.findIndex(y => y.toLowerCase() === x.toLowerCase()) !== i);
  const kampTekst = n < 4 ? 'Legg inn spillere' :
    kps.likt
      ? `Alle får ${kps.min} kamp${kps.min === 1 ? '' : 'er'}${s.runder - kps.min > 0 ? ` og ${s.runder - kps.min} pause` : ', ingen pause'}`
      : `Noen får ${kps.min} og noen ${kps.maks} kamper – rangeringen bruker snitt per kamp`;
  const iNivaa1Kval = nivaa1() - (s.utenfra && s.utenfraNivaa === 1 ? 2 : 0);
  return { n, kps, deling, dubletter, kampTekst, iNivaa1Kval, forLiten };
}

function sammendragHtml() {
  const x = sammendrag();
  const kampLinje = x.n < 4
    ? `<div class="sjekk-linje dempet">${ikon('info', 16)} ${x.kampTekst}</div>`
    : `<div class="sjekk-linje ${x.kps.likt ? 'ok' : 'adv'}">${ikon(x.kps.likt ? 'hake' : 'advarsel', 16)} ${x.kampTekst}</div>`;
  const nivaaTekst = x.n
    ? `Nivå 1: ${x.deling.nivaa1} spillere · ${x.deling.lag1} lag<br>Nivå 2: ${x.deling.nivaa2} spillere · ${x.deling.lag2} lag<br>
       <span class="${s.nivaa1 === null ? 'bla' : 'dempet'}">${s.nivaa1 === null ? `Foreslått for ${totalt()} spillere` : 'Endret av admin'}</span>`
    : '';
  return { kampLinje, nivaaTekst, feil: x.deling.ok || !x.n ? '' : x.deling.feil.join(' '), dubletter: x.dubletter, iNivaa1Kval: x.iNivaa1Kval, forLiten: x.forLiten };
}

function oppdaterSammendrag() {
  const rot = el();
  const x = sammendragHtml();
  const sett = (id, html) => { const e = rot.querySelector(id); if (e) e.innerHTML = html; };
  sett('#nt-antall', `${spillerListe().length} spillere`);
  sett('#nt-sjekk', x.kampLinje + (x.forLiten && spillerListe().length ? boks('Hver gruppe må ha minst 4 spillere. Bruk færre baner eller flytt spillere.', 'feil') : ''));
  sett('#nt-grupper', grupperHtml());
  sett('#nt-nivaa-tall', String(nivaa1()));
  sett('#nt-nivaa-tekst', x.nivaaTekst);
  sett('#nt-nivaa-feil', x.feil ? boks(x.feil, 'feil') : '');
  sett('#nt-dubletter', x.dubletter.length ? boks(`Samme navn flere ganger: ${esc([...new Set(x.dubletter)].join(', '))}`, 'feil') : '');
  sett('#nt-utenfra-tekst', s.utenfra
    ? `Nivå ${s.utenfraNivaa} får laget utenfra.${s.utenfraNivaa === 1 ? ` Nivå 1 blir <strong>plass 1–${x.iNivaa1Kval}</strong> fra kvalifiseringen + laget utenfra.` : ''}`
    : '');
}

const velger = (navn, verdi, alternativer) => `
  <div class="velger-rad">
    ${alternativer.map(([v, tekst]) => `<button type="button" class="vk ${String(verdi) === String(v) ? 'aktiv' : ''}" data-h="sett" data-felt="${navn}" data-v="${v}">${tekst}</button>`).join('')}
  </div>`;

const trinn = (felt, verdi, etikett) => `
  <div class="trinn">
    <button type="button" class="trinn-knapp" data-h="trinn" data-felt="${felt}" data-d="-1" aria-label="Færre ${etikett}">−</button>
    <div class="trinn-verdi" ${felt === 'nivaa1' ? 'id="nt-nivaa-tall"' : ''}>${verdi}</div>
    <button type="button" class="trinn-knapp" data-h="trinn" data-felt="${felt}" data-d="1" aria-label="Flere ${etikett}">+</button>
  </div>`;

function tegn() {
  const rot = el();
  if (!koblet) { kobleHandlinger(rot, handlinger); koblet = true; }
  rot.innerHTML = `
    ${topp({ tittel: 'Ny turnering', under: esc(tilstand().klubb?.navn ?? 'Oppsett og kampformat'), venstre: 'tilbake' })}
    <div class="scroll-omrade">
      <div class="kort"><div class="kort-innhold stabel">
        <label class="felt"><span class="config-etikett">Navn</span>
          <input class="tekstfelt" data-endre="tekst" data-felt="navn" value="${esc(s.navn)}" placeholder="F.eks. Jæren Open 2026" autocomplete="off"></label>
        <label class="felt"><span class="config-etikett">Dato</span>
          <input class="tekstfelt" type="date" data-endre="tekst" data-felt="dato" value="${esc(s.dato)}"></label>
      </div></div>

      <div class="etikett">Spillere <span id="nt-antall" class="etikett-tall">${spillerListe().length} spillere</span></div>
      <div class="kort"><div class="kort-innhold stabel">
        <label class="felt"><span class="config-etikett">Ett navn per linje</span>
          <textarea class="tekstfelt tekstomrade" rows="8" data-endre="tekst" data-felt="spillereTekst" placeholder="Kari Lunde&#10;Ola Nes&#10;…">${esc(s.spillereTekst)}</textarea></label>
        <div id="nt-dubletter"></div>
      </div></div>

      <div class="etikett">Kvalifisering</div>
      <div class="kort"><div class="kort-innhold stabel">
        <div class="to-kol">
          <div><div class="config-etikett">Baner = grupper</div>${trinn('baner', s.baner, 'baner')}</div>
          <div><div class="config-etikett">Runder (maks ${STANDARD.maksRunder})</div>${trinn('runder', s.runder, 'runder')}</div>
        </div>
        <div id="nt-sjekk"></div>
        <div>
          <div class="config-etikett">Kampformat</div>
          <div class="modus-velger">
            <button type="button" class="modus-knapp ${s.kvalType === 'til' ? 'modus-aktiv' : ''}" data-h="sett" data-felt="kvalType" data-v="til">
              <span class="modus-tall">11</span><span class="modus-tekst">Vinn med 2</span><span class="modus-under">maks 15</span></button>
            <button type="button" class="modus-knapp ${s.kvalType === 'sum' ? 'modus-aktiv' : ''}" data-h="sett" data-felt="kvalType" data-v="sum">
              <span class="modus-tall">Σ</span><span class="modus-tekst">Fast poengsum</span><span class="modus-under">f.eks. 7–4</span></button>
          </div>
        </div>
        ${s.kvalType === 'sum' ? `
          <div>
            <div class="config-etikett">Poeng totalt per kamp</div>
            ${velger('sum', s.sum, SUM_VALG.map(v => [v, v]))}
            <div class="hjelp">Bare oddetall, så kampen aldri blir uavgjort.</div>
          </div>` : ''}
      </div></div>

      <div class="etikett">Grupper i kvalifiseringen</div>
      <div class="hjelp" style="margin-bottom:10px">Én gruppe per bane. Spillerne spiller bare innad i gruppen sin – med 5 i gruppen spiller alle med alle én gang. Trykk på to spillere for å bytte dem.</div>
      <div id="nt-grupper"></div>
      <div class="kort" style="margin-top:12px"><div class="kort-innhold stabel">
        <div class="config-etikett">Rangering etter kvalifiseringen</div>
        ${velger('kvalRangering', s.kvalRangering, [['gruppeplass', 'Plass i gruppen først'], ['samlet', 'Én samlet tabell']])}
        <div class="hjelp">${s.kvalRangering === 'gruppeplass'
          ? 'Alle gruppevinnere først, så alle toere, og så videre. Plassen i gruppen avgjøres av seire, så poengforskjell, så innbyrdes oppgjør, så poeng, så loddtrekning. Spillere med samme plass fra ulike grupper sammenlignes på seire, poengforskjell og poeng. En toer kommer alltid foran en treer.'
          : 'Alle spillerne sammenlignes direkte på seire, så poengforskjell, så innbyrdes oppgjør, så poeng, så loddtrekning. Plassen i gruppen teller ikke i seg selv.'}</div>
      </div></div>

      <div class="etikett">Nivåer</div>
      <div class="kort"><div class="kort-innhold stabel">
        <div class="to-kol to-kol-midt">
          <div><div class="config-etikett">Spillere i nivå 1</div>${trinn('nivaa1', nivaa1(), 'i nivå 1')}</div>
          <div class="hjelp" id="nt-nivaa-tekst"></div>
        </div>
        <div id="nt-nivaa-feil"></div>
      </div></div>

      <div class="etikett">Gruppespill</div>
      ${velger('gruppe', s.gruppe, [['til11', 'Til 11 · maks 15'], ['til15', 'Til 15 · maks 18']])}
      <div class="etikett" style="margin-top:14px">Sluttspill</div>
      ${velger('slutt', s.slutt, [['til11', 'Til 11 · maks 15'], ['til15', 'Til 15 · maks 18']])}

      <div class="etikett" style="margin-top:14px">Lag utenfra</div>
      <div class="kort"><div class="kort-innhold stabel">
        <label class="bryter-rad">
          <span><strong>Legg til ett lag utenfra</strong><span class="hjelp">Kommer inn fra gruppespillet</span></span>
          <span class="t-toggle"><input type="checkbox" data-endre="utenfra" ${s.utenfra ? 'checked' : ''}><span class="t-toggle-spor"></span></span>
        </label>
        ${s.utenfra ? `
          <div class="to-kol">
            <label class="felt"><span class="config-etikett">Spiller 1</span><input class="tekstfelt" data-endre="tekst" data-felt="utenfraNavn1" value="${esc(s.utenfraNavn1)}" autocomplete="off"></label>
            <label class="felt"><span class="config-etikett">Spiller 2</span><input class="tekstfelt" data-endre="tekst" data-felt="utenfraNavn2" value="${esc(s.utenfraNavn2)}" autocomplete="off"></label>
          </div>
          <div><div class="config-etikett">Nivå</div>${velger('utenfraNivaa', s.utenfraNivaa, [[1, 'Nivå 1'], [2, 'Nivå 2']])}</div>
          <div><div class="config-etikett">Gruppe</div>${velger('utenfraGruppe', s.utenfraGruppe, [[1, 'Gruppe 1'], [2, 'Gruppe 2']])}</div>
          <div class="boks boks-adv-oransje">${ikon('advarsel', 18)}<span id="nt-utenfra-tekst"></span></div>` : ''}
      </div></div>

      <div class="etikett" style="margin-top:14px">Selvgående</div>
      <div class="kort"><div class="kort-innhold stabel">
        <div>
          <div class="config-etikett">Neste runde i kvalifiseringen</div>
          ${velger('autoRunde', s.autoRunde, [['ja', 'Starter av seg selv'], ['nei', 'Admin starter']])}
          <div class="hjelp">${s.autoRunde === 'ja' ? 'Hver gruppe går videre så snart banen har sendt inn resultat.' : 'Admin starter neste runde for hver gruppe.'}</div>
        </div>
        <div>
          <div class="config-etikett">Ledige baner i gruppespill og sluttspill</div>
          ${velger('autoBaner', s.autoBaner, [['ja', 'Fylles av seg selv'], ['nei', 'Admin starter kampene']])}
          <div class="hjelp">${s.autoBaner === 'ja' ? 'Neste kamp i køen settes på banen så snart den er ledig.' : 'Admin trykker «Start» for hver bane.'} Lag som har ventet lengst, går først, og ingen settes rett på igjen så lenge andre kamper er klare.</div>
        </div>
        <div>
          <div class="config-etikett">Pause mellom kamper</div>
          ${velger('minPause', s.minPause, [[0, 'Ingen krav'], [3, '3 min'], [5, '5 min']])}
          <div class="hjelp">${s.minPause ? `Ingen lag går rett fra en kamp til den neste. Banen venter heller til lagene har hatt ${s.minPause} minutter pause. Gjør turneringen litt lengre.` : 'Et lag kan gå rett på igjen hvis ingen andre kamper er klare.'}</div>
        </div>
        <div>
          <div class="config-etikett">Baner per nivå</div>
          ${velger('baneDeling', s.baneDeling, [['felles', 'Alle baner felles'], ['nivaa', 'Faste baner per nivå']])}
          <div class="hjelp">${s.baneDeling === 'nivaa' ? 'Banene deles etter antall lag i hvert nivå. Har et nivå ingen kamp klar, lånes banen ut.' : 'Neste kamp går til første ledige bane, uansett nivå.'}</div>
        </div>
      </div></div>

      <div class="hjelp" style="margin:4px 0 14px">Kampformat og det selvgående kan endres underveis fra Admin.</div>
      <button type="button" class="knapp knapp-gronn" data-h="opprett" ${lagrer ? 'disabled' : ''}>${lagrer ? 'Oppretter…' : 'Opprett turnering →'}</button>
    </div>`;
  oppdaterSammendrag();
}

const handlinger = {
  ...standardHandlinger(),
  // Bare ved «input»: «change» kommer når feltet mister fokus, og en ny
  // opptegning da ville sluke trykket på knappen man trykket på.
  tekst: (e, hendelse) => {
    if (hendelse?.type === 'change' || s[e.dataset.felt] === e.value) return;
    s[e.dataset.felt] = e.value;
    oppdaterSammendrag();
  },
  utenfra: e => { s.utenfra = e.checked; s.nivaa1 = null; tegn(); },
  sett: e => {
    const f = e.dataset.felt;
    const v = e.dataset.v;
    s[f] = ['sum', 'utenfraNivaa', 'utenfraGruppe', 'minPause'].includes(f) ? Number(v) : v;
    if (f === 'utenfraNivaa') s.nivaa1 = null;
    tegn();
  },
  trinn: e => {
    const f = e.dataset.felt, d = Number(e.dataset.d);
    if (f === 'baner') { s.baner = Math.min(12, Math.max(1, s.baner + d)); s.gruppeAv = {}; valgtNavn = null; }
    if (f === 'runder') s.runder = Math.min(STANDARD.maksRunder, Math.max(1, s.runder + d));
    if (f === 'nivaa1') s.nivaa1 = Math.min(totalt(), Math.max(2, nivaa1() + d * 2));
    tegn();
  },
  gruppeSpiller: e => {
    const navn = e.dataset.navn;
    if (!valgtNavn) valgtNavn = navn;
    else if (valgtNavn === navn) valgtNavn = null;
    else {
      const a = s.gruppeAv[valgtNavn], b = s.gruppeAv[navn];
      s.gruppeAv[valgtNavn] = b; s.gruppeAv[navn] = a;
      valgtNavn = null;
    }
    oppdaterSammendrag();
  },
  flyttHit: e => {
    if (valgtNavn) s.gruppeAv[valgtNavn] = Number(e.dataset.g);
    valgtNavn = null;
    oppdaterSammendrag();
  },
  avbrytValg: () => { valgtNavn = null; oppdaterSammendrag(); },
  fordel: e => {
    const navn = e.dataset.hvordan === 'tilfeldig' ? stokk(spillerListe()) : spillerListe();
    s.gruppeAv = {};
    fordelIGrupper(navn, s.baner).forEach((g, i) => g.forEach(x => { s.gruppeAv[x] = i; }));
    valgtNavn = null;
    oppdaterSammendrag();
    toast(e.dataset.hvordan === 'tilfeldig' ? 'Gruppene er trukket tilfeldig' : 'Gruppene følger rekkefølgen i listen');
  },
  opprett: async () => {
    if (lagrer) return;
    const navn = spillerListe();
    const x = sammendrag();
    if (!s.navn.trim()) return toast('Gi turneringen et navn.', 'advarsel');
    if (navn.length < 8) return toast('Legg inn minst 8 spillere.', 'advarsel');
    if (x.dubletter.length) return toast('Noen navn står flere ganger.', 'advarsel');
    if (x.forLiten) return toast('Hver gruppe må ha minst 4 spillere.', 'advarsel');
    if (s.utenfra && (!s.utenfraNavn1.trim() || !s.utenfraNavn2.trim())) return toast('Fyll inn navnene på laget utenfra.', 'advarsel');
    if (!x.deling.ok) {
      const videre = await bekreft({ tittel: 'Nivåene går ikke opp', tekst: `${esc(x.deling.feil.join(' '))}<br><br>Sluttspillet støtter 4–10 lag per nivå. Vil du opprette likevel?`, ok: 'Opprett likevel' });
      if (!videre) return;
    }
    const klubb = tilstand().klubb;
    if (!klubb) return toast('Velg klubb først.', 'advarsel');
    if (!(await krevAdmin('Opprett turnering'))) return;
    lagrer = true; tegn();
    try {
      const kvalFormat = s.kvalType === 'sum' ? sumFormat(s.sum) : { ...TIL_11 };
      const kode = await lagLedigKode(klubb.navn);
      const id = await opprettTurnering({
        data: {
          klubbId: klubb.id,
          kode,
          navn: s.navn.trim(),
          dato: s.dato,
          snitt: !x.kps.likt,
          innstillinger: {
            baner: s.baner,
            kvalGrupper: s.baner,
            kvalRangering: s.kvalRangering,
            kvalRekkefolge: 'forskjell',
            autoRunde: s.autoRunde === 'ja',
            autoBaner: s.autoBaner === 'ja',
            baneDeling: s.baneDeling,
            minPause: s.minPause,
            runder: s.runder,
            nivaa1: nivaa1(),
            kvalFormat,
            gruppeFormat: { ...FORMAT[s.gruppe] },
            sluttFormat: { ...FORMAT[s.slutt] },
            utenfra: s.utenfra ? { nivaa: s.utenfraNivaa, gruppe: s.utenfraGruppe } : null,
          },
          metoder: { 1: 'seedet', 2: 'seedet' },
        },
        spillerNavn: navn,
        kvalGrupper: navn.map(x => (s.gruppeAv[x] ?? 0) + 1),
        utenfraNavn: s.utenfra ? [s.utenfraNavn1.trim(), s.utenfraNavn2.trim()] : null,
        lagProgram: ids => {
          const gr = Array.from({ length: s.baner }, () => []);
          navn.forEach((x, i) => gr[s.gruppeAv[x] ?? 0].push(ids[i]));
          return lagGruppeProgram({ grupper: gr, tilRunde: s.runder });
        },
      });
      toast(`${s.navn.trim()} er opprettet · kode ${kode}`);
      s = nyttSkjema();
      valgtNavn = null;
      velgTurnering(id);
      naviger('kvalifisering');
    } catch (e) {
      visFeil(e, 'Kunne ikke opprette turneringen');
    } finally {
      lagrer = false;
    }
  },
};

registrerSkjerm('ny-turnering', { tegn, live: false, meny: 'hjem' });
