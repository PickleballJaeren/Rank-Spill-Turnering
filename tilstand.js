// ════════════════════════════════════════════════════════
// tilstand.js — det appen vet akkurat nå
// Én felles kilde for data fra databasen. Skjermene leser herfra og
// tegnes på nytt når noe endres.
// ════════════════════════════════════════════════════════

const data = {
  klubber: [],       // alle klubbene (sortert på navn)
  klubb: null,       // valgt klubb
  turneringer: [],   // turneringene til valgt klubb (nyeste først)
  turneringerLastet: false,
  turnering: null,   // valgt turnering (den man følger)
  spillere: [],      // spillere i aktiv turnering
  kamper: [],        // kamper i aktiv turnering
  lag: [],           // lag i aktiv turnering
  lastet: false,     // har vi fått klubblisten fra databasen?
  feil: null,        // tilkoblingsfeil
};

const abonnenter = new Set();

export function tilstand() {
  return data;
}

export function sett(endring) {
  Object.assign(data, endring);
  for (const f of abonnenter) {
    try { f(data); } catch (e) { console.error('[tilstand]', e); }
  }
}

/** Kalles hver gang tilstanden endres. Returnerer en funksjon som stopper lyttingen. */
export function abonner(f) {
  abonnenter.add(f);
  return () => abonnenter.delete(f);
}

// ── Hvem er du? (huskes per turnering på denne enheten) ──

const megNokkel = tid => `rp_meg_${tid}`;

export function megId() {
  const tid = data.turnering?.id;
  if (!tid) return null;
  try { return localStorage.getItem(megNokkel(tid)); } catch { return null; }
}

export function settMeg(spillerId) {
  const tid = data.turnering?.id;
  if (!tid) return;
  try {
    if (spillerId) localStorage.setItem(megNokkel(tid), spillerId);
    else localStorage.removeItem(megNokkel(tid));
  } catch { /* privat modus */ }
  sett({});
}
