// ════════════════════════════════════════════════════════
// regel-kampformat.js — kampformater og gyldige resultater
//
// Et format er enten
//   { type: 'til', til: 11, maks: 15 }  først til 11, vinn med 2, maks 15
//   { type: 'sum', sum: 11 }             fast poengsum (oddetall), f.eks. 7–4
// ════════════════════════════════════════════════════════

export const TIL_11 = Object.freeze({ type: 'til', til: 11, maks: 15 });
export const TIL_15 = Object.freeze({ type: 'til', til: 15, maks: 18 });

/** Gyldige verdier for fast poengsum (bare oddetall). */
export const SUM_VALG = [7, 9, 11, 13, 15, 21];

export function sumFormat(sum) {
  return { type: 'sum', sum: Number(sum) };
}

export function erSumFormat(f) {
  return f?.type === 'sum';
}

/** Kort tekst til knapper og overskrifter. */
export function formatTekst(f) {
  if (!f) return '';
  if (f.type === 'sum') return `${f.sum} poeng totalt`;
  return `Til ${f.til} · vinn med 2 · maks ${f.maks}`;
}

/** Lengre tekst til hjelpelinjer. */
export function formatHjelp(f) {
  if (!f) return '';
  if (f.type === 'sum') return `Spill til ${f.sum} poeng totalt · f.eks. ${Math.ceil(f.sum / 2) + 1}–${Math.floor(f.sum / 2) - 1}`;
  return `Spill til ${f.til} · vinn med 2 · maks ${f.maks}`;
}

/** Høyeste tall poengvelgeren skal vise. */
export function hoyestePoeng(f) {
  return f?.type === 'sum' ? f.sum : f?.maks ?? 15;
}

/** Ved fast poengsum: det andre lagets poeng. */
export function autoPoeng(f, poeng) {
  if (f?.type !== 'sum' || poeng === null || poeng === undefined) return null;
  const rest = f.sum - Number(poeng);
  return rest >= 0 ? rest : null;
}

/**
 * Foreslår det andre lagets poeng når ett tall er valgt (format «til»).
 *   Under 11 → taperen; vinneren fikk 11 (eller 2 mer ved 10).
 *   Over 11 (under maks) → vinneren; taperen fikk 2 mindre.
 *   Nøyaktig 11 eller maks → kan ikke vite, gir null.
 */
export function foreslaMotpoeng(f, tall) {
  if (f?.type !== 'til' || tall === null || tall === undefined) return null;
  const t = Number(tall);
  if (!Number.isInteger(t) || t < 0) return null;
  if (t < f.til) return Math.min(f.maks, Math.max(f.til, t + 2));
  if (t > f.til && t < f.maks) return t - 2;
  return null;
}

/**
 * Skal et innsendt resultat godkjennes automatisk?
 * Ja når en spiller fra det andre laget allerede har sendt inn nøyaktig samme resultat.
 *   tidligere: forslag som ligger på kampen [{ p1, p2, avId }]
 *   nytt:      { p1, p2, avId }
 *   lag1, lag2: spiller-ids
 */
export function skalAutoGodkjennes(tidligere, nytt, lag1, lag2) {
  const side = id => (!id ? 0 : lag1.includes(id) ? 1 : lag2.includes(id) ? 2 : 0);
  const s = side(nytt?.avId);
  if (!s) return false;
  return (tidligere ?? []).some(f => f.p1 === nytt.p1 && f.p2 === nytt.p2 && side(f.avId) === 3 - s);
}

/** Hvilken side en spiller er på: 1, 2 eller 0 (ikke med / ukjent). */
export function sideFor(id, lag1, lag2) {
  if (!id) return 0;
  if (lag1.includes(id)) return 1;
  if (lag2.includes(id)) return 2;
  return 0;
}

/**
 * Resultatet begge lag er enige om, eller null.
 * Bare den siste innsendingen fra hver spiller i kampen teller, så en spiller
 * som har rettet seg selv, ikke godkjenner et gammelt resultat.
 * Enige = minst én spiller fra hvert lag har sendt inn, og alle de siste
 * innsendingene fra spillerne i kampen er like.
 *   forslag: [{ p1, p2, avId, tid }]
 * → { p1, p2 } | null
 */
export function enigeResultat(forslag, lag1, lag2) {
  const siste = new Map();
  const sortert = [...(forslag ?? [])].sort((a, b) => (a.tid ?? 0) - (b.tid ?? 0));
  for (const f of sortert) if (sideFor(f.avId, lag1, lag2)) siste.set(f.avId, f);
  const liste = [...siste.values()];
  if (!liste.some(f => sideFor(f.avId, lag1, lag2) === 1) || !liste.some(f => sideFor(f.avId, lag1, lag2) === 2)) return null;
  const [forste] = liste;
  if (!liste.every(f => f.p1 === forste.p1 && f.p2 === forste.p2)) return null;
  return { p1: forste.p1, p2: forste.p2 };
}

/** Sjekker om et format er gyldig satt opp. */
export function erGyldigFormat(f) {
  if (!f) return false;
  if (f.type === 'sum') return Number.isInteger(f.sum) && f.sum >= 5 && f.sum % 2 === 1;
  if (f.type === 'til') return Number.isInteger(f.til) && Number.isInteger(f.maks) && f.maks >= f.til + 2;
  return false;
}

/**
 * Sjekker et resultat mot formatet.
 * Returnerer { ok: true } eller { ok: false, feil: 'forklaring' }.
 */
export function validerResultat(f, a, b) {
  const p1 = Number(a), p2 = Number(b);
  if (a === null || b === null || a === undefined || b === undefined || a === '' || b === '') {
    return { ok: false, feil: 'Fyll inn poeng for begge lag.' };
  }
  if (!Number.isInteger(p1) || !Number.isInteger(p2) || p1 < 0 || p2 < 0) {
    return { ok: false, feil: 'Poeng må være hele tall.' };
  }
  if (p1 === p2) return { ok: false, feil: 'Kampen kan ikke ende uavgjort.' };

  if (f?.type === 'sum') {
    if (p1 + p2 !== f.sum) return { ok: false, feil: `Poengene må bli ${f.sum} til sammen (nå ${p1 + p2}).` };
    return { ok: true };
  }

  const { til, maks } = f ?? TIL_11;
  const v = Math.max(p1, p2), t = Math.min(p1, p2);
  if (v < til) return { ok: false, feil: `Vinneren må ha minst ${til} poeng.` };
  if (v > maks) return { ok: false, feil: `Maks ${maks} poeng.` };
  if (v === til) {
    if (t > til - 2) return { ok: false, feil: `Ved ${til} poeng må vinneren lede med 2 – det blir ${til + 1}–${til - 1} eller mer.` };
    return { ok: true };
  }
  if (v < maks) {
    if (t !== v - 2) return { ok: false, feil: `Over ${til} poeng vinnes kampen med nøyaktig 2 (f.eks. ${v}–${v - 2}).` };
    return { ok: true };
  }
  // v === maks: ved likt én poeng under taket vinner neste poeng
  if (t !== maks - 1 && t !== maks - 2) return { ok: false, feil: `Ved ${maks} poeng må taperen ha ${maks - 2} eller ${maks - 1}.` };
  return { ok: true };
}
