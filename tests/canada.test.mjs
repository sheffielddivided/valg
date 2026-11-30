// Kontrollerer dataene for Canada mot offisielle setetall.
// Kjør: node tests/canada.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/canada/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/canada/data/canada.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/canada/data/kretser.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// Underhusets størrelse
const SIZE = { 1867: 181, 1917: 235, 1949: 262, 1968: 264, 1979: 282, 1988: 295, 1997: 301, 2004: 308, 2015: 338, 2025: 343 };
for (const [y, n] of Object.entries(SIZE)) check(E[y].seatsTotal === n && sum(E[y].seats) === n, `${y}: ${E[y].seatsTotal} seter (offisielt ${n})`);
// Offisielle setetall for utvalgte valg
const OFF = {
  1958: { CON: 208, NDP: 8 },
  1984: { CON: 211, LIB: 40, NDP: 30 },
  1993: { LIB: 177, BQ: 54, REF: 52, NDP: 9, CON: 2 },
  2000: { LIB: 172, REF: 66, BQ: 38, NDP: 13, CON: 12 },
  2011: { CON: 166, NDP: 103, LIB: 34, BQ: 4, GRN: 1 },
  2015: { LIB: 184, CON: 99, NDP: 44, BQ: 10, GRN: 1 },
  2019: { LIB: 157, CON: 121, BQ: 32, NDP: 24, GRN: 3 },
  2021: { LIB: 160, CON: 119, BQ: 32, NDP: 25, GRN: 2 },
  2025: { LIB: 169, CON: 144, BQ: 22, NDP: 7, GRN: 1 },
};
for (const [y, o] of Object.entries(OFF)) {
  const bad = Object.entries(o).filter(([k, n]) => (E[y].seats[k] || 0) !== n);
  check(!bad.length, `${y}: ${bad.length ? "avviker: " + bad.map(([k, n]) => `${k} ${E[y].seats[k] || 0}/${n}`).join(", ") : "setene stemmer med de offisielle tallene"}`);
}
// Kretsfilen
check(Object.keys(K["2025"]).length === 343 && Object.keys(K["2021"]).length === 343, "343 kretser i 2025 og i omregningen av 2021");
const w = {};
for (const d of Object.values(K["2025"])) w[d.w] = (w[d.w] || 0) + 1;
check(Object.entries(E[2025].seats).every(([k, n]) => w[k] === n), "2025: kretsvinnerne summerer seg til setene");
// Simulatoren: provinsvis forholdstall bevarer antall seter per provins
const sim = simulate(E[2025], { system: "province", method: "sainte-lague", threshold: 0 });
check(sum(sim) === 343, `2025: provinsvis forholdstall gir ${sum(sim)} seter`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
