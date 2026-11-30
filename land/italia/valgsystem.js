// Italia: kontrafaktiske fordelinger av setene i Deputertkammeret på listestemmene.
import { highestAverages, apportion } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const lists = (votes, thr) => {
  const t = sum(votes);
  return Object.fromEntries(Object.entries(votes).filter(([k, n]) => k !== "OTH" && t && n / t >= thr));
};

/** Største brøks metode (Hare), som i Den første republikken. */
export function largestRemainder(votes, seats) {
  const t = sum(votes);
  const out = {};
  const rest = [];
  let used = 0;
  for (const [k, v] of Object.entries(votes)) {
    const q = (v / t) * seats;
    out[k] = Math.floor(q);
    used += out[k];
    rest.push([k, q - out[k]]);
  }
  rest.sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < seats - used; i++) out[rest[i][0]] += 1;
  return out;
}

const alloc = (votes, seats, method) => (method === "hare" ? largestRemainder(votes, seats) : highestAverages(votes, seats, { method, firstDivisor: 1 }));

/**
 * rules: {
 *   system: "national"  forholdstall på landsbasis
 *         | "region"    forholdstall i hver region; setene fordeles på regionene etter antall stemmeberettigede
 *         | "bonus"     flertallsbonus som i 2006–2013: den største partifamilien får minst 340 av 630 seter (54 %),
 *                       resten fordeles forholdsmessig på de andre
 *   method: "hare" | "dhondt" | "sainte-lague", threshold: 0–1
 * }
 * Partifamilien «Andre» deltar ikke.
 */
export function simulate(e, rules) {
  const S = e.seatsTotal;
  const ok = lists(e.votes, rules.threshold);
  if (rules.system === "region") {
    const regs = Object.entries(e.regions).filter(([, r]) => r.valid);
    const per = apportion(Object.fromEntries(regs.map(([k, r]) => [k, r.eligible || r.valid])), S, 1);
    const out = {};
    for (const [k, r] of regs) {
      const rv = Object.fromEntries(Object.entries(r.votes).filter(([p]) => p in ok));
      if (Object.keys(rv).length) add(out, alloc(rv, per[k], rules.method));
    }
    return out;
  }
  const base = alloc(ok, S, rules.method);
  if (rules.system !== "bonus") return base;
  const top = Object.keys(ok).sort((a, b) => ok[b] - ok[a])[0];
  const need = Math.ceil((S * 340) / 630); // 340 av 630, som i 2006–2013
  if (base[top] >= need) return base;
  const rest = { ...ok };
  delete rest[top];
  return { [top]: need, ...alloc(rest, S - need, rules.method) };
}
