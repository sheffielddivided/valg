// Eduskunta: fordeling av setene i valgkretsene (2003–2023) med dagens og andre regler.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const lists = (votes, thr) => { const t = sum(votes); return Object.fromEntries(Object.entries(votes).filter(([k, n]) => k !== "OTH" && t && n / t >= thr)); };

// Tenkt sammenslåing til seks storkretser (Åland beholder sitt sete).
export const REGIONS = { "01": "S", "02": "S", "03": "SV", "04": "SV", "06": "M", "07": "M", "08": "O", "09": "O", "10": "V", "11": "V", "12": "N", "13": "N", "05": "AX" };

/**
 * byDistrict: { kode: { votes, seats } } for ett år.
 * rules: {
 *   system: "district" (dagens: d'Hondt i hver krets, uten valgforbund)
 *         | "regions"  (seks storkretser) | "national" (hele landet unntatt Åland)
 *   method: "dhondt" | "sainte-lague", threshold: 0–1 (andel av stemmene i kretsen eller landet)
 * }
 */
export function simulate(byDistrict, rules) {
  const opt = { method: rules.method || "dhondt", firstDivisor: 1 };
  const units = {};
  for (const [code, d] of Object.entries(byDistrict)) {
    const key = rules.system === "district" ? code : rules.system === "regions" ? REGIONS[code] : code === "05" ? "AX" : "FI";
    const u = units[key] ||= { votes: {}, seats: 0 };
    add(u.votes, d.votes);
    u.seats += sum(d.seats);
  }
  const out = {};
  for (const u of Object.values(units)) add(out, highestAverages(lists(u.votes, rules.threshold), u.seats, opt));
  return out;
}
