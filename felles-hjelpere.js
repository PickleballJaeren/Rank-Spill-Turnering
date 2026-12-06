// ════════════════════════════════════════════════════════
// felles-hjelpere.js — små verktøy som brukes overalt
// ════════════════════════════════════════════════════════

/** Gjør tekst trygg å sette inn i HTML. */
export function esc(verdi) {
  return String(verdi ?? '').replace(/[&<>"']/g, t => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[t]
  ));
}

/** «Kari Lunde» → «Kari L.» */
export function kortNavn(navn) {
  const deler = String(navn ?? '').trim().split(/\s+/).filter(Boolean);
  if (deler.length <= 1) return deler[0] ?? '';
  return `${deler[0]} ${deler[deler.length - 1][0]}.`;
}

/** «Kari Lunde» → «KL» */
export function initialer(navn) {
  const deler = String(navn ?? '').trim().split(/\s+/).filter(Boolean);
  return ((deler[0]?.[0] ?? '') + (deler.length > 1 ? deler[deler.length - 1][0] : '')).toUpperCase();
}

const MANEDER = ['januar', 'februar', 'mars', 'april', 'mai', 'juni',
  'juli', 'august', 'september', 'oktober', 'november', 'desember'];

/** «2026-12-05» → «5. desember 2026» */
export function datoTekst(iso) {
  if (!iso) return '';
  const [a, m, d] = String(iso).split('-').map(Number);
  if (!a || !m || !d) return String(iso);
  return `${d}. ${MANEDER[m - 1]} ${a}`;
}

/** Dagens dato som «YYYY-MM-DD» (lokal tid). */
export function idag() {
  const n = new Date();
  const p = x => String(x).padStart(2, '0');
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
}

/** Fortegn foran tall: 3 → «+3», −2 → «−2», 0 → «0». */
export function medFortegn(tall, desimaler = 0) {
  const t = Number(tall) || 0;
  const s = Math.abs(t).toFixed(desimaler);
  if (t > 0) return `+${s}`;
  if (t < 0) return `−${s}`;
  return s;
}

/** Bytter æøå og andre aksenter med vanlige bokstaver: «Jæren» → «Jaeren». */
export function utenAksenter(tekst) {
  return String(tekst ?? '')
    .replace(/[æÆ]/g, m => (m === 'æ' ? 'ae' : 'AE'))
    .replace(/[øØ]/g, m => (m === 'ø' ? 'o' : 'O'))
    .replace(/[åÅ]/g, m => (m === 'å' ? 'a' : 'A'))
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Id til en klubb ut fra navnet: «Jæren Pickleball» → «jaeren-pickleball». */
export function klubbIdFraNavn(navn) {
  return utenAksenter(navn).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'klubb';
}

/** Kort merke til en klubb: «Jæren Pickleball» → «JP», «Bryne» → «BR». */
export function klubbKort(navn) {
  const ord = utenAksenter(navn).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!ord.length) return '?';
  if (ord.length === 1) return ord[0].slice(0, 2);
  return ord.slice(0, 3).map(o => o[0]).join('');
}

// Tegn som ikke kan forveksles (ingen O/0, I/1, L)
const KODE_TEGN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Turneringskode: første ord i klubbnavnet (inntil 4 bokstaver) + 3 tilfeldige tegn.
 * «Jæren Pickleball» → «JAER-K7P»
 */
export function lagTurneringskode(klubbNavn, rng = Math.random) {
  const forste = utenAksenter(klubbNavn).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)[0] ?? 'RP';
  let hale = '';
  for (let i = 0; i < 3; i++) hale += KODE_TEGN[Math.floor(rng() * KODE_TEGN.length)];
  return `${forste.slice(0, 4)}-${hale}`;
}

/**
 * Kobler klikk og endringer i et område til funksjoner.
 *   <button data-h="lagre" data-id="x">  → handlinger.lagre(el, hendelse)
 *   <input data-endre="navn">            → handlinger.navn(el, hendelse)  (ved input/change)
 */
export function kobleHandlinger(rot, handlinger) {
  rot.addEventListener('click', e => {
    const el = e.target.closest('[data-h]');
    if (!el || !rot.contains(el)) return;
    const f = handlinger[el.dataset.h];
    if (f) { e.preventDefault(); f(el, e); }
  });
  const vedEndring = e => {
    const el = e.target.closest('[data-endre]');
    if (!el || !rot.contains(el)) return;
    const f = handlinger[el.dataset.endre];
    if (f) f(el, e);
  };
  rot.addEventListener('input', vedEndring);
  rot.addEventListener('change', vedEndring);
}

/** Inline SVG-ikoner (strek), samme stil som bunnmenyen. */
export const IKON = {
  hjem: '<path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  kamper: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M12 3v18"/>',
  tabell: '<path d="M6 20V12M12 20V4M18 20v-9M3 20h18"/>',
  arkiv: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
  tannhjul: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  klokke: '<circle cx="12" cy="12" r="10"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  advarsel: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>',
  hake: '<polyline points="20 6 9 17 4 12"/>',
  pil: '<polyline points="9 18 15 12 9 6"/>',
  pilOpp: '<polyline points="18 15 12 9 6 15"/>',
  pilNed: '<polyline points="6 9 12 15 18 9"/>',
  blyant: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  personer: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/>',
  neste: '<polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>',
  lodd: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/><circle cx="8.5" cy="15.5" r="1"/>',
  logUt: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  soppel: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>',
  las: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v7M14 20h3"/>',
  sok: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  tilbake: '<polyline points="15 18 9 12 15 6"/>',
  pluss: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
};

/** Ferdig <svg> for et ikon. */
export function ikon(navn, str = 20, ekstra = '') {
  return `<svg aria-hidden="true" width="${str}" height="${str}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${ekstra}>${IKON[navn] ?? ''}</svg>`;
}
