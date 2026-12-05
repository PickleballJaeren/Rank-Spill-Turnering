// ════════════════════════════════════════════════════════
// felles-admin.js — admin-tilgang med PIN
// PIN-en hindrer feiltrykk. Den er ikke ment som sikkerhet.
// ════════════════════════════════════════════════════════

import { ADMIN_PIN, ADMIN_TIMER } from './config.js';
import { apneArk } from './felles-meldinger.js';

const NOKKEL = 'rp_admin_til';
let lyttere = new Set();

export function erAdmin() {
  try {
    const til = Number(localStorage.getItem(NOKKEL) ?? 0);
    return til > Date.now();
  } catch { return false; }
}

function settAdmin(pa) {
  try {
    if (pa) localStorage.setItem(NOKKEL, String(Date.now() + ADMIN_TIMER * 3600 * 1000));
    else localStorage.removeItem(NOKKEL);
  } catch { /* privat modus */ }
  for (const f of lyttere) f(pa);
}

/** Kalles når admin-status endres. */
export function vedAdminEndring(f) {
  lyttere.add(f);
  return () => lyttere.delete(f);
}

export function loggUtAdmin() {
  settAdmin(false);
}

/**
 * Krever admin. Viser PIN-feltet hvis man ikke allerede er admin.
 * → Promise<boolean>
 */
export function krevAdmin(tittel = 'Admin', tekst = 'Skriv inn PIN-koden for å fortsette.') {
  if (erAdmin()) return Promise.resolve(true);
  return new Promise(svar => {
    let ferdig = false;
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">${tittel}</h2>
        <div class="modal-tekst">${tekst}</div>
        <div class="pin-felt">
          ${[0, 1, 2, 3].map(i => `<input class="pin-siffer" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="off" aria-label="Siffer ${i + 1}" data-i="${i}">`).join('')}
        </div>
        <div class="pin-feil" aria-live="polite"></div>
        <div class="modal-knapper"><button type="button" class="knapp knapp-omriss" data-h="avbryt">Avbryt</button></div>`,
      handlinger: { avbryt: () => { ferdig = true; ark.lukk(); svar(false); } },
      vedLukk: () => { if (!ferdig) svar(false); },
    });
    const felt = [...ark.el.querySelectorAll('.pin-siffer')];
    const feilEl = ark.el.querySelector('.pin-feil');
    setTimeout(() => felt[0]?.focus(), 50);
    felt.forEach((f, i) => {
      f.addEventListener('input', () => {
        f.value = f.value.replace(/\D/g, '').slice(-1);
        if (f.value && i < 3) felt[i + 1].focus();
        const pin = felt.map(x => x.value).join('');
        if (pin.length === 4) {
          if (pin === ADMIN_PIN) {
            ferdig = true;
            settAdmin(true);
            ark.lukk();
            svar(true);
          } else {
            feilEl.textContent = 'Feil PIN-kode';
            felt.forEach(x => { x.value = ''; });
            felt[0].focus();
          }
        }
      });
      f.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !f.value && i > 0) felt[i - 1].focus();
      });
    });
  });
}
