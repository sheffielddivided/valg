// Validerer simuleringsmotoren mot faktiske mandatfordelinger fra SSB.
// Kjør: node tests/norge.test.mjs
import { readFileSync } from "node:fs";
import { simulate, historicRules, groupedResult, nationalResult } from "../land/norge/valgsystem.js";

const data = JSON.parse(readFileSync(new URL("../land/norge/data/norge.json", import.meta.url)));
let failures = 0;
for (const e of data.elections) {
  const sim = simulate(e, data.parties, historicRules(e));
  const actual = groupedResult(e, data.parties);
  const nat = nationalResult(e, data.parties);
  if (!e.districtResultComplete) for (const d of e.districts) actual[d] = {}; // bymandatene mangler 1945–49
  const keys = new Set([...Object.keys(nat), ...Object.keys(sim.national)]);
  const natDiff = [...keys].filter((k) => (nat[k] || 0) !== (sim.national[k] || 0))
    .map((k) => `${k}: faktisk ${nat[k] || 0}, simulert ${sim.national[k] || 0}`);
  let distMiss = 0;
  for (const d of e.districts) {
    const ks = new Set([...Object.keys(actual[d]), ...Object.keys(sim.byDistrict[d])]);
    for (const k of ks) distMiss += Math.abs((actual[d][k] || 0) - (sim.byDistrict[d][k] || 0));
  }
  const ok = natDiff.length === 0;
  // Fra 1989 skal modellen treffe nasjonalt; fra 2005 også hvert distrikt.
  if ((e.year >= 1989 && !ok) || (e.year >= 2005 && distMiss > 0)) failures++;
  const distTxt = e.districtResultComplete ? `${distMiss / 2} mandater` : "ukjent (bymandater mangler)";
  console.log(`${e.year}: ${ok ? "OK " : "AVVIK"} nasjonalt | distriktsavvik ${distTxt}${natDiff.length ? " | " + natDiff.join("; ") : ""}`);
}
console.log(failures ? `\nFEIL: ${failures} valg etter 1989 avviker` : "\nOK: alle valg fra 1989 stemmer nasjonalt, fra 2005 også per distrikt");
process.exit(failures ? 1 : 0);
