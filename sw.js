// ════════════════════════════════════════════════════════
// sw.js — service worker: app på hjemskjermen og offline
//
// Henter alltid nyeste filer når nettet er der (nettverk først),
// og bruker lagret kopi når man er offline.
// Øk VERSJON når du legger ut en ny versjon, så får brukerne
// beskjeden «Ny versjon tilgjengelig».
// ════════════════════════════════════════════════════════

const VERSJON = 'rank-og-spill-v4';

const FILER = [
  './', './index.html', './manifest.json',
  './stil-base.css', './stil-komponenter.css', './stil-skjermer.css',
  './app.js', './config.js', './tilstand.js', './utregning.js', './drift-turnering.js',
  './data-firebase.js', './data-turneringer.js', './data-spillere.js', './data-kamper.js', './data-lag.js',
  './felles-hjelpere.js', './felles-meldinger.js', './felles-admin.js', './felles-navigasjon.js',
  './felles-poengvelger.js', './felles-pwa.js', './felles-visning.js', './felles-deling.js', './qrcode.min.js',
  './regel-tilfeldig.js', './regel-kampformat.js', './regel-kvalifisering.js', './regel-rangering.js',
  './regel-nivaa.js', './regel-lag.js', './regel-gruppespill.js', './regel-sluttspill.js',
  './skjerm-hjem.js', './skjerm-ny-turnering.js', './skjerm-kvalifisering.js', './skjerm-registrer.js',
  './skjerm-tabell.js', './skjerm-admin.js', './skjerm-nivaa.js', './skjerm-gruppespill.js',
  './skjerm-sluttspill.js', './skjerm-arkiv.js',
  './logo.svg', './ikon-192.png', './ikon-512.png', './apple-touch-icon.png', './favicon-32.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSJON).then(c => c.addAll(FILER)).catch(() => {}));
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
  if (url.origin !== self.location.origin) return; // Firebase, fonter o.l. håndteres av nettleseren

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
