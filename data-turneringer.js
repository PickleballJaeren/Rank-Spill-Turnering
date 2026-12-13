// ════════════════════════════════════════════════════════
// data-turneringer.js — turneringer i databasen
//
// turneringer/{id}
//   klubbId, kode (f.eks. «JAER-K7P», står i QR-lenken)
//   navn, dato, opprettet, fase ('kvalifisering' | 'nivaa' | 'gruppespill' | 'sluttspill' | 'ferdig')
//   innstillinger: { baner, runder, nivaa1, kvalFormat, gruppeFormat, sluttFormat, utenfra }
//   gruppeRunde: { 1: 3, 2: 4, … }  runden hver kvalifiseringsgruppe er på
//   aktivRunde (laveste av dem; eldre turneringer har bare denne), snitt, lodd: { id: tall }
//   innstillinger.autoRunde / autoBaner: neste runde og ledige baner starter av seg selv
//   metoder: { 1, 2 }, lagForslag, lagUtkast           (nivåinndeling)
//   sluttspill: { 1: { modus }, 2: { modus } }          (når sluttspillet er startet)
//   resultat: { 1: [{ plass, navn }], 2: [...] }       (når turneringen er ferdig)
// ════════════════════════════════════════════════════════

import {
  db, collection, doc, getDocs, getDoc, updateDoc, deleteDoc, onSnapshot, query, where, runTransaction,
  serverTimestamp, medId, SAMLING, skrivIBolker,
} from './data-firebase.js';

const turneringerRef = () => collection(db, SAMLING.TURNERINGER);

/** Tidspunktet en turnering ble opprettet, i millisekunder (nylig opprettet = nå). */
function opprettetMs(t) {
  const o = t.opprettet;
  if (typeof o === 'number') return o;
  return o?.toMillis?.() ?? Date.now();
}

/** Nyeste først. */
export function sorterNyesteForst(liste) {
  return [...liste].sort((a, b) => opprettetMs(b) - opprettetMs(a));
}

/**
 * Lytter på alle turneringene til én klubb (nyeste først).
 * Sorteres i appen, så databasen ikke trenger en egen indeks.
 */
export function lyttTurneringer(klubbId, kallTilbake, feil) {
  return onSnapshot(
    query(turneringerRef(), where('klubbId', '==', klubbId)),
    snap => kallTilbake(sorterNyesteForst(snap.docs.map(medId))),
    e => feil?.(e),
  );
}

/** Turneringer som pågår, i alle klubber (til klubblisten). */
export async function hentAktiveTurneringer() {
  const snap = await getDocs(query(turneringerRef(), where('fase', 'in', ['kvalifisering', 'nivaa', 'gruppespill', 'sluttspill'])));
  return snap.docs.map(medId);
}

/** Finner en turnering ut fra koden (f.eks. fra QR-lenken). → turnering | null */
export async function finnTurneringMedKode(kode) {
  const k = String(kode ?? '').trim().toUpperCase();
  if (!k) return null;
  const snap = await getDocs(query(turneringerRef(), where('kode', '==', k)));
  return snap.docs.length ? medId(snap.docs[0]) : null;
}

/** Turneringer fra før klubbene fantes (uten klubbId). */
export async function hentTurneringerUtenKlubb() {
  const snap = await getDocs(turneringerRef());
  return sorterNyesteForst(snap.docs.map(medId).filter(t => !t.klubbId));
}

/**
 * Knytter turneringer til en klubb. Turneringer uten kode får en.
 *   turneringer: [{ id, kode? }]
 *   lagKode:     () => Promise<kode> (ny, ledig kode)
 */
export async function flyttTilKlubb(turneringer, klubbId, lagKode) {
  const ops = [];
  for (const t of turneringer) {
    const data = { klubbId };
    if (!t.kode) data.kode = await lagKode();
    ops.push(b => b.update(doc(db, SAMLING.TURNERINGER, t.id), data));
  }
  await skrivIBolker(ops);
}

export async function hentTurnering(id) {
  const snap = await getDoc(doc(db, SAMLING.TURNERINGER, id));
  return snap.exists() ? medId(snap) : null;
}

/** Oppdaterer felter på en turnering. */
export function oppdaterTurnering(id, data) {
  return updateDoc(doc(db, SAMLING.TURNERINGER, id), data);
}

/**
 * Flytter én kvalifiseringsgruppe fra runde «fra» til neste runde.
 * Gjøres bare hvis gruppen fortsatt står på «fra», så to telefoner som gjør
 * det samtidig ikke hopper over en runde.
 *   grupper: antall kvalifiseringsgrupper
 * → true hvis runden ble startet
 */
export function flyttGruppeRunde(tid, gruppe, fra, grupper) {
  const ref = doc(db, SAMLING.TURNERINGER, tid);
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return false;
    const t = snap.data();
    const runder = { ...(t.gruppeRunde ?? {}) };
    for (let g = 1; g <= grupper; g++) if (runder[g] === undefined) runder[g] = t.aktivRunde ?? 1;
    if (runder[gruppe] !== fra) return false;
    runder[gruppe] = fra + 1;
    tx.update(ref, { gruppeRunde: runder, aktivRunde: Math.min(...Object.values(runder)) });
    return true;
  });
}

/**
 * Skriver bare hvis turneringen fortsatt står slik vi tror – i én transaksjon.
 * Hindrer at to admin-telefoner gjør det samme to ganger, og at et nytt
 * kampoppsett bygger på en runde som allerede er passert.
 *   lagOps(turneringsdata) → [operasjoner] som skal skrives, eller null for å la være.
 *   Kaster lagOps en feil, avbrytes alt og feilen sendes videre.
 *   Operasjonene har samme form som i skrivIBolker (b => b.set(…)), maks ca. 450.
 * Krever nett (transaksjoner kan ikke ligge i kø).
 * → true hvis det ble skrevet, false hvis lagOps ga null
 */
export function skrivHvis(tid, lagOps) {
  const tRef = doc(db, SAMLING.TURNERINGER, tid);
  return runTransaction(db, async tx => {
    const snap = await tx.get(tRef);
    if (!snap.exists()) throw new Error('Fant ikke turneringen.');
    const ops = lagOps(snap.data());
    if (!ops) return false;
    for (const op of ops) op(tx);
    return true;
  });
}

/** Samme oppdatering som én operasjon i en batch (sammen med kamper/lag). */
export function turneringOp(id, data) {
  return b => b.update(doc(db, SAMLING.TURNERINGER, id), data);
}

/** Ny spiller som én operasjon i en batch. */
export function nySpillerOp(ref, data) {
  return b => b.set(ref, data);
}

/**
 * Oppretter en turnering med spillere og hele kampoppsettet i én operasjon.
 *   data:         feltene for turneringen
 *   spillerNavn:  ['Kari Lunde', …]
 *   kvalGrupper:  gruppe (1, 2, …) for hver spiller i samme rekkefølge, eller null
 *   utenfraNavn:  ['Eirik Sand', 'Marte Lie'] eller null
 *   lagProgram:   funksjon (spillerIds) → runder (fra regel-kvalifisering)
 * → id for den nye turneringen
 */
export async function opprettTurnering({ data, spillerNavn, kvalGrupper = null, utenfraNavn, lagProgram }) {
  const tRef = doc(turneringerRef());
  const spillerRefs = spillerNavn.map(() => doc(collection(tRef, SAMLING.SPILLERE)));
  const utenfraRefs = (utenfraNavn ?? []).map(() => doc(collection(tRef, SAMLING.SPILLERE)));
  const ids = spillerRefs.map(r => r.id);
  const runder = lagProgram(ids);

  const innstillinger = { ...data.innstillinger };
  if (utenfraRefs.length === 2) {
    innstillinger.utenfra = { ...innstillinger.utenfra, spillere: utenfraRefs.map(r => r.id) };
  }

  const ops = [];
  ops.push(b => b.set(tRef, {
    ...data,
    innstillinger,
    fase: 'kvalifisering',
    aktivRunde: 1,
    gruppeRunde: Object.fromEntries(Array.from({ length: innstillinger.kvalGrupper ?? 0 }, (_, i) => [i + 1, 1])),
    lodd: {},
    opprettet: serverTimestamp(),
  }));
  spillerNavn.forEach((navn, i) => ops.push(b => b.set(spillerRefs[i], { navn, status: 'aktiv', utenfra: false, rekkefolge: i, kvalGruppe: kvalGrupper?.[i] ?? null })));
  (utenfraNavn ?? []).forEach((navn, i) => ops.push(b => b.set(utenfraRefs[i], { navn, status: 'aktiv', utenfra: true, rekkefolge: 1000 + i })));
  for (const r of runder) {
    for (const k of r.kamper) {
      const kRef = doc(collection(tRef, SAMLING.KAMPER));
      ops.push(b => b.set(kRef, {
        fase: 'kval', runde: r.runde, bane: k.bane, kvalGruppe: k.gruppe ?? null, lag1: k.lag1, lag2: k.lag2,
        status: 'planlagt', resultat: null, forslag: [],
      }));
    }
  }
  await skrivIBolker(ops);
  return tRef.id;
}

/**
 * Sletter en turnering for godt, med spillere, kamper, lag og banelåser.
 * (Firestore sletter ikke undersamlinger av seg selv.)
 *
 * Reglene i databasen tillater bare sletting av en turnering som først er
 * merket med slettes: true. Det hindrer sletting ved et uhell.
 * Hvert dokument slettes for seg fordi reglene sjekker merket på turneringen.
 * Stopper det underveis, fullføres slettingen neste gang man prøver.
 */
export async function slettTurnering(tid) {
  const tRef = doc(db, SAMLING.TURNERINGER, tid);
  await updateDoc(tRef, { slettes: true });
  const refs = [];
  for (const navn of [SAMLING.SPILLERE, SAMLING.KAMPER, SAMLING.LAG, SAMLING.BANER]) {
    const snap = await getDocs(collection(tRef, navn));
    refs.push(...snap.docs.map(d => d.ref));
  }
  for (let i = 0; i < refs.length; i += 25) {
    await Promise.all(refs.slice(i, i + 25).map(r => deleteDoc(r)));
  }
  await deleteDoc(tRef); // turneringen sist
}
