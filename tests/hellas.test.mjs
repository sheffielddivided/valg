// Kontrollerer dataene for Hellas mot kjente tall og fordelingsreglene.
// Kjør: node tests/hellas.test.mjs
import { readFileSync } from "node:fs";
import { simulate, slidingBonus } from "../land/hellas/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/hellas/data/hellas.json", import.meta.url)));
const O = JSON.parse(readFileSync(new URL("../land/hellas/data/omrader.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/hellas/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

check(D.elections.length === 20, "20 valg 1974–2023");
for (const e of D.elections) {
  const lv = e.lists.reduce((a, l) => a + l[3], 0);
  check(sum(e.seats) === 300 && e.lists.reduce((a, l) => a + l[4], 0) === 300 && lv === sum(e.votes) && lv === e.valid, `${e.id}: 300 seter, listene og partiene summerer likt`);
  const r = simulate(e, D.byDistrict[e.id], { system: "actual" });
  const bad = e.lists.filter((l) => (r[l[0]] || 0) !== l[4]).map((l) => l[1]);
  check(!bad.length, `${e.id}: reglene det året gir setene for alle lister${bad.length ? " – avvik: " + bad.join(", ") : ""}`);
}
const KJENT = {
  1974: { ND: 220, EK: 60, PASOK: 12, KKE: 8 },
  2009: { PASOK: 160, ND: 91, KKE: 21, LAOS: 15, SYN: 13 },
  "2012a": { ND: 108, SYN: 52, PASOK: 41, ANEL: 33, KKE: 26, XA: 21, DIMAR: 19 },
  "2015a": { SYN: 149, ND: 76, XA: 17, POTAMI: 17, KKE: 15, ANEL: 13, PASOK: 13 },
  2019: { ND: 158, SYN: 86, PASOK: 22, KKE: 15, EL: 10, MERA: 9 },
  "2023a": { ND: 146, SYN: 71, PASOK: 41, KKE: 26, EL: 16 },
  "2023b": { ND: 158, SYN: 47, PASOK: 32, KKE: 21, SPART: 12, EL: 12, NIKI: 10, PE: 8 },
};
for (const [y, o] of Object.entries(KJENT)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n), `${y}: setene per parti stemmer`);
check(slidingBonus(0.249) === 0 && slidingBonus(0.25) === 20 && slidingBonus(0.3) === 30 && slidingBonus(0.406) === 50, "Glidende bonus: 0 under 25 %, 20 ved 25 %, 30 ved 30 %, 50 ved 40 %");
for (const system of ["national", "b40", "b50", "sliding"]) check(D.elections.every((e) => sum(simulate(e, null, { system, method: "hare", threshold: 0.03 })) === 300), `«${system}» fordeler 300 seter i alle valg`);
check(simulate(E["2019"], null, { system: "national", method: "hare", threshold: 0.03 }).ND === 130, "2019 uten bonus: ND 130 seter");
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
check(ids.size === 59, "Kartet har 59 valgkretser");
for (const [y, o] of Object.entries(O)) {
  const ok = Object.keys(o).length === 59 && Object.keys(o).every((k) => ids.has(k)) && Object.values(o).every((d) => Math.abs(sum(d.v) - 100) < 0.6 && D.circles[y][d.d]);
  check(ok, `${y}: andeler for alle 59 områdene i kartet`);
}
for (const [y, bd] of Object.entries(D.byDistrict)) {
  const n = Object.keys(bd).length;
  const s = sum(Object.fromEntries(Object.entries(bd).map(([k, d]) => [k, sum(d.s)])));
  check(n >= 30 && s <= 288 && s === D.coverage[y].seter, `${y}: ${n} valgkretser med ${s} seter`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
