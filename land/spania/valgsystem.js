// Valg til Congreso de los Diputados (Spania) og kontrafaktiske varianter.
import { highestAverages } from "../../assets/js/valgmetoder.js";

/** Største brøk (Hare) for fordeling av mandater på provinser. */
function largestRemainder(weights, seats) {
  const keys = Object.keys(weights);
  const total = keys.reduce((a, k) => a + weights[k], 0);
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor((weights[k] * seats) / total)]));
  let left = seats - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of keys.map((k) => [k, (weights[k] * seats) / total - out[k]]).sort((a, b) => b[1] - a[1])) {
    if (left-- <= 0) break;
    out[k] += 1;
  }
  return out;
}

/**
 * Mandater per provins etter LOREG art. 162: Ceuta og Melilla (51, 52) ett hver, `min`
 * per øvrige provins, resten etter folketall.
 */
export function provinceSeats(e, { total = 350, min = 2 } = {}) {
  const codes = Object.keys(e.provinces);
  const out = { 51: 1, 52: 1 };
  const rest = codes.filter((c) => c !== "51" && c !== "52");
  const pop = Object.fromEntries(rest.map((c) => [c, e.provinces[c].population]));
  const extra = largestRemainder(pop, total - 2 - min * rest.length);
  for (const c of rest) out[c] = min + extra[c];
  return out;
}

export function historicRules() {
  return { system: "provinser", method: "dhondt", threshold: 0.03, minSeats: 2, total: 350 };
}

/**
 * rules: { system: "provinser" | "regioner" | "nasjonal", method, threshold (andel av gyldige
 *          stemmer i kretsen, inkl. blanke), minSeats, total, familyOf(liste) }
 * Returnerer { byList: {provins: {liste: n}}, byFamily: {familie: n}, seatsPer: {krets: n} }.
 */
export function simulate(e, rules, familyOf) {
  const opts = { method: rules.method, firstDivisor: 1 };
  const valid = (p) => Object.values(p.lists).reduce((a, b) => a + b, 0) + p.blank;
  let districts;
  if (rules.system === "nasjonal") {
    // Hele landet som én krets: lister slås sammen per partifamilie.
    const lists = {};
    let blank = 0;
    for (const p of Object.values(e.provinces)) {
      blank += p.blank;
      for (const [l, n] of Object.entries(p.lists)) { const f = familyOf(l); lists[f] = (lists[f] || 0) + n; }
    }
    districts = { ES: { lists, blank, seats: rules.total, byFamily: true } };
  } else if (rules.system === "regioner") {
    // Autonome regioner som valgkretser, mandater etter folketall (minst ett per region).
    const reg = {};
    for (const [code, p] of Object.entries(e.provinces)) {
      const r = e.regionOf(code);
      reg[r] = reg[r] || { lists: {}, blank: 0, population: 0 };
      reg[r].blank += p.blank;
      reg[r].population += p.population;
      for (const [l, n] of Object.entries(p.lists)) { const f = familyOf(l); reg[r].lists[f] = (reg[r].lists[f] || 0) + n; }
    }
    const pops = Object.fromEntries(Object.entries(reg).map(([r, x]) => [r, x.population]));
    const n = Object.keys(reg).length;
    const extra = largestRemainder(pops, rules.total - n);
    districts = Object.fromEntries(Object.entries(reg).map(([r, x]) => [r, { ...x, seats: 1 + extra[r], byFamily: true }]));
  } else {
    const per = provinceSeats(e, { total: rules.total, min: rules.minSeats });
    districts = Object.fromEntries(Object.entries(e.provinces).map(([c, p]) => [c, { ...p, seats: per[c] }]));
  }
  const byList = {};
  const byFamily = {};
  const seatsPer = {};
  for (const [code, d] of Object.entries(districts)) {
    const tot = valid(d);
    const ok = Object.fromEntries(Object.entries(d.lists).filter(([, n]) => n / tot >= rules.threshold));
    const won = highestAverages(ok, d.seats, opts);
    byList[code] = Object.fromEntries(Object.entries(won).filter(([, n]) => n > 0));
    seatsPer[code] = d.seats;
    for (const [l, n] of Object.entries(byList[code])) {
      const f = d.byFamily ? l : familyOf(l);
      byFamily[f] = (byFamily[f] || 0) + n;
    }
  }
  return { byList, byFamily, seatsPer };
}
