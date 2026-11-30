// Validerer den svenske simuleringsmotoren mot faktiske mandater fra SCB.
// Kjør: node tests/sverige.test.mjs
import { readFileSync } from "node:fs";
import { simulate, historicRules } from "../land/sverige/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/sverige/data/sverige.json", import.meta.url)));
let fail = 0;
for (const e of D.elections) {
  const sim = simulate(e, historicRules(e));
  const keys = new Set([...Object.keys(e.nationalResult), ...Object.keys(sim.national)]);
  const nat = [...keys].filter((k) => (e.nationalResult[k] || 0) !== (sim.national[k] || 0))
    .map((k) => `${k} ${e.nationalResult[k] || 0}/${sim.national[k] || 0}`);
  let dist = 0;
  for (const d of e.districts) {
    const a = e.result[d]; const s = sim.byDistrict[d];
    for (const k of new Set([...Object.keys(a), ...Object.keys(s)])) dist += Math.max(0, (a[k] || 0) - (s[k] || 0));
  }
  const ok = nat.length === 0;
  // Nasjonalt skal alt stemme. Per valkrets tillates ett mandats avvik, fordi de faste
  // mandatene fordeles etter röstberättigade på et tidligere tidspunkt enn SCBs sluttall.
  if (!ok || dist > 1) fail++;
  console.log(`${e.year}: ${ok ? "OK " : "AVVIK"} nasjonalt | distriktsavvik ${dist} mandater${nat.length ? " | faktisk/simulert " + nat.join(", ") : ""}`);
}
console.log(fail ? `\nFEIL: ${fail} valg avviker` : "\nOK: alle valg stemmer nasjonalt og innenfor ett mandat per valg i valkretsene");
process.exit(fail ? 1 : 0);
