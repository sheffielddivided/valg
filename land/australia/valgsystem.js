// Australias valgordning for Representantenes hus (preferansevalg i enmannskretser) og tenkte alternativer.
// Brukes av siden og testen.
// Et valg: { votes: førstepreferanser per partigruppe, seats, seatsTotal }.
// En krets: { n, st: delstat, c: [[kandidat, parti, førstepreferanser, valgt, sittende]], wp: vinnerens parti, fp: ledende på førstepreferanser }.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
// Uavhengige og samlegruppen «andre partier» er ikke ett parti og får ingen seter ved forholdstallsvalg.
export const NO_LIST = new Set(["IND", "OTH"]);

const count = (list, key) => {
  const out = {};
  for (const k of list) if (k[key]) out[k[key]] = (out[k[key]] || 0) + 1;
  return out;
};
/** Seter per parti slik preferansevalget fordelte dem. */
export const preferentialWins = (kretser) => count(kretser, "wp");
/** Seter per parti hvis kandidaten med flest førstepreferanser hadde vunnet (flertallsvalg som i Storbritannia). */
export const pluralityWins = (kretser) => count(kretser.map((k) => ({ wp: k.fp ?? k.wp })), "wp");

/** Forholdstallsfordeling av `n` seter på `votes`, med sperregrense som andel (0–1). */
export function proportional(votes, n, { threshold = 0, method = "sainte-lague" } = {}) {
  const t = sum(votes);
  const v = Object.fromEntries(Object.entries(votes).filter(([k, x]) => !NO_LIST.has(k) && x / t >= threshold - 1e-12));
  const out = highestAverages(v, n, { method });
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

/** Førstepreferanser og antall kretser per delstat. */
export function byState(kretser) {
  const out = {};
  for (const k of kretser) {
    const s = (out[k.st] ||= { votes: {}, seats: 0 });
    s.seats += 1;
    for (const c of k.c) s.votes[c[1]] = (s.votes[c[1]] || 0) + (c[2] || 0);
  }
  return out;
}

/**
 * Simulator: samme regler brukt på et hvilket som helst valg.
 * system: "pref" (faktisk preferansevalg), "fptp" (flest førstepreferanser vinner kretsen),
 * "state" (forholdstallsvalg i hver delstat med like mange seter som delstaten har kretser), "pr" (hele landet).
 */
export function simulate(e, kretser, rules) {
  if (rules.system === "fptp") return { seats: pluralityWins(kretser), total: kretser.length };
  if (rules.system === "state") {
    // Kretser uten motkandidat (vanlig før 1970) hadde ingen stemmegivning; vinneren beholder setet.
    const seats = {};
    for (const k of kretser.filter((k) => k.uc)) { const p = k.c.find((c) => c[3])[1]; seats[p] = (seats[p] || 0) + 1; }
    for (const s of Object.values(byState(kretser.filter((k) => !k.uc)))) {
      for (const [k, v] of Object.entries(proportional(s.votes, s.seats, rules))) seats[k] = (seats[k] || 0) + v;
    }
    return { seats, total: sum(seats) };
  }
  if (rules.system === "pr") { const seats = proportional(e.votes, kretser.length || sum(e.seats), rules); return { seats, total: sum(seats) }; }
  // Uten kretsresultater (før 2004) er det faktiske resultatet det eneste som kan gjenskapes.
  if (!kretser.length) return { seats: { ...e.seats }, total: sum(e.seats) };
  return { seats: preferentialWins(kretser), total: kretser.length };
}
