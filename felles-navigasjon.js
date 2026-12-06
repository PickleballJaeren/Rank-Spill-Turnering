// ════════════════════════════════════════════════════════
// felles-navigasjon.js — bytte mellom skjermer
//
// Hver skjerm registreres med:
//   registrerSkjerm('tabell', { tegn(params), oppdater?() , meny: 'tabell' })
//   tegn      tegner skjermen (kalles når den vises)
//   oppdater  kalles når data endres mens skjermen vises (standard: tegn)
//   live      false = ikke tegn på nytt automatisk (skjemaer)
//   meny      hvilken knapp i bunnmenyen som lyser (null = skjul bunnmenyen)
// ════════════════════════════════════════════════════════

const skjermer = new Map();
const historikk = [];
let aktiv = null;
let aktiveParams = {};

export function registrerSkjerm(navn, modul) {
  skjermer.set(navn, modul);
}

export function aktivSkjerm() {
  return aktiv;
}

export function aktiveParametre() {
  return aktiveParams;
}

/** Viser en skjerm. tilbake=true betyr at den ikke legges i historikken. */
export function naviger(navn, params = {}, { tilbake = false } = {}) {
  const modul = skjermer.get(navn);
  if (!modul) return;
  if (aktiv && !tilbake && aktiv !== navn) historikk.push({ navn: aktiv, params: aktiveParams });
  if (historikk.length > 30) historikk.shift();

  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === `skjerm-${navn}`));
  aktiv = navn;
  aktiveParams = params;
  document.body.classList.toggle('uten-meny', modul.meny === null);
  oppdaterMeny(modul.meny ?? navn);
  window.scrollTo(0, 0);
  try { modul.tegn(params); } catch (e) { console.error(`[skjerm ${navn}]`, e); }
}

/** Går tilbake til forrige skjerm (eller hjem). */
export function tilbake() {
  const forrige = historikk.pop();
  if (forrige) naviger(forrige.navn, forrige.params, { tilbake: true });
  else naviger('klubb', {}, { tilbake: true });
}

/** Tegner aktiv skjerm på nytt når data har endret seg. */
export function oppdaterAktiv() {
  if (!aktiv) return;
  const modul = skjermer.get(aktiv);
  if (!modul || modul.live === false) return;
  try {
    if (modul.oppdater) modul.oppdater(aktiveParams);
    else modul.tegn(aktiveParams);
  } catch (e) { console.error(`[skjerm ${aktiv}]`, e); }
}

function oppdaterMeny(menyNavn) {
  document.querySelectorAll('.bunn-nav [data-meny]').forEach(k => {
    const pa = k.dataset.meny === menyNavn;
    k.classList.toggle('aktiv', pa);
    if (pa) k.setAttribute('aria-current', 'page'); else k.removeAttribute('aria-current');
  });
}
