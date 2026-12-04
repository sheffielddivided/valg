// Kammeret: fordeling av de 150 setene i valgkretsene (2003–2024) med dagens og andre regler.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const lists = (votes, thr) => { const t = sum(votes); return Object.fromEntries(Object.entries(votes).filter(([k, n]) => k !== "OTH" && t && n / t >= thr)); };

// Regioner: Flandern, Wallonia og Brussel (2003–2010: Brussel-Halle-Vilvoorde).
export const REGION = { ANT: "F", WVL: "F", OVL: "F", LIM: "F", VBR: "F", LEU: "F", BRU: "B", BHV: "B", BRW: "W", HAI: "W", LIE: "W", LUX: "W", NAM: "W" };

/**
 * byDistrict: { kode: { votes, seats } } for ett år.
 * rules: {
 *   system: "district" (dagens: d'Hondt i hver valgkrets) | "regions" (tre regioner) | "national" (hele landet)
 *   method: "dhondt" | "sainte-lague", threshold: 0–1 (andel av stemmene i enheten; dagens regel er 5 % i valgkretsen)
 * }
 */
export function simulate(byDistrict, rules) {
  const opt = { method: rules.method || "dhondt", firstDivisor: 1 };
  const units = {};
  for (const [code, d] of Object.entries(byDistrict)) {
    const key = rules.system === "district" ? code : rules.system === "regions" ? REGION[code] : "BE";
    const u = units[key] ||= { votes: {}, seats: 0 };
    add(u.votes, d.votes);
    u.seats += sum(d.seats);
  }
  const out = {};
  for (const u of Object.values(units)) add(out, highestAverages(lists(u.votes, rules.threshold ?? 0.05), u.seats, opt));
  return out;
}
