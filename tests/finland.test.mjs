// Kontrollerer dataene for Finland mot offisielle tall og fordelingsreglene.
// Kjør: node tests/finland.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/finland/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/finland/data/finland.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

check(D.elections.length === 30 && D.elections.every((e) => sum(e.seats) === 200), "30 valg 1919–2023, alle med 200 seter");
for (const y of ["2003", "2007", "2011", "2015", "2019", "2023"]) {
  const s = sum(Object.fromEntries(Object.entries(D.byDistrict[y]).map(([k, d]) => [k, sum(d.seats)])));
  check(s === 200, `${y}: valgkretsenes seter summerer seg til ${s}`);
}
// Seter per parti nasjonalt (2023, offisielt)
const OFF = { KOK: 48, PS: 46, SDP: 43, KESK: 23, VIHR: 13, VAS: 11, RKP: 10, KD: 5, LIIKE: 1 };
check(Object.entries(OFF).every(([k, n]) => (E[2023].seats[k] || 0) === n), "2023: setene per parti stemmer (SFP og Åland samlet: 10)");
// d'Hondt i hver krets gjenskaper 2015–2023 eksakt (valgforbund ga ingen utslag)
for (const y of ["2015", "2019", "2023"]) {
  const r = simulate(D.byDistrict[y], { system: "district", method: "dhondt", threshold: 0 });
  const act = {};
  for (const d of Object.values(D.byDistrict[y])) for (const [k, n] of Object.entries(d.seats)) act[k] = (act[k] || 0) + n;
  const bad = Object.keys({ ...r, ...act }).filter((k) => (r[k] || 0) !== (act[k] || 0));
  if (y === "2019") {
    // Liike Nyt stilte i 2019 som valgmannsforening (stemmene ligger under «andre») og vant ett sete i Uusimaa
    check(bad.length === 2 && act.LIIKE === 1 && !r.LIIKE, "2019: d'Hondt treffer alle seter unntatt Liike Nyts sete i Uusimaa (valgmannsforening)");
    continue;
  }
  check(!bad.length, `${y}: d'Hondt i hver valgkrets gjenskaper setene${bad.length ? " – avvik: " + bad.map((k) => `${k} ${act[k] || 0}/${r[k] || 0}`).join(", ") : ""}`);
}
check(D.byDistrict["2023"]["13"].votes.VAS / sum(D.byDistrict["2023"]["13"].votes) > 0.09 && !D.byDistrict["2023"]["13"].seats.VAS, "2023: Vasemmistoliitto over 9 % i Lappi uten sete");
for (const system of ["regions", "national"]) check(sum(simulate(D.byDistrict["2023"], { system, method: "dhondt", threshold: 0 })) === 200, `2023: «${system}» fordeler 200 seter`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
