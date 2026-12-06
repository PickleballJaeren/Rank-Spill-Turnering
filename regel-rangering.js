// ════════════════════════════════════════════════════════
// regel-rangering.js — tabeller og rangering
//
// Kvalifisering (individuell):
//   Til 11:          seire → poengforskjell → poeng → loddtrekning
//                    (eldre turneringer: seire → poeng → poengforskjell)
//   Fast poengsum:   seire → poeng → loddtrekning
//   Ulikt antall kamper: samme rekkefølge, men som snitt per kamp.
//   Da rangeres spillere med færre enn halvparten så mange kamper som
//   den som har spilt flest, etter de andre (én god kamp skal ikke
//   gi førsteplass).
//
//   Med gruppeAv (kvalifisering i grupper, «plass i gruppen først»):
//   alle gruppevinnere først, så alle toere osv. Innen samme plass
//   brukes rekkefølgen over (seire → poeng → …).
//
// Gruppespill (lag, 1 poeng per seier):
//   seire → innbyrdes oppgjør → poengforskjell → scorede poeng → loddtrekning
//
// Kamper inn: { lag1: [ids], lag2: [ids], resultat: { p1, p2 } } (bare godkjente)
// ════════════════════════════════════════════════════════

/** Tallene for én spiller i kvalifiseringen. */
function tomRad(id, navn, status) {
  return { id, navn, status, kamper: 0, poeng: 0, mot: 0, diff: 0, seire: 0 };
}

/**
 * Kvalifiseringstabell.
 *   spillere: [{ id, navn, status }]  (status 'aktiv' | 'trukket')
 *   kamper:   godkjente kvalifiseringskamper
 *   format:   kvalifiseringsformatet
 *   snitt:    true = ranger på snitt per kamp
 *   lodd:     { id: tall } fra loddtrekning
 *   forskjellForst: true = poengforskjell før poeng (format «til»)
 *   minKamper: færre kamper enn dette → rangeres sist (bare ved snitt).
 *              Standard: halvparten av flest spilte kamper, rundet opp.
 *   gruppeAv:  Map(id → gruppe). Gis den, rangeres det etter plass i gruppen først.
 *              Radene får da gruppe og gruppePlass.
 * → { rader: [...], uavklart: [[id, id], ...], minKamper }
 *   uavklart = helt like uten lodd. Rader med fa: true har for få kamper.
 */
export function kvalTabell({ spillere, kamper, format, forskjellForst = false, snitt = false, lodd = {}, minKamper = null, gruppeAv = null }) {
  const rader = new Map(spillere.map(s => [s.id, tomRad(s.id, s.navn, s.status ?? 'aktiv')]));
  for (const k of kamper) {
    const r = k.resultat;
    if (!r) continue;
    const vant1 = r.p1 > r.p2;
    for (const id of k.lag1) {
      const x = rader.get(id); if (!x) continue;
      x.kamper++; x.poeng += r.p1; x.mot += r.p2; if (vant1) x.seire++;
    }
    for (const id of k.lag2) {
      const x = rader.get(id); if (!x) continue;
      x.kamper++; x.poeng += r.p2; x.mot += r.p1; if (!vant1) x.seire++;
    }
  }
  const liste = [...rader.values()].map(x => {
    x.diff = x.poeng - x.mot;
    const n = Math.max(1, x.kamper);
    x.snittPoeng = x.kamper ? x.poeng / n : 0;
    x.snittDiff = x.kamper ? x.diff / n : 0;
    x.snittSeire = x.kamper ? x.seire / n : 0;
    return x;
  });

  const maksKamper = Math.max(0, ...liste.filter(x => x.status !== 'trukket').map(x => x.kamper));
  const grense = snitt ? (minKamper ?? Math.ceil(maksKamper / 2)) : 0;
  for (const x of liste) x.fa = grense > 0 && x.kamper < grense;

  const nokler = x => {
    const p = snitt ? x.snittPoeng : x.poeng;
    const d = snitt ? x.snittDiff : x.diff;
    const s = snitt ? x.snittSeire : x.seire;
    const nok = x.fa ? 0 : 1;
    if (format?.type === 'sum') return [nok, s, p];
    return forskjellForst ? [nok, s, d, p] : [nok, s, p, d];
  };
  let like = (a, b) => nokler(a).every((v, i) => Math.abs(v - nokler(b)[i]) < 1e-9);

  liste.sort((a, b) => {
    const na = nokler(a), nb = nokler(b);
    for (let i = 0; i < na.length; i++) if (Math.abs(na[i] - nb[i]) > 1e-9) return nb[i] - na[i];
    const la = lodd[a.id], lb = lodd[b.id];
    if (la !== undefined && lb !== undefined && la !== lb) return lb - la;
    if (la !== undefined && lb === undefined) return -1;
    if (lb !== undefined && la === undefined) return 1;
    return String(a.navn).localeCompare(String(b.navn), 'nb');
  });

  if (gruppeAv) {
    // Plass i egen gruppe ut fra den samlede rekkefølgen
    const teller = new Map();
    for (const x of liste) {
      x.gruppe = gruppeAv.get(x.id) ?? null;
      if (x.status === 'trukket') { x.gruppePlass = Infinity; continue; }
      const n = (teller.get(x.gruppe) ?? 0) + 1;
      teller.set(x.gruppe, n);
      x.gruppePlass = n;
    }
    const pos = new Map(liste.map((x, i) => [x.id, i]));
    liste.sort((a, b) => a.gruppePlass - b.gruppePlass || pos.get(a.id) - pos.get(b.id));
    const likeTall = like;
    like = (a, b) => a.gruppePlass === b.gruppePlass && likeTall(a, b);
  }

  return { rader: liste, uavklart: finnUavklarte(liste, like, lodd), minKamper: grense };
}

/** Finner grupper som er helt like og mangler loddtrekning. */
function finnUavklarte(liste, like, lodd) {
  const ut = [];
  let i = 0;
  while (i < liste.length) {
    let j = i + 1;
    while (j < liste.length && like(liste[i], liste[j])) j++;
    if (j - i > 1) {
      const gruppe = liste.slice(i, j);
      const verdier = gruppe.map(x => lodd[x.id]);
      const mangler = verdier.some(v => v === undefined) || new Set(verdier).size !== verdier.length;
      if (mangler && gruppe.some(x => x.kamper > 0)) ut.push(gruppe.map(x => x.id));
    }
    i = j;
  }
  return ut;
}

/**
 * Gruppetabell for lag.
 *   lag:    [{ id, ... }]
 *   kamper: godkjente kamper i gruppen, med lag1Id / lag2Id
 * → { rader: [{ id, kamper, seire, tap, for, mot, diff }], uavklart }
 */
export function gruppeTabell({ lag, kamper, lodd = {} }) {
  const rader = new Map(lag.map(l => [l.id, { id: l.id, lag: l, kamper: 0, seire: 0, tap: 0, for: 0, mot: 0, diff: 0 }]));
  const ferdige = kamper.filter(k => k.resultat);
  for (const k of ferdige) {
    const a = rader.get(k.lag1Id), b = rader.get(k.lag2Id);
    if (!a || !b) continue;
    const { p1, p2 } = k.resultat;
    a.kamper++; b.kamper++;
    a.for += p1; a.mot += p2; b.for += p2; b.mot += p1;
    if (p1 > p2) { a.seire++; b.tap++; } else { b.seire++; a.tap++; }
  }
  for (const r of rader.values()) r.diff = r.for - r.mot;

  // Innbyrdes seire innenfor en gruppe av like lag
  const innbyrdes = (ids) => {
    const sett = new Set(ids);
    const s = new Map(ids.map(id => [id, 0]));
    for (const k of ferdige) {
      if (!sett.has(k.lag1Id) || !sett.has(k.lag2Id)) continue;
      const vinner = k.resultat.p1 > k.resultat.p2 ? k.lag1Id : k.lag2Id;
      s.set(vinner, s.get(vinner) + 1);
    }
    return s;
  };

  const liste = [...rader.values()].sort((a, b) => b.seire - a.seire);
  const resultat = [];
  const uavklart = [];
  let i = 0;
  while (i < liste.length) {
    let j = i + 1;
    while (j < liste.length && liste[j].seire === liste[i].seire) j++;
    const blokk = liste.slice(i, j);
    if (blokk.length > 1) {
      const inn = innbyrdes(blokk.map(r => r.id));
      const nokkel = r => [inn.get(r.id), r.diff, r.for];
      blokk.sort((a, b) => {
        const na = nokkel(a), nb = nokkel(b);
        for (let x = 0; x < na.length; x++) if (na[x] !== nb[x]) return nb[x] - na[x];
        const la = lodd[a.id], lb = lodd[b.id];
        if (la !== undefined && lb !== undefined) return lb - la;
        return 0;
      });
      // helt like uten lodd?
      let x = 0;
      while (x < blokk.length) {
        let y = x + 1;
        const lik = (p, q) => nokkel(p).every((v, z) => v === nokkel(q)[z]);
        while (y < blokk.length && lik(blokk[x], blokk[y])) y++;
        if (y - x > 1) {
          const del = blokk.slice(x, y);
          const v = del.map(r => lodd[r.id]);
          if (v.some(t => t === undefined) && del.some(r => r.kamper > 0)) uavklart.push(del.map(r => r.id));
        }
        x = y;
      }
    }
    resultat.push(...blokk);
    i = j;
  }
  return { rader: resultat, uavklart };
}
