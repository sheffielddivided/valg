// Kontrollerer dataene for Botswana mot kjente tall, valgreglene, periodene og kartet.
// Kjør: node tests/botswana.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/botswana/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { MED_KART, PERIODER, VENDEPUNKT } from "../land/botswana/perioder.js";

const SETER = { 1965: 31, 1969: 31, 1974: 32, 1979: 32, 1984: 34, 1989: 34, 1994: 40, 1999: 40, 2004: 57, 2009: 57, 2014: 57, 2019: 57, 2024: 61 };
const KJENT = { 1965: { BDP: 28, BPP: 3 }, 1994: { BDP: 27, BNF: 13 }, 2009: { BDP: 45, BNF: 6, BCP: 4 }, 2014: { BDP: 37, UDC: 17, BCP: 3 }, 2019: { BDP: 38, UDC: 15, BPF: 3, AP: 1 }, 2024: { UDC: 36, BCP: 15, BPF: 5, BDP: 4 } };
const UTEN = { 1965: 3, 1969: 3, 1974: 4, 1979: 2, 1984: 1, 2004: 1 };
const INNDELING = [1965, 1974, 1984, 1994, 2004, 2014, 2024];

const les = (f) => JSON.parse(readFileSync(new URL(`../land/botswana/data/${f}`, import.meta.url)));
const [D, O, K, H] = ["botswana.json", "omrader.json", "kart.json", "historie.json"].map(les);
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

check(D.elections.map((e) => e.id).join() === Object.keys(SETER).join(), "13 valg 1965–2024");
for (const e of D.elections) {
  const kretser = Object.values(D.byDistrict[e.id]);
  const ls = Object.fromEntries(e.lists.map((l) => [l[0], l[4]]));
  check(kretser.length === SETER[e.id] && e.seatsTotal === kretser.length && sum(e.seats) === kretser.length && kretser.every((d) => sum(d.s) === 1), `${e.id}: ${kretser.length} kretser med ett sete hver`);
  check(sum(e.votes) === kretser.reduce((a, d) => a + sum(d.v), 0) && sum(e.votes) === e.lists.reduce((a, l) => a + l[3], 0) && Math.abs(sum(e.votes) / e.valid - 1) < 0.02 && e.voters < e.electorate, `${e.id}: kretsene, listene og gruppene summerer likt, og til landstallet innenfor to prosent`);
  check(likt(simulate(e, D.byDistrict[e.id], { system: "actual" }), ls), `${e.id}: flest stemmer gir setet i alle kretser`);
  check(kretser.filter((d) => !sum(d.v)).length === (UTEN[e.id] ?? 0) && e.walkover === (UTEN[e.id] ?? 0) && kretser.every((d) => sum(d.v) || d.s.BDP), `${e.id}: ${UTEN[e.id] ?? 0} kretser uten motkandidat, alle til BDP`);
  for (const system of ["samlet", "national"]) check(sum(simulate(e, D.byDistrict[e.id], { system, method: "sainte-lague", threshold: 0.03 })) === e.seatsTotal, `${e.id}: «${system}» fordeler alle setene`);
}
for (const [y, o] of Object.entries(KJENT)) { const e = D.elections.find((q) => q.id === y); check(Object.entries(o).every(([k, n]) => e.seats[k] === n), `${y}: kjente setetall stemmer`); }
const samlet = (y) => simulate(D.elections.find((e) => e.id === y), D.byDistrict[y], { system: "samlet" }).BDP;
check(samlet("2014") === 21 && D.elections.filter((e) => e.year < 2024 && samlet(e.id) <= e.seatsTotal / 2).map((e) => e.id).join() === "2014", "Samlet opposisjon ville bare ha tatt flertallet fra BDP i 2014 (21 seter)");

check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(VENDEPUNKT.every((v, i) => /^\d{4}-\d\d-\d\d$/.test(v.dato) && (!i || v.dato > VENDEPUNKT[i - 1].dato)), "Vendepunktene er i rekkefølge");
check(H.vdem.at(-1)[0] === 2025 && H.vdem.every((d, i) => !i || d[0] === H.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");

const avvik = [];
for (const e of D.elections.filter((q) => MED_KART.includes(q.year))) {
  const obj = K.objects[`k${INNDELING.filter((y) => y <= e.year).at(-1)}`];
  const ids = obj ? obj.geometries.map((g) => g.id).sort().join() : "";
  if (ids !== Object.keys(D.byDistrict[e.id]).sort().join() || ids !== Object.keys(O[e.id]).sort().join()) avvik.push(e.id);
}
check(!avvik.length, `Kartet har nøyaktig de samme kretsene som dataene i valgene ${MED_KART.join(", ")}${avvik.length ? ` (avvik: ${avvik})` : ""}`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
