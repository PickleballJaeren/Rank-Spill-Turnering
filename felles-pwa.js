// ════════════════════════════════════════════════════════
// felles-pwa.js — app på hjemskjermen, offline og nye versjoner
// ════════════════════════════════════════════════════════

/** Registrerer service worker og viser «Ny versjon» når en oppdatering er klar. */
export function startPwa() {
  // Offline-banner
  const offline = document.getElementById('offline-banner');
  const vis = () => offline?.classList.add('vis');
  const skjul = () => offline?.classList.remove('vis');
  window.addEventListener('offline', vis);
  window.addEventListener('online', skjul);
  if (!navigator.onLine) vis();

  if (!('serviceWorker' in navigator)) return;
  const banner = document.getElementById('oppdatering-banner');
  const haddeKontroller = !!navigator.serviceWorker.controller;
  let laster = false;

  navigator.serviceWorker.register('./sw.js').then(reg => {
    // Storskjermen har ingen som kan trykke: ta i bruk ny versjon med en gang
    const visBanner = () => {
      if (document.body.classList.contains('storskjerm')) reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
      else banner?.classList.add('vis');
    };
    if (reg.waiting && navigator.serviceWorker.controller) visBanner();
    reg.addEventListener('updatefound', () => {
      const ny = reg.installing;
      ny?.addEventListener('statechange', () => {
        if (ny.state === 'installed' && navigator.serviceWorker.controller) visBanner();
      });
    });
    banner?.querySelector('button')?.addEventListener('click', () => {
      reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
    });
    // Se etter ny versjon når appen åpnes igjen
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(e => console.warn('[pwa] Service worker feilet:', e));

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (laster || !haddeKontroller) return;
    laster = true;
    location.reload();
  });
}
