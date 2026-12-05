// ════════════════════════════════════════════════════════
// app.js — starter appen og kobler alt sammen
// ════════════════════════════════════════════════════════

import { db, oppstartFeil } from './data-firebase.js';
import { lyttTurneringer } from './data-turneringer.js';
import { lyttSpillere } from './data-spillere.js';
import { lyttKamper } from './data-kamper.js';
import { lyttLag } from './data-lag.js';
import { tilstand, sett, abonner } from './tilstand.js';
import { naviger, oppdaterAktiv } from './felles-navigasjon.js';
import { vedAdminEndring } from './felles-admin.js';
import { startPwa } from './felles-pwa.js';
import { visFeil } from './felles-meldinger.js';

// Skjermene registrerer seg selv når de lastes
import { kampSkjerm } from './skjerm-hjem.js';
import './skjerm-ny-turnering.js';
import './skjerm-kvalifisering.js';
import './skjerm-registrer.js';
import './skjerm-tabell.js';
import './skjerm-admin.js';
import './skjerm-nivaa.js';
import './skjerm-gruppespill.js';
import './skjerm-sluttspill.js';
import './skjerm-arkiv.js';

// ── Tegn på nytt når data endres (samlet, maks én gang per bilde) ──
let planlagt = false;
abonner(() => {
  if (planlagt) return;
  planlagt = true;
  requestAnimationFrame(() => { planlagt = false; oppdaterAktiv(); });
});
vedAdminEndring(() => oppdaterAktiv());

// Et resultat som lå i kø (uten nett) ble avvist av databasen da det ble sendt
window.addEventListener('rp-skrivefeil', e => visFeil(e.detail, 'Et resultat ble ikke lagret'));

// ── Lyttere på aktiv turnering ──
let aktivId = null;
let stoppere = [];

function stoppLyttere() {
  stoppere.forEach(f => { try { f(); } catch { /* allerede stoppet */ } });
  stoppere = [];
}

function startLyttere(tid) {
  stoppLyttere();
  const feil = e => { console.error(e); sett({ feil: e?.message ?? String(e) }); };
  stoppere.push(lyttSpillere(tid, spillere => sett({ spillere }), feil));
  stoppere.push(lyttKamper(tid, kamper => sett({ kamper }), feil));
  stoppere.push(lyttLag(tid, lag => sett({ lag }), feil));
}

function vedTurneringer(liste) {
  const aktiv = liste.find(t => t.fase !== 'ferdig') ?? null;
  if ((aktiv?.id ?? null) !== aktivId) {
    aktivId = aktiv?.id ?? null;
    sett({ spillere: [], kamper: [], lag: [] });
    if (aktivId) startLyttere(aktivId); else stoppLyttere();
  }
  sett({ turneringer: liste, turnering: aktiv, lastet: true, feil: null });
}

// ── Bunnmenyen ──
document.querySelector('.bunn-nav')?.addEventListener('click', e => {
  const k = e.target.closest('[data-meny]');
  if (!k) return;
  const m = k.dataset.meny;
  if (m === 'kamper') naviger(kampSkjerm(tilstand().turnering?.fase));
  else naviger(m);
});

// ── Start ──
naviger('hjem');
startPwa();

if (!db) {
  sett({ lastet: true, feil: `Firebase starter ikke (${oppstartFeil?.message ?? 'ukjent feil'}).` });
} else {
  lyttTurneringer(vedTurneringer, e => {
    console.error(e);
    const tekst = e?.code === 'permission-denied'
      ? 'Databasen avviser tilgang. Lim inn reglene fra firestore.rules i Firebase Console.'
      : (e?.message ?? String(e));
    sett({ lastet: true, feil: tekst });
  });
}
