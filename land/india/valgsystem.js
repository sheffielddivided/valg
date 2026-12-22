// Indias valgordning: flertallsvalg i enmannskretser, og tenkte alternativer.
// Kretsene finnes fra 2004: {v: {liste: stemmer}, s: {liste: 1}, m: margin, st: delstat, t: valgdeltakelse}. For eldre valg er bare landstallene kjent, og byDistrict er undefined.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

// «Andre partier» og uavhengige er mange små lister, og NOTA er ingen liste. De får ikke seter i en forholdsordning.
const UTEN_LISTE = new Set(["ANDRE", "IND", "NOTA"]);
const fordel = (v, seter, { method, threshold }) => {
  const T = sum(v);
  const lister = Object.entries(v).filter(([k]) => !UTEN_LISTE.has(k));
  const over = lister.filter(([, n]) => n >= threshold * T);
  return allocate(Object.fromEntries(over.length ? over : lister), seter, method);
};

/**
 * Seter per liste. rules.system:
 * "actual" (flest stemmer vinner), "delstat" (hver delstat er én krets, bare fra 2004), "national" (hele landet som én krets). De to siste bruker rules.method og rules.threshold.
 */
export function simulate(e, byDistrict, rules) {
  if (rules.system === "national") return nonzero(fordel(Object.fromEntries(e.lists.map((l) => [l[0], l[3]])), e.seatsTotal, rules));
  if (!byDistrict) {
    if (rules.system === "delstat") return null;
    return nonzero(Object.fromEntries(e.lists.map((l) => [l[0], l[4]])));
  }
  const ut = {};
  if (rules.system === "actual") {
    for (const d of Object.values(byDistrict)) add(ut, d.s);
    return nonzero(ut);
  }
  const delstater = {};
  for (const d of Object.values(byDistrict)) {
    const s = (delstater[d.st] ??= { v: {}, n: 0 });
    add(s.v, d.v);
    s.n += 1;
  }
  for (const s of Object.values(delstater)) add(ut, fordel(s.v, s.n, rules));
  return nonzero(ut);
}
