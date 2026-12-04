// Nationalrat: fordeling av de 183 setene etter dagens regler (Nationalrats-Wahlordnung 1992) og alternative regler.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const sub = (a, b) => Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n - (b[k] || 0)]));
const pick = (votes, keys) => Object.fromEntries(Object.entries(votes).filter(([k]) => keys.has(k)));

/** Wahlzahl i en delstat: gyldige stemmer delt på setene, rundet opp til neste hele tall. */
export const wahlzahl = (valid, seats) => Math.floor(valid / seats) + 1;

/**
 * Seter på regionalkretsnivå (1. nivå): hver liste får så mange seter som delstatens Wahlzahl går opp i stemmene
 * dens i regionalkretsen. byRegion: { "1A": { votes, valid } }, byState: { "1": { votes, valid } }.
 */
export function regionalSeats(byState, byRegion, stateSeats) {
  const out = {};
  for (const [rk, r] of Object.entries(byRegion)) {
    const s = rk[0];
    const wz = wahlzahl(byState[s].valid, stateSeats[s]);
    out[rk] = {};
    for (const [k, n] of Object.entries(r.votes)) if (k !== "OTH" && n >= wz) out[rk][k] = Math.floor(n / wz);
  }
  return out;
}

/**
 * Dagens tredelte prosedyre for ett år. Partier deltar på 2. og 3. nivå hvis de har minst 4 % av stemmene i landet
 * eller et regionalkretsmandat (Grundmandat). Returnerer seter per nivå og totalt.
 */
export function tiers({ byState, byRegion, stateSeats, total = 183, threshold = 0.04 }) {
  const nat = {};
  for (const s of Object.values(byState)) add(nat, s.votes);
  const valid = sum(nat);
  const reg = byRegion ? regionalSeats(byState, byRegion, stateSeats) : {};
  const regTotal = {};
  for (const r of Object.values(reg)) add(regTotal, r);
  const qual = new Set(Object.keys(nat).filter((k) => k !== "OTH" && (nat[k] / valid >= threshold || regTotal[k] > 0)));
  const state = {};
  const lower = {};
  for (const [s, d] of Object.entries(byState)) {
    const wz = wahlzahl(d.valid, stateSeats[s]);
    const inReg = {};
    for (const [rk, r] of Object.entries(reg)) if (rk[0] === s) add(inReg, r);
    state[s] = {};
    for (const k of qual) {
      const n = Math.max(Math.floor((d.votes[k] || 0) / wz), inReg[k] || 0);
      if (n) state[s][k] = n; // regional + delstatsmandater
    }
    add(lower, state[s]);
  }
  const all = highestAverages(pick(nat, qual), total, { method: "dhondt" });
  const federal = Object.fromEntries(Object.entries(sub(all, lower)).filter(([, n]) => n));
  return { region: reg, state, federal, total: Object.fromEntries(Object.entries(all).filter(([, n]) => n)), qualified: [...qual] };
}

/**
 * Simulerer setefordelingen med andre regler.
 * data: { byState, byRegion?, stateSeats, regionSeats }
 * rules: {
 *   system: "national" (ett landsdistrikt, slik dagens 3. nivå virker) | "states" (ni delstater) | "regions" (39 kretser),
 *   method: "dhondt" | "sainte-lague",
 *   threshold: andel av stemmene i landet (dagens regel 0.04), grundmandat: true = sete i en regionalkrets holder
 * }
 */
export function simulate(data, rules) {
  const method = rules.method || "dhondt";
  const threshold = rules.threshold ?? 0.04;
  if (rules.system === "national" && method === "dhondt" && rules.grundmandat && data.byRegion) {
    return tiers({ ...data, threshold }).total;
  }
  const nat = {};
  for (const s of Object.values(data.byState)) add(nat, s.votes);
  const valid = sum(nat);
  let qual = new Set(Object.keys(nat).filter((k) => k !== "OTH" && nat[k] / valid >= threshold));
  if (rules.grundmandat && data.byRegion) {
    for (const r of Object.values(regionalSeats(data.byState, data.byRegion, data.stateSeats))) for (const k of Object.keys(r)) qual.add(k);
  }
  const opt = { method, firstDivisor: 1 };
  if (rules.system === "national") return highestAverages(pick(nat, qual), sum(data.stateSeats), opt);
  const units = rules.system === "regions" ? Object.entries(data.byRegion).map(([k, d]) => [d.votes, data.regionSeats[k]])
    : Object.entries(data.byState).map(([k, d]) => [d.votes, data.stateSeats[k]]);
  const out = {};
  for (const [votes, seats] of units) add(out, highestAverages(pick(votes, qual), seats, opt));
  return out;
}
