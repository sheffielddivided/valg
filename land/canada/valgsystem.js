// Underhusvalg i Canada: kontrafaktiske fordelinger på de faktiske stemmene.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const NOT = new Set(["IND", "OTH"]); // uavhengige og småpartier samlet: ikke lister
const pass = (votes, total, thr) => Object.fromEntries(Object.entries(votes).filter(([k, n]) => !NOT.has(k) && n / total >= thr));
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

/**
 * rules: {
 *   system: "national"  alle setene fordeles på landsbasis
 *         | "province"  forholdstall i hver provins med like mange seter som provinsen har i dag
 *         | "mmp"       blandet system per provins: dagens kretsvinnere beholdes, og listeseter legges til
 *                       slik at provinsens seter blir proporsjonale (overheng beholdes)
 *   method: "sainte-lague" | "dhondt", threshold: 0–1 (andel av stemmene i provinsen eller landet),
 *   listShare: andel listeseter i MMP (0–1)
 * }
 */
export function simulate(e, rules) {
  const method = rules.method || "sainte-lague";
  const opt = { method, firstDivisor: 1 };
  if (rules.system === "national") {
    const valid = sum(e.votes);
    return add({}, highestAverages(pass(e.votes, valid, rules.threshold), e.seatsTotal, opt));
  }
  const out = {};
  for (const p of Object.values(e.prov)) {
    const valid = sum(p.votes);
    const seats = sum(p.seats);
    if (!valid) { add(out, p.seats); continue; }
    if (rules.system === "province") {
      add(out, highestAverages(pass(p.votes, valid, rules.threshold), seats, opt));
      continue;
    }
    // MMP: totalt antall seter i provinsen slik at listesetene utgjør listShare
    const total = Math.round(seats / (1 - rules.listShare));
    const ok = pass(p.votes, valid, rules.threshold);
    // partier med kretsseter deltar alltid
    for (const k of Object.keys(p.seats)) if (!NOT.has(k) && !(k in ok)) ok[k] = p.votes[k] || 0;
    const target = highestAverages(ok, total, opt);
    const res = {};
    for (const k of new Set([...Object.keys(target), ...Object.keys(p.seats)])) res[k] = Math.max(target[k] || 0, p.seats[k] || 0);
    add(out, res);
  }
  return out;
}
