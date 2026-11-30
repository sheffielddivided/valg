// Generelle mandatfordelingsmetoder og mål på proporsjonalitet.
// Brukes både i nettleseren og i Node-testene (ren ES-modul uten avhengigheter).

/** Divisor for list som allerede har `k` mandater. */
export function divisor(k, { method = "sainte-lague", firstDivisor = 1 } = {}) {
  if (method === "dhondt") return k + 1;
  if (k === 0) return firstDivisor;
  return 2 * k + 1;
}

/**
 * Høyeste gjennomsnitts metode (d'Hondt / Sainte-Laguë / modifisert Sainte-Laguë).
 * @param {Record<string, number>} votes  liste -> stemmer
 * @param {number} seats  antall mandater som skal fordeles
 * @returns {Record<string, number>} liste -> mandater
 */
export function highestAverages(votes, seats, opts = {}) {
  const lists = Object.keys(votes).filter((k) => votes[k] > 0);
  const won = Object.fromEntries(lists.map((k) => [k, 0]));
  if (!lists.length) return won;
  for (let s = 0; s < seats; s++) {
    let best = null;
    let bestQ = -1;
    for (const k of lists) {
      const q = votes[k] / divisor(won[k], opts);
      // Uavgjort: flest stemmer vinner (deterministisk, ikke loddtrekning).
      if (q > bestQ || (q === bestQ && votes[k] > votes[best])) {
        best = k;
        bestQ = q;
      }
    }
    won[best] += 1;
  }
  return won;
}

/** Fordel `seats` på enheter etter vekt (ren Sainte-Laguë, brukes til distriktsfordeling). */
export function apportion(weights, seats, minEach = 0) {
  const keys = Object.keys(weights);
  const out = Object.fromEntries(keys.map((k) => [k, minEach]));
  let left = seats - minEach * keys.length;
  while (left-- > 0) {
    let best = null;
    let bestQ = -1;
    for (const k of keys) {
      const q = weights[k] / (2 * out[k] + 1);
      if (q > bestQ) { best = k; bestQ = q; }
    }
    out[best] += 1;
  }
  return out;
}

function shares(obj) {
  const tot = Object.values(obj).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v / tot]));
}

/**
 * Gallaghers indeks (least squares) i prosentpoeng.
 * √(½ Σ (v_i − s_i)²) der v og s er stemme- og mandatandel i prosent.
 */
export function gallagher(votes, seats) {
  const v = shares(votes);
  const s = shares(seats);
  const keys = new Set([...Object.keys(v), ...Object.keys(s)]);
  let sum = 0;
  for (const k of keys) sum += ((v[k] || 0) * 100 - (s[k] || 0) * 100) ** 2;
  return Math.sqrt(sum / 2);
}

/** Loosemore–Hanby-indeks: ½ Σ |v_i − s_i| i prosentpoeng. */
export function loosemoreHanby(votes, seats) {
  const v = shares(votes);
  const s = shares(seats);
  const keys = new Set([...Object.keys(v), ...Object.keys(s)]);
  let sum = 0;
  for (const k of keys) sum += Math.abs((v[k] || 0) - (s[k] || 0)) * 100;
  return sum / 2;
}
