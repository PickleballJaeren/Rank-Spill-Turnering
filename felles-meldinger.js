// ════════════════════════════════════════════════════════
// felles-meldinger.js — toast, bekreftelser og ark (modaler)
// ════════════════════════════════════════════════════════

import { esc, kobleHandlinger } from './felles-hjelpere.js';

let toastTimer = null;

/** Kort melding nederst på skjermen. type: 'ok' | 'feil' | 'advarsel' */
export function toast(tekst, type = 'ok') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = tekst;
  el.className = `toast vis ${type === 'ok' ? '' : type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}

/** Viser feil fra databasen på en forståelig måte. */
export function visFeil(e, hva = 'Noe gikk galt') {
  console.error(hva, e);
  const kode = e?.code ?? '';
  if (kode === 'permission-denied') return toast(`${hva}: ingen tilgang til databasen. Sjekk reglene i Firebase.`, 'feil');
  if (kode === 'unavailable') return toast(`${hva}: ingen kontakt med databasen.`, 'feil');
  toast(`${hva}${e?.message ? ': ' + e.message : ''}`, 'feil');
}

/**
 * Åpner et ark nederst på skjermen.
 *   innhold:    HTML
 *   handlinger: { navn: (el, e) => … } for data-h i innholdet
 * → { el, lukk }
 */
export function apneArk({ innhold, handlinger = {}, vedLukk, klasse = '' }) {
  const rot = document.getElementById('modal-rot');
  const bak = document.createElement('div');
  bak.className = 'modal-bakgrunn';
  bak.innerHTML = `<div class="modal ${klasse}" role="dialog" aria-modal="true">${innhold}</div>`;
  rot.appendChild(bak);
  let lukket = false;
  const lukk = () => {
    if (lukket) return;
    lukket = true;
    bak.remove();
    vedLukk?.();
  };
  bak.addEventListener('click', e => { if (e.target === bak) lukk(); });
  kobleHandlinger(bak, { lukk, ...handlinger });
  return { el: bak, lukk };
}

/**
 * Spør om bekreftelse. → Promise<boolean>
 *   fare: rød knapp for handlinger som ikke kan angres
 */
export function bekreft({ tittel, tekst = '', ok = 'OK', avbryt = 'Avbryt', fare = false }) {
  return new Promise(svar => {
    let besvart = false;
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">${esc(tittel)}</h2>
        ${tekst ? `<div class="modal-tekst">${tekst}</div>` : ''}
        <div class="modal-knapper">
          <button type="button" class="knapp knapp-omriss" data-h="nei">${esc(avbryt)}</button>
          <button type="button" class="knapp ${fare ? 'knapp-fare' : 'knapp-gronn'}" data-h="ja">${esc(ok)}</button>
        </div>`,
      handlinger: {
        ja: () => { besvart = true; ark.lukk(); svar(true); },
        nei: () => { besvart = true; ark.lukk(); svar(false); },
      },
      vedLukk: () => { if (!besvart) svar(false); },
    });
  });
}

/** Velg ett alternativ fra en liste. → Promise<verdi | null> */
export function velg({ tittel, tekst = '', valg }) {
  return new Promise(svar => {
    let besvart = false;
    const ark = apneArk({
      innhold: `
        <h2 class="modal-tittel">${esc(tittel)}</h2>
        ${tekst ? `<div class="modal-tekst">${tekst}</div>` : ''}
        <div class="valg-liste">
          ${valg.map((v, i) => `<button type="button" class="valg-rad" data-h="velg" data-i="${i}">
            <span>${esc(v.tekst)}</span>${v.under ? `<span class="valg-under">${esc(v.under)}</span>` : ''}
          </button>`).join('')}
        </div>
        <button type="button" class="knapp knapp-omriss" data-h="avbryt" style="margin-top:12px">Avbryt</button>`,
      handlinger: {
        velg: el => { besvart = true; ark.lukk(); svar(valg[Number(el.dataset.i)].verdi); },
        avbryt: () => { besvart = true; ark.lukk(); svar(null); },
      },
      vedLukk: () => { if (!besvart) svar(null); },
    });
  });
}
