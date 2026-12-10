// Portugals valgordning: d'Hondt i hver valgkrets, ingen sperregrense og ingen utjevningsmandater.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const above = (votes, thr) => { const t = sum(votes); return Object.fromEntries(Object.entries(votes).filter(([, n]) => t && n / t >= thr)); };

// Tenkte storkretser: de fem fastlandsregionene (NUTS II), de to øygruppene og utlandet.
export const REGIONS = {
  "03": "Norte", "04": "Norte", "13": "Norte", "16": "Norte", "17": "Norte",
  "01": "Centro", "05": "Centro", "06": "Centro", "09": "Centro", "10": "Centro", "18": "Centro",
  "11": "Lisboa", "14": "Lisboa", "15": "Lisboa",
  "02": "Alentejo", "07": "Alentejo", "12": "Alentejo",
  "08": "Algarve",
  AC: "Açores", AH: "Açores", HO: "Açores", PD: "Açores",
  MA: "Madeira",
  EU: "Emigração", FE: "Emigração",
};

/**
 * byDistrict: { krets: { v: {liste: stemmer}, s: {liste: seter} } } for ett år.
 * key(liste): hvilken nøkkel listene slås sammen under når kretser slås sammen (partigruppen).
 * rules: { system: "district" | "regions" | "national", method: "dhondt" | "sainte-lague", threshold: 0–1 }
 * Med "district" fordeles setene på listene i hver krets, slik loven gjør. Ellers slås listene sammen etter key().
 * Sperregrensen gjelder andelen i den enheten setene fordeles i.
 */
export function simulate(byDistrict, rules, key = (k) => k) {
  const opt = { method: rules.method || "dhondt", firstDivisor: 1 };
  const units = {};
  for (const [code, d] of Object.entries(byDistrict)) {
    const id = rules.system === "district" ? code : rules.system === "regions" ? REGIONS[code] : "PT";
    const u = units[id] ||= { votes: {}, seats: 0 };
    if (rules.system === "district") add(u.votes, d.v);
    else for (const [k, n] of Object.entries(d.v)) u.votes[key(k)] = (u.votes[key(k)] || 0) + n;
    u.seats += sum(d.s);
  }
  const out = {};
  for (const u of Object.values(units)) add(out, highestAverages(above(u.votes, rules.threshold || 0), u.seats, opt));
  return out;
}
