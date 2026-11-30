// Valg til Nasjonalforsamlingen: kontrafaktiske fordelinger på stemmene i første valgomgang.
import { highestAverages } from "../../assets/js/valgmetoder.js";

/**
 * Fordeler mandatene på stemmene i første omgang.
 * «Andre» (DIV) er mange små lister og regionalister samlet, og tas ikke med i fordelingen.
 *
 * rules: {
 *   system: "national"   alle mandatene fordeles på landsbasis
 *         | "department" forholdstall i hvert departement med like mange mandater som kretser
 *                        (reglene fra 1986: d'Hondt og 5 % sperregrense i departementet)
 *         | "parallel"   dagens kretsvinnere beholdes, og `extra` mandater fordeles i tillegg på landsbasis
 *   method: "dhondt" | "sainte-lague", threshold: 0–1, extra: antall listemandater (parallel)
 * }
 */
export function simulate(e, rules) {
  const method = rules.method || "dhondt";
  const pass = (votes, total) => Object.fromEntries(Object.entries(votes).filter(([k, n]) => k !== "DIV" && n / total >= rules.threshold));
  const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
  if (rules.system === "department") {
    const out = {};
    for (const d of Object.values(e.deps)) add(out, highestAverages(pass(d.votes, d.valid), d.seats, { method, firstDivisor: 1 }));
    return out;
  }
  if (rules.system === "parallel") {
    return add({ ...e.seats }, highestAverages(pass(e.votes, e.valid), rules.extra, { method, firstDivisor: 1 }));
  }
  return add({}, highestAverages(pass(e.votes, e.valid), rules.seats ?? e.seatsTotal, { method, firstDivisor: 1 }));
}

export const RULES_1986 = { system: "department", method: "dhondt", threshold: 0.05 };
