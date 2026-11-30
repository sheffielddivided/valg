// USA: kontrafaktiske fordelinger for Representantenes hus og valgmannskollegiet.
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (a, b) => { for (const [k, n] of Object.entries(b)) if (n) a[k] = (a[k] || 0) + n; return a; };
const lists = (votes, thr) => {
  const total = sum(votes);
  return Object.fromEntries(Object.entries(votes).filter(([k, n]) => k !== "O" && total && n / total >= thr));
};

/**
 * Fordeler setene i Representantenes hus på de faktiske stemmene.
 * rules: {
 *   system: "state"    forholdstall i hver delstat med delstatens antall seter
 *         | "fra"      flermannskretser på 3–5 seter (tilnærming til Fair Representation Act):
 *                      delstaten deles i like store kretser, og hver krets fordeles etter delstatens stemmer
 *         | "national" alle 435 setene på landsbasis
 *   method: "sainte-lague" | "dhondt", threshold: 0–1
 * }
 * «Andre» (uavhengige og småpartier samlet) deltar ikke; delstater uten stemmer for noen
 * liste beholder sine faktiske seter.
 */
export function simulate(e, rules) {
  const opt = { method: rules.method || "sainte-lague", firstDivisor: 1 };
  if (rules.system === "national") return add({}, highestAverages(lists(e.votes, rules.threshold), sum(e.seats), opt));
  const out = {};
  for (const s of Object.values(e.states)) {
    const n = sum(s.seats);
    const ok = lists(s.votes, rules.threshold);
    if (!Object.keys(ok).length) { add(out, s.seats); continue; }
    if (rules.system === "state" || n <= 5) { add(out, highestAverages(ok, n, opt)); continue; }
    const m = Math.ceil(n / 5);
    for (let i = 0; i < m; i++) {
      const size = Math.floor(n / m) + (i < n % m ? 1 : 0);
      add(out, highestAverages(ok, size, opt));
    }
  }
  return out;
}

/**
 * Valgmannskollegiet med andre regler.
 * mode: "actual" (vinneren tar alt, unntatt Maine og Nebraska) | "proportional" (valgmennene i hver delstat
 * fordeles forholdsmessig, Sainte-Laguë) | "national" (alle 538 til vinneren av folkeflertallet)
 */
export function electoral(p, mode) {
  if (mode === "actual") return { ...p.ev };
  if (mode === "national") {
    const w = Object.keys(p.votes).filter((k) => k !== "O").sort((a, b) => p.votes[b] - p.votes[a])[0];
    return { [w]: sum(p.ev) };
  }
  const out = {};
  for (const s of Object.values(p.states)) add(out, highestAverages(lists(s.votes, 0), s.electors, { method: "sainte-lague", firstDivisor: 1 }));
  return out;
}
