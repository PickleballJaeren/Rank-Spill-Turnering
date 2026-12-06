// ════════════════════════════════════════════════════════
// sw.js — service worker: app på hjemskjermen og offline
//
// Appens egne filer: henter nyeste når nettet er der (nettverk først),
// og bruker lagret kopi når man er offline.
// Firebase-biblioteket og skriftene: bruker lagret kopi først
// (adressene har versjonsnummer og endres ikke), så appen starter uten nett.
// Øk VERSJON når du legger ut en ny versjon, så får brukerne
// beskjeden «Ny versjon tilgjengelig».
// ════════════════════════════════════════════════════════

const VERSJON = 'rank-og-spill-v11';

const FILER = [
  './', './index.html', './manifest.json',
  './stil-base.css', './stil-komponenter.css', './stil-skjermer.css', './stil-storskjerm.css',
  './app.js', './config.js', './tilstand.js', './utregning.js', './utregning-storskjerm.js', './drift-turnering.js', './drift-selvgaende.js',
  './data-firebase.js', './data-klubber.js', './data-turneringer.js', './data-spillere.js', './data-kamper.js', './data-lag.js',
  './felles-hjelpere.js', './felles-meldinger.js', './felles-admin.js', './felles-navigasjon.js',
  './felles-poengvelger.js', './felles-pwa.js', './felles-visning.js', './felles-deling.js', './felles-valg.js', './felles-varsel.js', './qrcode.min.js',
  './regel-tilfeldig.js', './regel-kampformat.js', './regel-kvalifisering.js', './regel-rangering.js',
  './regel-nivaa.js', './regel-lag.js', './regel-gruppespill.js', './regel-sluttspill.js',
  './skjerm-velg-klubb.js', './skjerm-klubb.js', './skjerm-hjem.js', './skjerm-ny-turnering.js', './skjerm-kvalifisering.js', './skjerm-registrer.js',
  './skjerm-tabell.js', './skjerm-admin.js', './skjerm-nivaa.js', './skjerm-gruppespill.js',
  './skjerm-sluttspill.js', './skjerm-arkiv.js', './skjerm-storskjerm.js',
  './logo.svg', './ikon-192.png', './ikon-512.png', './ikon-maskable-512.png', './apple-touch-icon.png', './favicon-32.png',
];

const FIREBASE = [
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js',
];

/** Eksterne filer som kan lagres og brukes uten nett. */
function erLagringsbarEkstern(url) {
  return (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))
    || url.hostname === 'fonts.googleapis.com'
    || url.hostname === 'fonts.gstatic.com';
}

self.addEventListener('install', e => {
  // Hver fil for seg: én fil som mangler skal ikke stoppe resten
  e.waitUntil(caches.open(VERSJON).then(c => Promise.allSettled([
    ...FILER.map(f => c.add(f)),
    ...FIREBASE.map(u => fetch(u, { mode: 'cors' }).then(svar => (svar.ok ? c.put(u, svar) : null))),
  ])));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(navn => Promise.all(navn.filter(n => n !== VERSJON).map(n => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Databasen (firestore.googleapis.com) går alltid rett til nettet
    if (!erLagringsbarEkstern(url)) return;
    e.respondWith(
      caches.match(req).then(lagret => lagret || fetch(req).then(svar => {
        if (svar.ok || svar.type === 'opaque') {
          const kopi = svar.clone();
          caches.open(VERSJON).then(c => c.put(req, kopi));
        }
        return svar;
      })),
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then(svar => {
        if (svar.ok) {
          const kopi = svar.clone();
          caches.open(VERSJON).then(c => c.put(req, kopi));
        }
        return svar;
      })
      .catch(() => caches.match(req).then(t => t || caches.match('./index.html'))),
  );
});
