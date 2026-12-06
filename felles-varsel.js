// ════════════════════════════════════════════════════════
// felles-varsel.js — sier fra til spilleren når noe skjer
//
//   «Runde 4 har startet – du spiller på bane 3» / «… du har pause»
//   «Kampen din er satt på bane 2»
// Gjelder spilleren som har valgt seg selv («Hvem er du?»).
// Telefonen vibrerer kort der det støttes (ikke på iPhone).
// ════════════════════════════════════════════════════════

import { tilstand, abonner, megId } from './tilstand.js';
import { toast } from './felles-meldinger.js';
import { gruppensRunde, kvalKamper, kampGruppe, kampLagIds, kampStatus } from './utregning.js';

let forrige = null;   // { tid, meg, runde, baner: Map(kampId → bane) }

function vibrer() {
  try { navigator.vibrate?.([120, 80, 120]); } catch { /* ikke støttet */ }
}

function naa(d, meg) {
  const t = d.turnering;
  const megSpiller = (d.spillere ?? []).find(s => s.id === meg);
  const runde = t.fase === 'kvalifisering' && megSpiller?.kvalGruppe ? gruppensRunde(t, megSpiller.kvalGruppe) : null;
  const mineLag = new Set((d.lag ?? []).filter(l => l.spillere.includes(meg)).map(l => l.id));
  const baner = new Map();
  if (mineLag.size) {
    for (const k of d.kamper ?? []) {
      if (k.fase === 'kval' || !k.igang || !k.bane || kampStatus(k) !== 'planlagt') continue;
      if (kampLagIds(d, k).some(id => mineLag.has(id))) baner.set(k.id, k.bane);
    }
  }
  return { tid: t.id, meg, runde, gruppe: megSpiller?.kvalGruppe ?? null, baner };
}

function sjekk() {
  const d = tilstand();
  const meg = megId();
  if (!d.turnering || !meg || !d.spillere?.length) { forrige = null; return; }
  const n = naa(d, meg);
  const f = forrige;
  forrige = n;
  if (!f || f.tid !== n.tid || f.meg !== n.meg) return; // første gang: ingen melding

  if (n.runde && f.runde && n.runde > f.runde) {
    const min = kvalKamper(d).find(k => k.runde === n.runde && kampGruppe(k) === n.gruppe && [...k.lag1, ...k.lag2].includes(meg));
    toast(min ? `Runde ${n.runde} har startet – du spiller på bane ${min.bane}` : `Runde ${n.runde} har startet – du har pause`);
    vibrer();
    return;
  }
  for (const [kid, bane] of n.baner) {
    if (f.baner.get(kid) !== bane) {
      toast(`Kampen din er satt på bane ${bane} – nå`);
      vibrer();
      return;
    }
  }
}

/** Starter varslene (kalles én gang fra app.js). */
export function startVarsler() {
  abonner(() => sjekk());
}
