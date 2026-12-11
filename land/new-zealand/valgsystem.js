// New Zealands valgordning (MMP fra 1996) og tenkte alternativer. Brukes av siden og testen.
// Et valg: { votes: partistemmer (under FPP: stemmene i kretsene), seats, seatsTotal, system }.
// En krets: { n: navn, wp: vinnerens partigruppe, maori, maj, … }.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
// Uavhengige og samlegruppen «andre partier» er ikke ett parti og får aldri listeseter.
export const NO_LIST = new Set(["IND", "OTH"]);

/** Kretsseter per partigruppe. */
export function electorateWins(kretser) {
  const out = {};
  for (const k of kretser) out[k.wp] = (out[k.wp] || 0) + 1;
  return out;
}

/**
 * MMP slik valgloven (Electoral Act 1993, § 191) beskriver det:
 * partier over sperregrensen, eller med minst ett kretssete når hale-regelen gjelder, deler
 * `base` seter med Sainte-Laguë. Seter vunnet i kretsene av uavhengige og partier som ikke kvalifiserer,
 * trekkes fra før fordelingen. Et parti som vinner flere kretser enn det har krav på, beholder dem (overheng).
 * @returns {{ seats, entitled, overhang, qualified, total }}
 */
export function mmp(votes, wins, { threshold = 0.05, coattail = true, method = "sainte-lague", base = 120, overhang = true } = {}) {
  const t = sum(votes);
  const qualified = Object.keys(votes).filter((k) => !NO_LIST.has(k) && votes[k] > 0 && (votes[k] / t >= threshold - 1e-12 || (coattail && (wins[k] || 0) > 0)));
  const outside = Object.entries(wins).filter(([k]) => !qualified.includes(k)).reduce((n, [, v]) => n + v, 0);
  const listVotes = Object.fromEntries(qualified.map((k) => [k, votes[k]]));
  let entitled = highestAverages(listVotes, Math.max(0, base - outside), { method });
  let over = 0;
  for (const k of qualified) over += Math.max(0, (wins[k] || 0) - (entitled[k] || 0));
  // Uten overheng: fordelingen gjøres på nytt med færre seter til de andre, slik at summen holder seg på `base`.
  if (!overhang && over) {
    const fixed = Object.fromEntries(qualified.filter((k) => (wins[k] || 0) >= (entitled[k] || 0)).map((k) => [k, wins[k] || 0]));
    let guard = 0;
    for (;;) {
      const rest = Object.fromEntries(qualified.filter((k) => !(k in fixed)).map((k) => [k, votes[k]]));
      const alloc = highestAverages(rest, Math.max(0, base - outside - sum(fixed)), { method });
      const more = Object.keys(rest).filter((k) => (wins[k] || 0) > alloc[k]);
      if (!more.length || ++guard > 10) { entitled = { ...alloc, ...fixed }; break; }
      for (const k of more) fixed[k] = wins[k];
    }
    over = 0;
  }
  const seats = {};
  for (const k of qualified) seats[k] = Math.max(entitled[k] || 0, wins[k] || 0);
  for (const [k, v] of Object.entries(wins)) if (!qualified.includes(k)) seats[k] = (seats[k] || 0) + v;
  for (const k of Object.keys(seats)) if (!seats[k]) delete seats[k];
  return { seats, entitled, overhang: over, qualified, total: sum(seats) };
}

/** Ren forholdstallsfordeling av `n` seter på hele landet, uten kretser. */
export function proportional(votes, n, { threshold = 0, method = "sainte-lague" } = {}) {
  const t = sum(votes);
  const v = Object.fromEntries(Object.entries(votes).filter(([k, x]) => !NO_LIST.has(k) && x / t >= threshold - 1e-12));
  const out = highestAverages(v, n, { method });
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

/**
 * Simulator: samme regler brukt på et hvilket som helst valg.
 * system: "mmp" (kretsvinnerne pluss listeseter opp til `base`), "fpp" (bare kretsene), "pr" (hele landet, `base` seter).
 * Under FPP fantes bare én stemme; den brukes som partistemme.
 */
export function simulate(e, kretser, rules) {
  const wins = electorateWins(kretser);
  if (rules.system === "fpp") return { seats: wins, overhang: 0, total: kretser.length };
  if (rules.system === "pr") { const seats = proportional(e.votes, rules.base, rules); return { seats, overhang: 0, total: sum(seats) }; }
  return mmp(e.votes, wins, rules);
}

/** Dagens regler: 5 prosent eller ett kretssete, Sainte-Laguë, 120 seter pluss overheng. */
export const CURRENT = { system: "mmp", threshold: 0.05, coattail: true, method: "sainte-lague", base: 120, overhang: true };
