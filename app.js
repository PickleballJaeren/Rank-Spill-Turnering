// ════════════════════════════════════════════════════════
// app.js — starter appen og kobler alt sammen
// ════════════════════════════════════════════════════════

import { db, oppstartFeil } from './data-firebase.js';
import { tilstand, sett, abonner } from './tilstand.js';
import { naviger, oppdaterAktiv } from './felles-navigasjon.js';
import { vedAdminEndring } from './felles-admin.js';
import { startPwa } from './felles-pwa.js';
import { toast, visFeil } from './felles-meldinger.js';
import { start } from './felles-valg.js';
import { startSelvgaende } from './drift-selvgaende.js';
import { startVarsler } from './felles-varsel.js';

// Skjermene registrerer seg selv når de lastes
import './skjerm-velg-klubb.js';
import './skjerm-klubb.js';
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
import { startStorskjerm } from './skjerm-storskjerm.js';

// ── Tegn på nytt når data endres (samlet, maks én gang per bilde) ──
let planlagt = false;
abonner(() => {
  if (planlagt) return;
  planlagt = true;
  requestAnimationFrame(() => { planlagt = false; oppdaterAktiv(); });
});
vedAdminEndring(() => oppdaterAktiv());

// Neste runde og ledige baner starter av seg selv, og spillerne får beskjed
startSelvgaende();
startVarsler();

// Et resultat som lå i kø (uten nett) ble avvist av databasen da det ble sendt
window.addEventListener('rp-skrivefeil', e => visFeil(e.detail, 'Et resultat ble ikke lagret'));

// ── Bunnmenyen (vises inne i en turnering) ──
document.querySelector('.bunn-nav')?.addEventListener('click', e => {
  const k = e.target.closest('[data-meny]');
  if (!k) return;
  const m = k.dataset.meny;
  const d = tilstand();
  if (m === 'arkiv') return naviger(d.klubb ? 'arkiv' : 'velg-klubb');
  if (!d.turnering) return naviger(d.klubb ? 'klubb' : 'velg-klubb');
  if (m === 'kamper') naviger(kampSkjerm(d.turnering.fase));
  else naviger(m);
});

// ── Start ──
// …/?skjerm=KODE: storskjerm i hallen (ingen meny, ingen trykk)
const storskjerm = new URL(location.href).searchParams.has('skjerm');
if (storskjerm) { startStorskjerm(); naviger('storskjerm'); } else naviger('velg-klubb');
startPwa();

if (!db) {
  sett({ lastet: true, feil: `Firebase starter ikke (${oppstartFeil?.message ?? 'ukjent feil'}).` });
} else {
  start().then(hvor => {
    if (storskjerm) naviger('storskjerm', hvor?.feil ? { feil: hvor.feil } : {});
    else if (hvor === 'turnering') naviger('hjem');
    else if (hvor === 'klubb') naviger('klubb');
    else {
      naviger('velg-klubb');
      if (hvor?.feil) toast(hvor.feil, 'advarsel');
    }
  });
}
