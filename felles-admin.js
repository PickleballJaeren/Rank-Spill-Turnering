// ════════════════════════════════════════════════════════
// felles-admin.js — admin-tilgang med PIN
//
// Hver klubb har sin egen PIN (lagret som en hash på klubben).
// Klubb-PIN gir admin i den klubben. Drifts-PIN (config.js) gir admin
// i alle klubber, og trengs for å opprette nye klubber.
// PIN-en hindrer feiltrykk. Den er ikke ment som sikkerhet.
// ════════════════════════════════════════════════════════

import { DRIFT_PIN, ADMIN_TIMER } from './config.js';
import { apneArk } from './felles-meldinger.js';
import { tilstand } from './tilstand.js';

const DRIFT = 'rp_drift_til';
const klubbNokkel = kid => `rp_admin_${kid}`;
const lyttere = new Set();

const gyldigTil = n => { try { return Number(localStorage.getItem(n) ?? 0) > Date.now(); } catch { return false; } };
const settTil = (n, pa) => {
  try {
    if (pa) localStorage.setItem(n, String(Date.now() + ADMIN_TIMER * 3600 * 1000));
    else localStorage.removeItem(n);
  } catch { /* privat modus */ }
};
const varsle = () => { for (const f of lyttere) f(erAdmin()); };

/** Er man logget inn med drifts-PIN? */
export function erDrift() {
  return gyldigTil(DRIFT);
}

/** Er man admin i valgt klubb (eller drift)? */
export function erAdmin() {
  if (erDrift()) return true;
  const kid = tilstand().klubb?.id;
  return !!kid && gyldigTil(klubbNokkel(kid));
}

/** Kalles når admin-status endres. */
export function vedAdminEndring(f) {
  lyttere.add(f);
  return () => lyttere.delete(f);
}

/** Logger ut av admin (både klubb og drift). */
export function loggUtAdmin() {
  settTil(DRIFT, false);
  const kid = tilstand().klubb?.id;
  if (kid) settTil(klubbNokkel(kid), false);
  varsle();
}

/** SHA-256 av klubb og PIN, som hex. Lagres på klubben i stedet for selve PIN-en. */
export async function pinHash(klubbId, pin) {
  if (!globalThis.crypto?.subtle) return null; // bare på https eller localhost
  const data = new TextEncoder().encode(`rank-og-spill:${klubbId}:${pin}`);
  const h = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Viser PIN-feltet. sjekk(pin) → Promise<boolean> avgjør om PIN-en er riktig.
 * → Promise<boolean>
 */
function sporOmPin(tittel, tekst, sjekk) {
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
      f.addEventListener('input', async () => {
        f.value = f.value.replace(/\D/g, '').slice(-1);
        if (f.value && i < 3) felt[i + 1].focus();
        const pin = felt.map(x => x.value).join('');
        if (pin.length !== 4) return;
        if (await sjekk(pin)) {
          ferdig = true;
          ark.lukk();
          varsle();
          svar(true);
        } else {
          feilEl.textContent = 'Feil PIN-kode';
          felt.forEach(x => { x.value = ''; });
          felt[0].focus();
        }
      });
      f.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !f.value && i > 0) felt[i - 1].focus();
      });
    });
  });
}

/**
 * Krever admin i valgt klubb. Viser PIN-feltet hvis man ikke allerede er admin.
 * Klubbens PIN eller drifts-PIN godtas.
 * → Promise<boolean>
 */
export function krevAdmin(tittel = 'Admin', tekst = null) {
  if (erAdmin()) return Promise.resolve(true);
  const klubb = tilstand().klubb;
  return sporOmPin(tittel, tekst ?? (klubb ? `Skriv inn PIN-koden til ${klubb.navn}.` : 'Skriv inn PIN-koden.'), async pin => {
    if (pin === DRIFT_PIN) { settTil(DRIFT, true); return true; }
    if (klubb?.pinHash && (await pinHash(klubb.id, pin)) === klubb.pinHash) { settTil(klubbNokkel(klubb.id), true); return true; }
    return false;
  });
}

/** Krever drifts-PIN (for å opprette klubber). → Promise<boolean> */
export function krevDrift(tittel = 'Drift', tekst = 'Skriv inn drifts-PIN-en.') {
  if (erDrift()) return Promise.resolve(true);
  return sporOmPin(tittel, tekst, async pin => {
    if (pin !== DRIFT_PIN) return false;
    settTil(DRIFT, true);
    return true;
  });
}
