// Kontrollerer dataene for Tsjekkia mot offisielle tall og fordelingsreglene.
// Kjør: node tests/tsjekkia.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/tsjekkia/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/tsjekkia/data/tsjekkia.json", import.meta.url)));
const O = JSON.parse(readFileSync(new URL("../land/tsjekkia/data/omrader.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/tsjekkia/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

check(D.elections.length === 11, "11 valg 1990–2025");
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  const n = Object.keys(bd).length;
  const dist = sum(Object.fromEntries(Object.entries(bd).map(([k, d]) => [k, sum(d.s)])));
  const nat = e.nat ? sum(e.nat) : 0;
  check(sum(e.seats) === 200 && dist + nat === 200 && n === (e.year < 2002 ? 8 : 14), `${e.id}: 200 seter i ${n} kretser${nat ? ` (${nat} i andre skrutinium)` : ""}`);
  const lv = e.lists.reduce((a, l) => a + l[3], 0);
  const dv = Object.values(bd).reduce((a, d) => a + sum(d.v), 0);
  check(lv === sum(e.votes) && lv === dv, `${e.id}: listene, gruppene og kretsene summerer likt (${lv})`);
  const r = simulate(e, bd, { system: "actual" });
  const bad = e.lists.filter((l) => (r[l[0]] || 0) !== l[4]).map((l) => l[1]);
  check(!bad.length, `${e.id}: reglene det året gjenskaper setene for alle lister${bad.length ? " – avvik: " + bad.join(", ") : ""}`);
}
const OFF = {
  2017: { ANO: 78, ODS: 25, PIR: 22, SPD: 22, KSCM: 15, CSSD: 15, KDU: 10, TOP: 7, STAN: 6 },
  2021: { ANO: 72, ODS: 71, PIRSTAN: 37, SPD: 20 },
  2025: { ANO: 80, ODS: 52, STAN: 22, PIR: 18, SPD: 15, MOT: 13 },
};
for (const [y, o] of Object.entries(OFF)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n) && sum(E[y].seats) === 200, `${y}: setene per parti stemmer`);
check(Math.abs(E["2021"].turnout - 65.43) < 0.05 && Math.abs(E["2025"].turnout - 68.95) < 0.05, "Valgdeltakelsen 2021 og 2025 stemmer");
for (const system of ["district", "national"]) for (const y of ["1992", "2025"]) check(sum(simulate(E[y], D.byDistrict[y], { system, method: "dhondt", threshold: 0.05 })) === 200, `${y}: «${system}» fordeler 200 seter`);
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
for (const [y, o] of Object.entries(O)) {
  const tot = Object.values(o).reduce((a, d) => a + sum(d.v), 0);
  const share = tot / E[y].valid;
  const miss = Object.keys(o).filter((k) => !ids.has(k));
  check(Object.keys(o).length === 77 && share > 0.97 && share <= 1 && !miss.length && new Set(Object.values(o).map((d) => d.d)).size === 14, `${y}: 77 distrikter i 14 kretser, ${(share * 100).toFixed(1)} % av stemmene, alle i kartet`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
