// ════════════════════════════════════════════════════════
// regel-gruppespill.js — alle mot alle i en gruppe
// ════════════════════════════════════════════════════════

/**
 * Lager kamprekkefølge der alle møter alle én gang (rundmetoden),
 * slik at ingen lag spiller to kamper rett etter hverandre når det kan unngås.
 *   lagIds: [id, id, …]
 * → [{ runde, lag1Id, lag2Id }]
 */
export function alleMotAlle(lagIds) {
  const liste = [...lagIds];
  if (liste.length < 2) return [];
  if (liste.length % 2) liste.push(null); // fridag
  const n = liste.length;
  const kamper = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = liste[i], b = liste[n - 1 - i];
      if (a !== null && b !== null) kamper.push({ runde: r + 1, lag1Id: a, lag2Id: b });
    }
    // roter alle unntatt den første
    liste.splice(1, 0, liste.pop());
  }
  return kamper;
}

/** Antall kamper i en gruppe med n lag. */
export function antallKamper(n) {
  return (n * (n - 1)) / 2;
}
