// ════════════════════════════════════════════════════════
// utregning-storskjerm.js — hva storskjermen skal vise
//
// Bygger bare på utregning.js og reglene, så storskjermen alltid viser
// samme rangering, runder, baner og sluttspill som appen.
// Ingen HTML her (testes i regel-tester.js).
// ════════════════════════════════════════════════════════

import { RUNDER, kildeTekst } from './regel-sluttspill.js';
import { formatHjelp } from './regel-kampformat.js';
import {
  kampStatus, kvalSpillere, gruppeRundeStatus, rundeSpennTekst, kvalResultat, nivaaGrense,
  gruppeData, sluttData, banerOversikt, nesteKamper, kampLagIds, kampSted, lagMap, spillerMap, parTekst,
  lagTekst, fulltNavn,
} from './utregning.js';

/** Visningene storskjermen kan vise. */
export const VISNINGER = {
  'kval-na': 'Kvalifisering – spilles nå',
  'kval-tabell': 'Kvalifisering – tabell',
  'baner': 'Baner og kø',
  'gruppe-tabell': 'Gruppetabeller',
  'sluttspill': 'Sluttspill',
  'pall': 'Premieutdeling',
};

/** Er sluttspillet ferdig spilt i alle nivåer som har lag? */
function alleFerdige(d) {
  const nivaaer = [1, 2].filter(n => (d.lag ?? []).some(l => l.nivaa === n));
  return nivaaer.length > 0 && nivaaer.every(n => sluttData(d, n)?.rangering);
}

/**
 * Visningene som skal gå på rundgang nå, ut fra fasen.
 * Admin kan låse skjermen til én visning (turnering.storskjerm.visning).
 */
export function visningerNa(d) {
  const t = d.turnering;
  if (!t) return [];
  const last = t.storskjerm?.visning;
  if (last && last !== 'auto' && VISNINGER[last]) return [last];
  if (t.fase === 'kvalifisering') return ['kval-na', 'kval-tabell'];
  if (t.fase === 'nivaa') return ['kval-tabell'];
  if (t.fase === 'ferdig') return ['pall'];
  if (alleFerdige(d)) return ['pall', 'sluttspill'];
  const ut = ['baner'];
  if (t.fase === 'gruppespill') ut.push('gruppe-tabell');
  if (t.sluttspill?.[1] || t.sluttspill?.[2]) ut.push('sluttspill');
  return ut;
}

/** Teksten i den gule pillen øverst. */
export function faseTekst(d) {
  const t = d.turnering;
  if (!t) return '';
  if (t.fase === 'kvalifisering') return `Kvalifisering · ${rundeSpennTekst(t)}`;
  if (t.fase === 'nivaa') return 'Nivåinndeling · lagene settes sammen';
  if (t.fase === 'gruppespill') {
    const ks = (d.kamper ?? []).filter(k => k.fase === 'gruppe');
    return `Gruppespill · ${ks.filter(k => k.status === 'godkjent').length} av ${ks.length} kamper spilt`;
  }
  if (t.fase === 'sluttspill') return `Sluttspill · ${formatHjelp(t.innstillinger?.sluttFormat).replace('Spill til', 'til')}`;
  return 'Ferdig';
}

// ── Kvalifisering: banene ──

/**
 * Ett kort per kvalifiseringsgruppe (= bane).
 * → [{ bane, gruppe, runde, antall, status: 'spiller'|'sendt'|'ferdig', lag1, lag2, pause }]
 */
export function kvalBaner(d) {
  const sm = spillerMap(d);
  return gruppeRundeStatus(d).map(g => {
    const k = g.kamper[0] ?? null;
    const spilte = new Set(g.kamper.flatMap(x => [...x.lag1, ...x.lag2]));
    const pause = kvalSpillere(d).filter(s => s.kvalGruppe === g.gruppe && s.status !== 'trukket' && !spilte.has(s.id));
    const status = g.ferdig ? 'ferdig' : g.klar ? 'sendt' : 'spiller';
    return {
      bane: k?.bane ?? g.gruppe,
      gruppe: g.gruppe,
      runde: g.runde,
      antall: g.antall,
      status,
      lag1: k ? parTekst(d, k.lag1, sm) : '',
      lag2: k ? parTekst(d, k.lag2, sm) : '',
      poeng: k?.resultat ?? k?.forslag?.[k.forslag.length - 1] ?? null,
      pause: pause.map(s => parTekst(d, [s.id], sm)),
    };
  }).sort((a, b) => a.bane - b.bane);
}

// ── Kvalifisering: tabellen ──

/**
 * Tabellen delt i nivå 1 og nivå 2, akkurat som tabellen i appen.
 * → { nivaa1: [rad], nivaa2: [rad], grense, snitt, sum, gruppeplass, minKamper }
 *   rad: { id, plass, navn, gruppe, gruppePlass, kamper, seire, poeng, diff, snittPoeng, snittDiff, fa }
 */
export function kvalTabellDelt(d) {
  const { rader, minKamper } = kvalResultat(d);
  const aktive = rader.filter(r => r.status !== 'trukket').map((r, i) => ({ ...r, plass: i + 1 }));
  const grense = nivaaGrense(d);
  return { nivaa1: aktive.slice(0, grense), nivaa2: aktive.slice(grense), grense, minKamper };
}

// ── Gruppespill og sluttspill: banene ──

/** Kortnavn for et lag: «A1 Kari L. & Ola N.» */
function lagNavn(d, id, lm, sm) {
  if (!id) return '';
  return `${lm.get(id)?.kode ?? ''} ${lagTekst(d, id, lm, sm)}`.trim();
}

/** Banene i gruppespill/sluttspill: [{ bane, kamp: { sted, nivaa, lag1, lag2 } | null }] */
export function lagBaner(d) {
  const lm = lagMap(d), sm = spillerMap(d);
  return banerOversikt(d).map(b => {
    if (!b.kamp) return { bane: b.bane, kamp: null };
    const [a, c] = kampLagIds(d, b.kamp);
    return { bane: b.bane, kamp: { sted: kampSted(d, b.kamp), nivaa: b.kamp.nivaa, lag1: lagNavn(d, a, lm, sm), lag2: lagNavn(d, c, lm, sm) } };
  });
}

/** De neste kampene i køen: [{ sted, nivaa, lag1, lag2 }] */
export function koen(d, antall = 4) {
  const lm = lagMap(d), sm = spillerMap(d);
  return nesteKamper(d).slice(0, antall).map(k => {
    const [a, c] = kampLagIds(d, k);
    return { sted: kampSted(d, k), nivaa: k.nivaa, lag1: lagNavn(d, a, lm, sm), lag2: lagNavn(d, c, lm, sm) };
  });
}

/** Hvor mange kamper som er spilt per nivå (gruppespill + sluttspill): [{ nivaa, spilt, totalt }] */
export function fremdrift(d) {
  return [1, 2].map(n => {
    const ks = (d.kamper ?? []).filter(k => (k.fase === 'gruppe' || k.fase === 'slutt') && k.nivaa === n);
    return { nivaa: n, spilt: ks.filter(k => k.status === 'godkjent').length, totalt: ks.length };
  }).filter(x => x.totalt > 0);
}

// ── Gruppetabeller ──

/** [{ nivaa, gruppe, rader: [{ plass, kode, lag, kamper, seire, diff }], spilt, totalt }] */
export function gruppeTabeller(d) {
  const lm = lagMap(d), sm = spillerMap(d);
  const ut = [];
  for (const n of [1, 2]) {
    const g = gruppeData(d, n);
    if (!g.antallLag) continue;
    for (const nr of [1, 2]) {
      const gr = g[nr];
      if (!gr.lag.length) continue;
      ut.push({
        nivaa: n, gruppe: nr,
        spilt: gr.kamper.filter(k => k.status === 'godkjent').length, totalt: gr.kamper.length,
        rader: gr.tabell.rader.map((r, i) => ({
          plass: i + 1, kode: lm.get(r.id)?.kode ?? '', lag: lagTekst(d, r.id, lm, sm),
          kamper: r.kamper, seire: r.seire, diff: r.diff,
        })),
      });
    }
  }
  return ut;
}

// ── Sluttspill ──

/**
 * Sluttspillet for ett nivå i kolonner, som på skissen.
 * → null | { nivaa, kolonner: [{ tittel, kort: [kamp] }] }
 *   kamp: { navn, status: 'ferdig'|'sendt'|'na'|'klar'|'venter'|'direkte', info, finale,
 *           lag: [{ kode, navn, poeng, vinner, ukjent }] }
 */
export function sluttKolonner(d, nivaa) {
  const s = sluttData(d, nivaa);
  if (!s) return null;
  const lm = lagMap(d), sm = spillerMap(d);
  const lagInfo = (id, kilde, poeng, vinner) => (id
    ? { kode: lm.get(id)?.kode ?? '', navn: lagTekst(d, id, lm, sm), poeng: poeng ?? '', vinner, ukjent: false }
    : { kode: '', navn: kildeTekst(kilde), poeng: '', vinner: false, ukjent: true });
  const kort = def => {
    const doc = s.perKode.get(def.kode);
    const x = s.los.get(def.kode);
    const st = doc ? kampStatus(doc) : 'planlagt';
    let status, info;
    if (st === 'godkjent') { status = 'ferdig'; info = 'Ferdig'; }
    else if (st === 'venter') { status = 'sendt'; info = 'Sendt inn'; }
    else if (doc?.igang && doc?.bane) { status = 'na'; info = `Bane ${doc.bane} · nå`; }
    else if (x.a && x.b) { status = 'klar'; info = 'Klar'; }
    else { status = 'venter'; info = 'Venter'; }
    const r = st === 'godkjent' ? doc.resultat : null;
    return {
      navn: def.navn, status, info, finale: def.runde === 'finale' && def.vinnerPlass === 1,
      lag: [
        lagInfo(x.a, def.a, r?.p1, !!r && r.p1 > r.p2),
        lagInfo(x.b, def.b, r?.p2, !!r && r.p2 > r.p1),
      ],
    };
  };
  const direkte = s.oppsett.direkte.map(x => {
    const id = s.plasser[x.kilde.g]?.[x.kilde.p - 1];
    return {
      navn: 'Rett til semifinale', status: 'direkte', info: kildeTekst(x.kilde), finale: false,
      lag: [lagInfo(id, x.kilde, '', true)],
    };
  });
  const iRunde = ids => s.oppsett.kamper.filter(k => ids.includes(k.runde)).map(kort);
  const navn = id => RUNDER.find(r => r.id === id)?.navn ?? id;
  const kolonner = [];
  const forste = [...direkte, ...iRunde(['kvart', 'kryss'])];
  if (forste.length) kolonner.push({ tittel: s.oppsett.kamper.some(k => k.runde === 'kryss') ? navn('kryss') : navn('kvart'), kort: forste });
  const semi = iRunde(['semi']);
  if (semi.length) kolonner.push({ tittel: navn('semi'), kort: semi });
  const fin = iRunde(['finale']);
  if (fin.length) kolonner.push({ tittel: navn('finale'), kort: fin });
  const plass = iRunde(['plass']);
  if (plass.length) kolonner.push({ tittel: navn('plass'), kort: plass });
  return { nivaa, kolonner, deltPlass: s.oppsett.deltPlass ?? '' };
}

// ── Premieutdeling ──

/**
 * Pallen for ett nivå: [{ plass: 1|2|3, spillere: ['Kari Lunde', 'Ola Nes'] }] (bare plass 1–3)
 * Bruker sluttspillet hvis det er ferdig, ellers resultatet som ble lagret i arkivet.
 */
export function pall(d, nivaa) {
  const s = sluttData(d, nivaa);
  const lm = lagMap(d), sm = spillerMap(d);
  if (s?.rangering) {
    return s.rangering.filter(r => r.plass <= 3).flatMap(r => r.lagIds.map(id => ({
      plass: r.plass, spillere: (lm.get(id)?.spillere ?? []).map(sid => fulltNavn(d, sid, sm)),
    })));
  }
  const lagret = d.turnering?.resultat?.[nivaa] ?? [];
  return lagret.filter(r => r.plass <= 3).map(r => ({ plass: r.plass, spillere: String(r.navn).split(' & ') }));
}

// ── Siste resultater (båndet nederst) ──

const tid = k => {
  const g = k.godkjent;
  if (typeof g === 'number') return g;
  return g?.toMillis?.() ?? k.forslag?.[k.forslag.length - 1]?.tid ?? 0;
};

/** De siste godkjente resultatene, nyeste først: [{ sted, lag1, lag2, p1, p2 }] */
export function sisteResultater(d, antall = 6) {
  const sm = spillerMap(d), lm = lagMap(d);
  return (d.kamper ?? [])
    .filter(k => k.status === 'godkjent' && k.resultat)
    .sort((a, b) => tid(b) - tid(a))
    .slice(0, antall)
    .map(k => {
      let sted, lag1, lag2;
      if (k.fase === 'kval') {
        sted = `Bane ${k.bane}`;
        lag1 = parTekst(d, k.lag1, sm); lag2 = parTekst(d, k.lag2, sm);
      } else {
        const [a, c] = kampLagIds(d, k);
        sted = k.fase === 'gruppe' ? `Nivå ${k.nivaa} · gr. ${k.gruppe}` : kampSted(d, k);
        lag1 = lagNavn(d, a, lm, sm); lag2 = lagNavn(d, c, lm, sm);
      }
      return { sted, lag1, lag2, p1: k.resultat.p1, p2: k.resultat.p2 };
    });
}

