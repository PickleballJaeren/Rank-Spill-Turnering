// ════════════════════════════════════════════════════════
// regel-rangering.js — tabeller og rangering
//
// Kvalifisering (individuell), nye turneringer (kvalRekkefolge = 'forskjell'):
//   Til 11:          seire → poengforskjell → innbyrdes oppgjør → poeng → loddtrekning
//   Fast poengsum:   seire → poeng → innbyrdes oppgjør → loddtrekning
//                    (ved fast poengsum gir poeng og poengforskjell samme rekkefølge)
//   Eldre turneringer: seire → poeng → poengforskjell → loddtrekning (uendret)
//
//   Innbyrdes oppgjør: bare mellom spillerne som står likt. For hver kamp der
//   to av dem spilte MOT hverandre, får vinneren +1 og taperen −1.
//   Skiller det ut noen, får de plassen sin, og de som fortsatt står likt,
//   sammenlignes på nytt bare seg imellom (minitabell).
//
//   Ulikt antall kamper: samme rekkefølge, men som snitt per kamp.
//   Da rangeres spillere med færre enn halvparten så mange kamper som
//   den som har spilt flest, etter de andre (én god kamp skal ikke
//   gi førsteplass).
//
//   Med gruppeAv (kvalifisering i grupper, «plass i gruppen først»):
//   1. Hver gruppe rangeres for seg med rekkefølgen over → plass i gruppen.
//   2. Alle gruppevinnere først, så alle toere osv. Spillere med samme
//      plass fra ulike grupper har ikke møtt hverandre, så der brukes
//      seire → poengforskjell → poeng → loddtrekning.
//   Står noen helt likt (innad i en gruppe eller på tvers), meldes det
//   som uavklart, og admin må trekke lodd.
//
// Gruppespill (lag, 1 poeng per seier):
//   seire → innbyrdes oppgjør → poengforskjell → scorede poeng → loddtrekning
//
// Kamper inn: { lag1: [ids], lag2: [ids], resultat: { p1, p2 } } (bare godkjente)
// ════════════════════════════════════════════════════════

const EPS = 1e-9;

/** Tallene for én spiller i kvalifiseringen. */
function tomRad(id, navn, status) {
  return { id, navn, status, kamper: 0, poeng: 0, mot: 0, diff: 0, seire: 0 };
}

/** Sammenligner to lister med tall, høyest først. */
function sammenlign(a, b) {
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > EPS) return b[i] - a[i];
  return 0;
}

/** Deler en sortert liste i biter der naboene er «like». */
function delOpp(liste, lik) {
  const ut = [];
  for (const x of liste) {
    const siste = ut[ut.length - 1];
    if (siste && lik(siste[0], x)) siste.push(x); else ut.push([x]);
  }
  return ut;
}

/** Tekst for rekkefølgen, til tabeller og storskjerm. */
export function rekkefolgeTekst({ sum = false, forskjellForst = false } = {}) {
  if (forskjellForst) return sum ? 'seire, så poeng, så innbyrdes oppgjør' : 'seire, så poengforskjell, så innbyrdes oppgjør, så poeng';
  return sum ? 'seire, så poeng' : 'seire, så poeng, så poengforskjell';
}

/**
 * Innbyrdes oppgjør mellom spillerne i ids:
 * +1 for hver gang man har slått en av de andre, −1 for hver gang man har tapt mot en.
 * → Map(id → tall)
 */
export function innbyrdes(ids, kamper) {
  const sett = new Set(ids);
  const s = new Map(ids.map(id => [id, 0]));
  for (const k of kamper) {
    const r = k.resultat;
    if (!r) continue;
    const [vinnere, tapere] = r.p1 > r.p2 ? [k.lag1, k.lag2] : [k.lag2, k.lag1];
    const v = vinnere.filter(id => sett.has(id));
    const t = tapere.filter(id => sett.has(id));
    for (const id of v) s.set(id, s.get(id) + t.length);
    for (const id of t) s.set(id, s.get(id) - v.length);
  }
  return s;
}

/**
 * Kvalifiseringstabell.
 *   spillere: [{ id, navn, status }]  (status 'aktiv' | 'trukket')
 *   kamper:   godkjente kvalifiseringskamper
 *   format:   kvalifiseringsformatet
 *   snitt:    true = ranger på snitt per kamp
 *   lodd:     { id: tall } fra loddtrekning
 *   forskjellForst: true = nye regler (poengforskjell før poeng, og innbyrdes oppgjør)
 *   minKamper: færre kamper enn dette → rangeres sist (bare ved snitt).
 *              Standard: halvparten av flest spilte kamper, rundet opp.
 *   gruppeAv:  Map(id → gruppe). Gis den, rangeres det etter plass i gruppen først.
 *              Radene får da gruppe og gruppePlass.
 * → { rader: [...], uavklart: [[id, id], ...], minKamper }
 *   uavklart = helt like uten lodd (trukne spillere er ikke med).
 *   Rader med fa: true har for få kamper. Trukne spillere står til slutt.
 */
export function kvalTabell({ spillere, kamper, format, forskjellForst = false, snitt = false, lodd = {}, minKamper = null, gruppeAv = null }) {
  const rader = new Map(spillere.map(s => [s.id, tomRad(s.id, s.navn, s.status ?? 'aktiv')]));
  const ferdige = kamper.filter(k => k.resultat);
  for (const k of ferdige) {
    const r = k.resultat;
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
    x.snittPoeng = x.kamper ? x.poeng / x.kamper : 0;
    x.snittDiff = x.kamper ? x.diff / x.kamper : 0;
    x.snittSeire = x.kamper ? x.seire / x.kamper : 0;
    return x;
  });

  const maksKamper = Math.max(0, ...liste.filter(x => x.status !== 'trukket').map(x => x.kamper));
  const grense = snitt ? (minKamper ?? Math.ceil(maksKamper / 2)) : 0;
  for (const x of liste) x.fa = grense > 0 && x.kamper < grense;

  const sum = format?.type === 'sum';
  const tall = x => ({
    p: snitt ? x.snittPoeng : x.poeng,
    d: snitt ? x.snittDiff : x.diff,
    s: snitt ? x.snittSeire : x.seire,
    nok: x.fa ? 0 : 1,
  });
  // Kriteriene før og etter innbyrdes oppgjør
  const for_ = x => {
    const t = tall(x);
    if (sum) return [t.nok, t.s, t.p];
    return forskjellForst ? [t.nok, t.s, t.d] : [t.nok, t.s, t.p, t.d];
  };
  const etter = x => (forskjellForst && !sum ? [tall(x).p] : []);

  const uavklart = [];
  const loddSammenlign = (a, b) => {
    const la = lodd[a.id], lb = lodd[b.id];
    if (la !== undefined && lb !== undefined && la !== lb) return lb - la;
    if (la !== undefined && lb === undefined) return -1;
    if (lb !== undefined && la === undefined) return 1;
    return String(a.navn).localeCompare(String(b.navn), 'nb');
  };
  /** Merker spillere som står helt likt og mangler (ulike) lodd. */
  const merkUavklart = del => {
    const aktive = del.filter(x => x.status !== 'trukket');
    if (aktive.length < 2 || !aktive.some(x => x.kamper > 0)) return;
    const v = aktive.map(x => lodd[x.id]);
    if (v.some(t => t === undefined) || new Set(v).size !== v.length) uavklart.push(aktive.map(x => x.id));
  };

  /** Rangerer spillere som er like på alt før innbyrdes oppgjør. */
  const rangerLike = (blokk, medInnbyrdes) => {
    if (blokk.length < 2) return blokk;
    if (medInnbyrdes) {
      const inn = innbyrdes(blokk.map(x => x.id), ferdige);
      if (new Set(blokk.map(x => inn.get(x.id))).size > 1) {
        // Noen skilles ut. De som fortsatt er like, sammenlignes på nytt seg imellom.
        const sortert = [...blokk].sort((a, b) => inn.get(b.id) - inn.get(a.id));
        return delOpp(sortert, (a, b) => inn.get(a.id) === inn.get(b.id)).flatMap(del => rangerLike(del, true));
      }
    }
    const sortert = [...blokk].sort((a, b) => sammenlign(etter(a), etter(b)) || loddSammenlign(a, b));
    for (const del of delOpp(sortert, (a, b) => sammenlign(etter(a), etter(b)) === 0)) if (del.length > 1) merkUavklart(del);
    return sortert;
  };

  /** Rangerer en liste spillere. medInnbyrdes = false når de ikke har møtt hverandre. */
  const ranger = (spillerne, medInnbyrdes) => {
    const sortert = [...spillerne].sort((a, b) => sammenlign(for_(a), for_(b)));
    return delOpp(sortert, (a, b) => sammenlign(for_(a), for_(b)) === 0).flatMap(b => rangerLike(b, medInnbyrdes));
  };

  const innbyrdesPa = forskjellForst;
  const aktive = liste.filter(x => x.status !== 'trukket');
  const trukne = ranger(liste.filter(x => x.status === 'trukket'), false);

  if (!gruppeAv) {
    return { rader: [...ranger(aktive, innbyrdesPa), ...trukne], uavklart, minKamper: grense };
  }

  // 1) Plass i egen gruppe
  const perGruppe = new Map();
  for (const x of aktive) {
    x.gruppe = gruppeAv.get(x.id) ?? null;
    if (!perGruppe.has(x.gruppe)) perGruppe.set(x.gruppe, []);
    perGruppe.get(x.gruppe).push(x);
  }
  for (const gruppe of perGruppe.values()) ranger(gruppe, innbyrdesPa).forEach((x, i) => { x.gruppePlass = i + 1; });
  for (const x of trukne) { x.gruppe = gruppeAv.get(x.id) ?? null; x.gruppePlass = Infinity; }

  // 2) Samme plass på tvers av gruppene (har ikke møtt hverandre: uten innbyrdes)
  const perPlass = new Map();
  for (const x of aktive) {
    if (!perPlass.has(x.gruppePlass)) perPlass.set(x.gruppePlass, []);
    perPlass.get(x.gruppePlass).push(x);
  }
  const rangert = [...perPlass.keys()].sort((a, b) => a - b).flatMap(p => ranger(perPlass.get(p), false));
  return { rader: [...rangert, ...trukne], uavklart, minKamper: grense };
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
