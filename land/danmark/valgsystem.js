// Den danske valgordningen: 175 mandater i Danmark (135 kredsmandater + 40 tillægsmandater)
// fordeles forholdsmessig på landsbasis med største brøks metode (Hare).
import { highestAverages } from "../../assets/js/valgmetoder.js";

/** Største brøks metode (Hare–Niemeyer). */
export function largestRemainder(votes, seats) {
  const keys = Object.keys(votes).filter((k) => votes[k] > 0);
  const total = keys.reduce((a, k) => a + votes[k], 0);
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor((votes[k] * seats) / total)]));
  let left = seats - Object.values(out).reduce((a, b) => a + b, 0);
  const rem = keys.map((k) => [k, (votes[k] * seats) / total - out[k]]).sort((a, b) => b[1] - a[1] || votes[b[0]] - votes[a[0]]);
  for (const [k] of rem) { if (left-- <= 0) break; out[k] += 1; }
  return out;
}

/** Stemmer (eksakte eller beregnet fra andeler) for partiene i Danmark. */
export function danishVotes(e) {
  if (e.votes) return { ...e.votes };
  // Før 2007: andeler fra ParlGov (én desimal) — godt nok for de fleste formål.
  return Object.fromEntries(Object.entries(e.votesPct).map(([k, p]) => [k, p * 1000]));
}

export function historicRules(e) {
  return { method: "hare", threshold: 0.02, seats: 175, system: "landsdækkende" };
}

/**
 * rules: { method: "hare" | "dhondt" | "sainte-lague", threshold (0–1), seats }
 * «andre» (løsgjengere og småpartier samlet) deltar ikke, men mandater vunnet av
 * løsgjengere i kredsene (f.eks. 1994) holdes utenfor fordelingen.
 */
export function simulate(e, rules) {
  const votes = danishVotes(e);
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const passes = (k) => k !== "andre" && votes[k] / total >= rules.threshold;
  // Partier og løsgjengere under sperregrensen som likevel vant kredsmandater (f.eks.
  // Slesvigsk Parti 1953–1977 og Jacob Haugaard 1994), beholder dem utenfor fordelingen.
  // Avgjøres mot den faktiske grensen på 2 %, slik at en høyere grense i simulatoren ikke lar
  // partier beholde mandater de fikk som tillægsmandater.
  const reserved = Object.fromEntries(Object.entries(e.seats).filter(([k, n]) => n > 0 && (k === "andre" || votes[k] / total < 0.02) && !passes(k)));
  const ok = Object.fromEntries(Object.entries(votes).filter(([k]) => passes(k)));
  const n = rules.seats - Object.values(reserved).reduce((a, b) => a + b, 0);
  const seats = rules.method === "hare" ? largestRemainder(ok, n) : highestAverages(ok, n, { method: rules.method, firstDivisor: 1 });
  Object.assign(seats, reserved);
  return Object.fromEntries(Object.entries(seats).filter(([, s]) => s > 0));
}
