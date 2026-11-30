// Kontrollerer dataene og fordelingen etter 2025-reglene.
// Kjør: node tests/tyskland.test.mjs
import { readFileSync } from "node:fs";
import { simulate, RULES_2025 } from "../land/tyskland/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/tyskland/data/tyskland.json", import.meta.url)));
const W = JSON.parse(readFileSync(new URL("../land/tyskland/data/valgkretser.json", import.meta.url)));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };

// Offisielle størrelser på Bundestag (uten Berlin-representanter før 1990).
const SIZE = { 1949: 402, 1953: 487, 1957: 497, 1961: 499, 1990: 662, 1994: 672, 1998: 669, 2002: 603, 2005: 614,
  2009: 622, 2013: 631, 2017: 709, 2021: 736, 2025: 630 };
for (const e of D.elections) {
  const sum = Object.values(e.seats).reduce((a, b) => a + b, 0);
  if (SIZE[e.year]) check(sum === SIZE[e.year], `${e.year}: ${sum} mandater (offisielt ${SIZE[e.year]})`);
}
// 2025-reglene skal gjenskape 2025-resultatet eksakt.
const e25 = D.elections.find((e) => e.year === 2025);
const sim = simulate(e25, RULES_2025);
const keys = new Set([...Object.keys(sim), ...Object.keys(e25.seats)]);
const diff = [...keys].filter((k) => (sim[k] || 0) !== (e25.seats[k] || 0));
check(!diff.length, `2025: fordeling etter 2025-reglene ${diff.length ? "avviker: " + diff.map((k) => `${k} ${e25.seats[k] || 0}/${sim[k] || 0}`).join(", ") : "stemmer eksakt"}`);
// Valgkretser
check(Object.keys(W["2025"]).length === 299 && Object.keys(W["2021"]).length === 299, "299 valgkretser i 2021 og 2025");
const orphans = Object.values(W["2025"]).filter((d) => d.elected == null).length;
check(orphans === 23, `2025: ${orphans} kretsvinnere uten mandat (offisielt 23)`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
