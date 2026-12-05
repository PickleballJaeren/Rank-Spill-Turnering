// ════════════════════════════════════════════════════════
// regel-sluttspill.js — sluttspill for 6, 7 og 8 lag
//
// Hver kamp beskrives med hvor lagene kommer fra:
//   { g: 1, p: 2 }   nr. 2 i gruppe 1
//   { v: 'K1' }      vinneren av K1
//   { t: 'K1' }      taperen av K1
// og hvilken plass vinner og taper får (null = går videre).
// ════════════════════════════════════════════════════════

const G = (g, p) => ({ g, p });
const V = kode => ({ v: kode });
const T = kode => ({ t: kode });
const kamp = (kode, navn, runde, a, b, vinnerPlass = null, taperPlass = null) =>
  ({ kode, navn, runde, a, b, vinnerPlass, taperPlass });

/** Hvilke modus som finnes for et antall lag. */
export function modusValg(antallLag) {
  if (antallLag === 6) return ['fast'];
  if (antallLag === 7 || antallLag === 8) return ['1mot1', 'kryss'];
  return [];
}

export function modusTekst(modus, antallLag) {
  if (modus === 'fast') return 'Semifinaler med kryss';
  if (modus === '1mot1') return '1 mot 1';
  if (modus === 'kryss') return antallLag === 7 ? 'Kryss 1–4 · 2–3 · 3–2' : 'Kryss 1–4 · 2–3';
  return '';
}

/** Rekkefølgen rundene vises i. */
export const RUNDER = [
  { id: 'direkte', navn: 'Rett til semifinale' },
  { id: 'kvart', navn: 'Kvartfinaler' },
  { id: 'kryss', navn: 'Krysskamper' },
  { id: 'semi', navn: 'Semifinaler' },
  { id: 'finale', navn: 'Finaler' },
  { id: 'plass', navn: 'Plasseringskamper' },
];

/**
 * Oppsettet for sluttspillet.
 *   antallLag: 6, 7 eller 8 (gruppe 1 har det ekstra laget ved 7)
 *   modus: 'fast' | '1mot1' | 'kryss'
 * → { kamper: [...], direkte: [{ kilde, tekst }], faste: [{ kilde, plass }], deltPlass }
 */
export function oppsett(antallLag, modus) {
  if (antallLag === 8 && modus === '1mot1') {
    return {
      kamper: [
        kamp('F', 'Finale', 'finale', G(1, 1), G(2, 1), 1, 2),
        kamp('B', 'Bronsefinale', 'finale', G(1, 2), G(2, 2), 3, 4),
        kamp('P5', 'Kamp om 5. plass', 'plass', G(1, 3), G(2, 3), 5, 6),
        kamp('P7', 'Kamp om 7. plass', 'plass', G(1, 4), G(2, 4), 7, 8),
      ], direkte: [], faste: [],
    };
  }
  if (antallLag === 8 && modus === 'kryss') {
    return {
      kamper: [
        kamp('K1', 'Kvartfinale 1', 'kvart', G(1, 1), G(2, 4), null, 5),
        kamp('K2', 'Kvartfinale 2', 'kvart', G(1, 2), G(2, 3), null, 5),
        kamp('K3', 'Kvartfinale 3', 'kvart', G(1, 3), G(2, 2), null, 5),
        kamp('K4', 'Kvartfinale 4', 'kvart', G(1, 4), G(2, 1), null, 5),
        kamp('S1', 'Semifinale 1', 'semi', V('K1'), V('K3')),
        kamp('S2', 'Semifinale 2', 'semi', V('K2'), V('K4')),
        kamp('F', 'Finale', 'finale', V('S1'), V('S2'), 1, 2),
        kamp('B', 'Bronsefinale', 'finale', T('S1'), T('S2'), 3, 4),
      ], direkte: [], faste: [], deltPlass: 'Taperne i kvartfinalene deler 5. plass.',
    };
  }
  if (antallLag === 7 && modus === '1mot1') {
    return {
      kamper: [
        kamp('F', 'Finale', 'finale', G(1, 1), G(2, 1), 1, 2),
        kamp('P3', 'Kamp om 3. plass', 'finale', G(1, 2), G(2, 2), 3, 4),
        kamp('P5', 'Kamp om 5. plass', 'plass', G(1, 3), G(2, 3), 5, 6),
      ], direkte: [], faste: [{ kilde: G(1, 4), plass: 7 }],
    };
  }
  if (antallLag === 7 && modus === 'kryss') {
    return {
      kamper: [
        kamp('K1', 'Kvartfinale 1', 'kvart', G(2, 1), G(1, 4), null, 5),
        kamp('K2', 'Kvartfinale 2', 'kvart', G(2, 2), G(1, 3), null, 5),
        kamp('K3', 'Kvartfinale 3', 'kvart', G(2, 3), G(1, 2), null, 5),
        kamp('S1', 'Semifinale 1', 'semi', G(1, 1), V('K2')),
        kamp('S2', 'Semifinale 2', 'semi', V('K1'), V('K3')),
        kamp('F', 'Finale', 'finale', V('S1'), V('S2'), 1, 2),
        kamp('B', 'Bronsefinale', 'finale', T('S1'), T('S2'), 3, 4),
      ], direkte: [{ kilde: G(1, 1) }], faste: [], deltPlass: 'Taperne i kvartfinalene deler 5. plass.',
    };
  }
  if (antallLag === 6) {
    return {
      kamper: [
        kamp('K1', 'Krysskamp 1', 'kryss', G(1, 2), G(2, 3)),
        kamp('K2', 'Krysskamp 2', 'kryss', G(2, 2), G(1, 3)),
        kamp('S1', 'Semifinale 1', 'semi', G(1, 1), V('K2')),
        kamp('S2', 'Semifinale 2', 'semi', G(2, 1), V('K1')),
        kamp('F', 'Finale', 'finale', V('S1'), V('S2'), 1, 2),
        kamp('B', 'Bronsefinale', 'finale', T('S1'), T('S2'), 3, 4),
        kamp('P5', 'Kamp om 5. plass', 'plass', T('K1'), T('K2'), 5, 6),
      ], direkte: [{ kilde: G(1, 1) }, { kilde: G(2, 1) }], faste: [],
    };
  }
  return { kamper: [], direkte: [], faste: [] };
}

/** Tekst for en kilde: «Nr. 2 gruppe 1», «Vinner K1» … */
export function kildeTekst(k) {
  if (k.g) return `Nr. ${k.p} gruppe ${k.g}`;
  if (k.v) return `Vinner ${k.v}`;
  if (k.t) return `Taper ${k.t}`;
  return '';
}

/**
 * Finner hvilke lag som spiller hver kamp.
 *   plasser:    { 1: [lagId i rekkefølge], 2: [...] } – bare når gruppen er ferdig
 *   resultater: { kode: { p1, p2 } } – godkjente resultater per kamp
 *   faste:      { kode: { a, b } } – lagene slik de var da kampen ble godkjent.
 *               Spilte kamper beholder lagene sine selv om noe før dem endres.
 * → Map(kode → { a: lagId|null, b: lagId|null, vinner, taper })
 */
export function losOpp(oppsettet, plasser, resultater, faste = {}) {
  const los = new Map();
  const finn = kilde => {
    if (kilde.g) return plasser?.[kilde.g]?.[kilde.p - 1] ?? null;
    const kode = kilde.v ?? kilde.t;
    const x = los.get(kode);
    if (!x) return null;
    return kilde.v ? x.vinner : x.taper;
  };
  for (const k of oppsettet.kamper) {
    const fast = faste?.[k.kode];
    const a = fast?.a ?? finn(k.a), b = fast?.b ?? finn(k.b);
    const r = resultater?.[k.kode];
    let vinner = null, taper = null;
    if (r && a && b) {
      vinner = r.p1 > r.p2 ? a : b;
      taper = r.p1 > r.p2 ? b : a;
    }
    los.set(k.kode, { a, b, vinner, taper });
  }
  return los;
}

/**
 * Endelig rangering når alt er spilt.
 * → [{ plass, lagIds: [...] }] sortert, eller null hvis noe mangler
 */
export function sluttrangering(oppsettet, plasser, resultater, faste = {}) {
  const los = losOpp(oppsettet, plasser, resultater, faste);
  const perPlass = new Map();
  const legg = (plass, id) => {
    if (!perPlass.has(plass)) perPlass.set(plass, []);
    perPlass.get(plass).push(id);
  };
  for (const k of oppsettet.kamper) {
    const x = los.get(k.kode);
    if (k.vinnerPlass || k.taperPlass) {
      if (!x.vinner) return null;
      if (k.vinnerPlass) legg(k.vinnerPlass, x.vinner);
      if (k.taperPlass) legg(k.taperPlass, x.taper);
    }
  }
  for (const f of oppsettet.faste) {
    const id = plasser?.[f.kilde.g]?.[f.kilde.p - 1];
    if (id) legg(f.plass, id);
  }
  return [...perPlass.entries()].sort((a, b) => a[0] - b[0]).map(([plass, lagIds]) => ({ plass, lagIds }));
}

/** Kampene som får et lag fra kampen med denne koden (vinner eller taper). */
export function etterfolgere(oppsettet, kode) {
  return oppsettet.kamper.filter(k => [k.a, k.b].some(x => x.v === kode || x.t === kode));
}
