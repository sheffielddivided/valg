// Argentinas valgordning for Deputertkammeret 1983–2025, og tenkte alternativer.
// Listene: [nøkkel, navn, gruppe, stemmer, seter]. Kretsene: {v: stemmer, s: seter, el: manntall}.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

/** Manntallet i kretsen; mangler det (Misiones 1993), anslås det fra stemmene. */
export const roll = (d) => d.el || sum(d.v) * 1.25;

/** Listene over sperregrensen. I Argentina regnes den av manntallet i provinsen, ikke av stemmene. */
export const qualified = (d, threshold) => Object.fromEntries(Object.entries(d.v).filter(([, v]) => v >= threshold * roll(d)));

/** Setene på valg fordelt på provinsene etter manntallet (Hare), minst ett til hver. */
export function byRoll(byDistrict, seats) {
  const ids = Object.keys(byDistrict);
  const extra = allocate(Object.fromEntries(ids.map((c) => [c, roll(byDistrict[c])])), seats - ids.length, "hare");
  return Object.fromEntries(ids.map((c) => [c, 1 + (extra[c] || 0)]));
}

/**
 * Seter per liste.
 * rules.system: "actual" (d'Hondt i provinsene, 3 % av manntallet), "district" (provinsene med valgt metode og sperregrense),
 * "roll" (det samme, men setene fordelt på provinsene etter manntallet), "national" (hele landet som én krets).
 */
export function simulate(e, byDistrict, rules) {
  const r = rules.system === "actual" ? { method: "dhondt", threshold: 0.03 } : rules;
  if (rules.system === "national") {
    const all = { v: {}, el: 0 };
    for (const d of Object.values(byDistrict)) { add(all.v, d.v); all.el += roll(d); }
    return nonzero(allocate(qualified(all, r.threshold), e.seatsTotal, r.method));
  }
  const seats = rules.system === "roll" ? byRoll(byDistrict, e.seatsTotal) : null;
  const out = {};
  for (const [c, d] of Object.entries(byDistrict)) {
    let v = qualified(d, r.threshold);
    // Når ingen liste når grensen, gjelder den ikke (kan bare skje med høye grenser i simulatoren).
    if (!Object.keys(v).length) v = d.v;
    add(out, allocate(v, seats ? seats[c] : sum(d.s), r.method));
  }
  return nonzero(out);
}
