// Kontrollerer dataene for USA mot offisielle tall.
// Kjør: node tests/usa.test.mjs
import { readFileSync } from "node:fs";
import { simulate, electoral } from "../land/usa/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/usa/data/usa.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/usa/data/distrikter.json", import.meta.url)));
const H = Object.fromEntries(D.house.map((e) => [e.year, e]));
const P = Object.fromEntries(D.president.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

for (const e of D.house) check(sum(e.seats) === 435, `${e.year}: ${sum(e.seats)} seter i Representantenes hus`);
// Offisielle setetall (Clerk of the House) ved valget
const OFF = { 1976: [292, 143], 2006: [233, 202], 2008: [257, 178], 2010: [193, 242], 2012: [201, 234], 2014: [188, 247], 2016: [194, 241], 2020: [222, 213], 2022: [213, 222], 2024: [215, 220] };
for (const [y, [d, r]] of Object.entries(OFF)) check(H[y].seats.D === d && H[y].seats.R === r, `${y}: D ${H[y].seats.D} / R ${H[y].seats.R} (offisielt ${d} / ${r})`);
// Valgmannskollegiet (lovede valgmenn)
const EC = { 1976: [297, 241], 1980: [49, 489], 1984: [13, 525], 1988: [112, 426], 1992: [370, 168], 1996: [379, 159], 2000: [267, 271],
  2004: [252, 286], 2008: [365, 173], 2012: [332, 206], 2016: [232, 306], 2020: [306, 232], 2024: [226, 312] };
for (const [y, [d, r]] of Object.entries(EC)) check(P[y].ev.D === d && P[y].ev.R === r, `${y}: valgmenn D ${P[y].ev.D} / R ${P[y].ev.R} (offisielt ${d} / ${r})`);
// Distriktsfilen 2024
const w = {};
for (const d of Object.values(K)) w[d.w] = (w[d.w] || 0) + 1;
check(Object.keys(K).length === 435 && w.D === 215 && w.R === 220, "2024: 435 distrikter, vinnerne summerer seg til setene");
// Simulatorene bevarer antall seter og valgmenn
check(sum(simulate(H[2024], { system: "state", method: "sainte-lague", threshold: 0 })) === 435, "2024: forholdstall per delstat gir 435 seter");
check(sum(simulate(H[2024], { system: "fra", method: "sainte-lague", threshold: 0 })) === 435, "2024: flermannskretser gir 435 seter");
check(sum(electoral(P[2024], "proportional")) === 538, "2024: forholdsmessige valgmenn gir 538");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
