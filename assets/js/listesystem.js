// Fordelingsmetoder for listevalg i flermannskretser (Polen og Tsjekkia).
// Ren ES-modul uten avhengigheter, brukt både i nettleseren og i Node-testene.
import { highestAverages } from "./valgmetoder.js";
import { hare } from "./blandetsystem.js";

export const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
export const nonzero = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n));

/**
 * Fordel `seats` på stemmene med en av metodene:
 * dhondt, sainte-lague, sl14 (modifisert Sainte-Laguë, første divisor 1,4), hare (største brøk med Hare-kvote).
 */
export function allocate(votes, seats, method = "dhondt") {
  if (!seats) return {};
  if (method === "hare") return nonzero(hare(votes, seats));
  const opt = method === "sl14" ? { method: "sainte-lague", firstDivisor: 1.4 } : method === "sainte-lague" ? { method: "sainte-lague", firstDivisor: 1 } : { method: "dhondt" };
  return nonzero(highestAverages(votes, seats, opt));
}

/** Kvotemetoder med restmandater på et høyere nivå: heltallsdelen av stemmer/kvote, og resten. */
export function quotaSeats(votes, seats, quota) {
  const tot = sum(votes);
  const divisor = quota === "imperiali" ? seats + 2 : quota === "hb" ? seats + 1 : seats;
  const q = tot / divisor;
  const won = {};
  const rest = {};
  for (const [k, v] of Object.entries(votes)) {
    won[k] = q ? Math.floor(v / q) : 0;
    rest[k] = v - won[k] * q;
  }
  return { won: nonzero(won), rest, q };
}

export const METHODS = { dhondt: "d'Hondt", "sainte-lague": "Sainte-Laguë", sl14: "modifisert Sainte-Laguë (1,4)", hare: "Hare (største brøk)" };
