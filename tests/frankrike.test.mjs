// Kontrollerer dataene for Frankrike mot offisielle tall.
// Kjør: node tests/frankrike.test.mjs
import { readFileSync } from "node:fs";
import { simulate, RULES_1986 } from "../land/frankrike/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/frankrike/data/frankrike.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/frankrike/data/kretser.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// Alle 577 kretser fra 1997 (1988 og 1993: 577 minus én krets som mangler i CDSP-filen).
for (const y of [1997, 2002, 2007, 2012, 2017, 2022, 2024]) check(E[y].seatsTotal === 577, `${y}: ${E[y].seatsTotal} kretser (577)`);
// Mandater per nuance-familie, summert fra innenriksdepartementets oversikter.
const OFF = {
  2017: { CEN: 368, DRO: 112, FN: 8, FI: 17, COM: 10, SOC: 45 },
  2022: { UNION: 131, FN: 89, DRO: 61 },
  2024: { UNION: 178, FN: 125, UXD: 17, CEN: 165, DRO: 39, DVD: 27 },
};
for (const [y, o] of Object.entries(OFF)) {
  const bad = Object.entries(o).filter(([k, n]) => (E[y].seats[k] || 0) !== n);
  check(!bad.length, `${y}: mandater ${bad.length ? "avviker: " + bad.map(([k, n]) => `${k} ${E[y].seats[k] || 0}/${n}`).join(", ") : "stemmer med de offisielle tallene"}`);
}
// Valgt i første omgang (offisielle tall).
const R1 = { 1958: 39, 2017: 4, 2022: 5, 2024: 76 };
for (const [y, n] of Object.entries(R1)) check(sum(E[y].seatsR1) === n, `${y}: ${sum(E[y].seatsR1)} valgt i første omgang (offisielt ${n})`);
// FN 1993 og 1986
check(!E[1993].seats.FN, "1993: FN uten mandater med 12,4 % av stemmene");
check(E[1986].seats.FN === 35, `1986: FN ${E[1986].seats.FN} mandater i Frankrike metropolitaine (offisielt 35)`);
// 1986-reglene i nettleseren gir det samme som byggeskriptet.
const s86 = simulate(E[1986], RULES_1986);
const keys = new Set([...Object.keys(s86), ...Object.keys(E[1986].seats)]);
check([...keys].every((k) => (s86[k] || 0) === (E[1986].seats[k] || 0)), "1986: departementsvise forholdstall gir samme fordeling i JS og Python");
// Kretsfilen: 577 kretser per år 2012–2024, og vinnerne summerer seg til mandattallene.
for (const y of [2012, 2017, 2022, 2024]) {
  const c = Object.values(K[y]);
  const w = {};
  for (const d of c) w[d.w] = (w[d.w] || 0) + 1;
  check(c.length === 577 && Object.entries(E[y].seats).every(([k, n]) => w[k] === n), `${y}: 577 kretser, vinnere = mandater`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
