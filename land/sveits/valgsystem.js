// Nationalrat: fordeling av de 200 setene med dagens og andre regler.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };

/** Partistyrken i hele landet: summen av fiktive velgere (partistemmer delt på setene i kantonen). */
export function nationalVotes(byCanton) {
  const v = {};
  for (const d of Object.values(byCanton)) add(v, d.fict);
  return v;
}

/**
 * byCanton: { kode: { votes, fict, seats, tacit? } } for ett år.
 * rules: {
 *   system: "cantons" (dagens: Hagenbach-Bischoff = d'Hondt i hver kanton, men uten listeforbindelser)
 *         | "national" (hele landet som én krets; med Sainte-Laguë er dette partitallene i «dobbelt Pukelsheim»),
 *   method: "dhondt" | "sainte-lague",
 *   threshold: andel av partistyrken i hele landet (0 = ingen, som i dag)
 * }
 * «Andre» (OTH) er mange små lister og får ikke seter. Kantoner med stille valg beholder de faktiske setene.
 */
export function simulate(byCanton, rules) {
  const opt = { method: rules.method || "dhondt", firstDivisor: 1 };
  const nat = nationalVotes(byCanton);
  const tot = sum(nat);
  const ok = (k) => k !== "OTH" && nat[k] / tot >= (rules.threshold || 0);
  const pick = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => ok(k)));
  const out = {};
  if (rules.system === "national") {
    const seats = sum(Object.fromEntries(Object.entries(byCanton).map(([c, d]) => [c, sum(d.seats)])));
    return add(out, highestAverages(pick(nat), seats, opt));
  }
  for (const d of Object.values(byCanton)) {
    if (d.tacit) add(out, d.seats);
    else add(out, highestAverages(pick(d.votes), sum(d.seats), opt));
  }
  return out;
}

/** Seter i kantonen som ikke gikk til listene med flest stemmer etter d'Hondt: hvem vant og tapte på listeforbindelser. */
export function allianceEffect(byCanton) {
  const diff = {};
  for (const d of Object.values(byCanton)) {
    if (d.tacit) continue;
    const r = highestAverages(Object.fromEntries(Object.entries(d.votes).filter(([k]) => k !== "OTH")), sum(d.seats), { method: "dhondt" });
    for (const k of new Set([...Object.keys(r), ...Object.keys(d.seats)])) diff[k] = (diff[k] || 0) + (d.seats[k] || 0) - (r[k] || 0);
  }
  return Object.fromEntries(Object.entries(diff).filter(([, n]) => n));
}
