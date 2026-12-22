// Botswanas valgordning: flertallsvalg i enmannskretser, og tenkte alternativer.
// Kretsene: {v: {liste: stemmer}, s: {liste: 1}, t: valgdeltakelse}. Kretser uten motkandidat har tom v.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

const storst = (v) => Object.keys(v).sort((a, b) => v[b] - v[a])[0];

/**
 * Seter per liste. rules.system:
 * "actual" (flest stemmer vinner), "samlet" (alle andre enn BDP går sammen bak den største av dem i hver krets), "national" (hele landet som én krets, med rules.method og rules.threshold).
 */
export function simulate(e, byDistrict, rules) {
  const K = Object.values(byDistrict);
  if (rules.system === "national") {
    const v = {};
    for (const d of K) add(v, d.v);
    const T = sum(v);
    // «Andre partier» er en samling av små lister og får ikke seter sammen.
    const over = Object.fromEntries(Object.entries(v).filter(([k, n]) => k !== "ANDRE" && k !== "IND" && n >= rules.threshold * T));
    return nonzero(allocate(over, e.seatsTotal, rules.method));
  }
  const ut = {};
  for (const d of K) {
    if (!sum(d.v)) { add(ut, d.s); continue; }
    if (rules.system === "samlet") {
      const { BDP = 0, ...resten } = d.v;
      add(ut, { [sum(resten) > BDP ? storst(resten) : "BDP"]: 1 });
    } else add(ut, { [storst(d.v)]: 1 });
  }
  return nonzero(ut);
}
