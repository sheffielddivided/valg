// Mauritius' valgordning: blokkvalg i 20 kretser med tre seter og Rodrigues med to, og opptil åtte seter til «beste tapere».
// Kretsene: {v: {liste: kandidatstemmer}, s: {liste: seter}, b: gyldige sedler, m: margin}. Seter til beste tapere ligger i e.nat.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

const SMAA = new Set(["ANDRE", "IND"]);
const lister = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => !SMAA.has(k)));

/**
 * Seter per liste. rules.system:
 * "actual" (blokkvalg og beste tapere), "uten" (bare de 62 setene fra kretsene), "district" (setene i hver krets fordelt med rules.method etter listens stemmer),
 * "national" (hele landet som én krets, med rules.method og rules.threshold).
 */
export function simulate(e, byDistrict, rules) {
  const ut = {};
  if (rules.system === "national") {
    const v = {};
    for (const d of Object.values(byDistrict)) add(v, d.v);
    const T = sum(v);
    return nonzero(allocate(Object.fromEntries(Object.entries(lister(v)).filter(([, n]) => n >= rules.threshold * T)), e.seatsTotal, rules.method));
  }
  for (const d of Object.values(byDistrict)) add(ut, rules.system === "district" ? allocate(lister(d.v), sum(d.s), rules.method) : d.s);
  if (rules.system === "actual") add(ut, e.nat ?? {});
  return nonzero(ut);
}
