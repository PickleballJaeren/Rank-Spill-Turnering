// ════════════════════════════════════════════════════════
// felles-deling.js — dele en lenke med QR-kode (turnering eller klubb)
// ════════════════════════════════════════════════════════

import { apneArk, toast } from './felles-meldinger.js';
import { esc } from './felles-hjelpere.js';

const QR_BIBLIOTEK = './qrcode.min.js'; // ligger i appen, virker også uten nett
let lasterQr = null;

/** Henter QR-biblioteket første gang det trengs. */
function hentQr() {
  if (window.QRCode) return Promise.resolve(window.QRCode);
  if (!lasterQr) {
    lasterQr = new Promise((ok, feil) => {
      const s = document.createElement('script');
      s.src = QR_BIBLIOTEK;
      s.onload = () => (window.QRCode ? ok(window.QRCode) : feil(new Error('QR mangler')));
      s.onerror = () => { lasterQr = null; feil(new Error('Kunne ikke hente QR-biblioteket')); };
      document.head.appendChild(s);
    });
  }
  return lasterQr;
}

/** Tegner en QR-kode i et element (brukes også på storskjermen). */
export async function tegnQr(el, url, str = 220) {
  const QRCode = await hentQr();
  if (!el) return;
  el.innerHTML = '';
  new QRCode(el, { text: url, width: str, height: str, colorDark: '#050f1f', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
}

async function kopier(tekst) {
  try {
    await navigator.clipboard.writeText(tekst);
    toast('Lenke kopiert');
  } catch {
    toast('Kunne ikke kopiere – merk lenken og kopier manuelt', 'advarsel');
  }
}

/**
 * Viser QR-kode og lenke.
 *   url:   lenken som skal deles
 *   tittel, tekst: overskrift og forklaring
 *   kode:  turneringskoden, vises stort under QR-koden (valgfritt)
 */
export function visDeling({ url, tittel = 'Del', tekst = '', kode = null }) {
  const ark = apneArk({
    innhold: `
      <h2 class="modal-tittel">${esc(tittel)}</h2>
      ${tekst ? `<div class="modal-tekst">${tekst}</div>` : ''}
      <div class="qr-ramme"><div id="qr-kode" class="qr-kode" role="img" aria-label="QR-kode til appen"><div class="laster"><div class="laster-snurr"></div></div></div></div>
      ${kode ? `<div class="kode-stor" aria-label="Turneringskode">${esc(kode)}</div>` : ''}
      <div class="lenke-boks">${esc(url)}</div>
      <div class="modal-knapper">
        <button type="button" class="knapp knapp-omriss" data-h="kopier">Kopier lenke</button>
        ${navigator.share ? '<button type="button" class="knapp knapp-gronn" data-h="del">Del …</button>' : ''}
      </div>
      <button type="button" class="knapp knapp-omriss" data-h="lukk" style="margin-top:10px">Lukk</button>`,
    handlinger: {
      kopier: () => kopier(url),
      del: () => navigator.share({ title: 'Rank & Play', text: tittel, url }).catch(() => {}),
    },
  });
  hentQr()
    .then(QRCode => {
      const el = ark.el.querySelector('#qr-kode');
      if (!el) return;
      el.innerHTML = '';
      new QRCode(el, { text: url, width: 220, height: 220, colorDark: '#050f1f', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    })
    .catch(() => {
      const el = ark.el.querySelector('#qr-kode');
      if (el) el.innerHTML = '<div class="hjelp sentrert" style="padding:20px">QR-koden kunne ikke lages. Del lenken i stedet.</div>';
    });
}
