// Kontrollerer dataene for Polen mot offisielle tall og fordelingsreglene.
// Kjør: node tests/polen.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/polen/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/polen/data/polen.json", import.meta.url)));
const O = JSON.parse(readFileSync(new URL("../land/polen/data/omrader.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/polen/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

check(D.elections.length === 10, "10 valg 1991–2023");
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  const n = Object.keys(bd).length;
  const dist = sum(Object.fromEntries(Object.entries(bd).map(([k, d]) => [k, sum(d.s)])));
  const nat = e.nat ? sum(e.nat) : 0;
  const nExp = e.year === 1991 ? 37 : e.year < 2001 ? 52 : 41;
  check(sum(e.seats) === 460 && dist + nat === 460 && n === nExp && (e.year < 2001 ? nat === 69 : !nat), `${e.id}: 460 seter, ${n} kretser${nat ? ` + ${nat} fra landslistene` : ""}`);
  const lv = e.lists.reduce((a, l) => a + l[3], 0);
  const dv = Object.values(bd).reduce((a, d) => a + sum(d.v), 0);
  check(lv === sum(e.votes) && lv === dv, `${e.id}: listene, gruppene og kretsene summerer likt (${lv})`);
  if (e.year === 1991) continue;
  const r = simulate(e, bd, { system: "actual" });
  const bad = e.lists.filter((l) => (r[l[0]] || 0) !== l[4]).map((l) => l[1]);
  check(!bad.length, `${e.id}: reglene det året gjenskaper setene for alle lister${bad.length ? " – avvik: " + bad.join(", ") : ""}`);
}
const OFF = {
  2015: { PIS: 235, KO: 138, KUK: 42, N: 28, PSL: 16, MN: 1 },
  2019: { PIS: 235, KO: 134, SLD: 49, PSL: 30, KON: 11, MN: 1 },
  2023: { PIS: 194, KO: 157, TD: 65, SLD: 26, KON: 18 },
};
for (const [y, o] of Object.entries(OFF)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n) && sum(E[y].seats) === sum(o), `${y}: setene per parti stemmer`);
check(Math.abs(E["2023"].turnout - 74.38) < 0.05 && Math.abs(E["2015"].turnout - 50.92) < 0.2, "Valgdeltakelsen 2015 og 2023 stemmer");
// ZL i 2015 var en koalisjon under 8 %.
const zl = E["2015"].lists.find((l) => l[2] === "SLD");
check(zl[6] === 1 && zl[4] === 0 && zl[3] / E["2015"].valid > 0.075, "2015: Zjednoczona Lewica er koalisjon med 7,55 % og ingen seter");
for (const system of ["district", "national"]) for (const y of ["1993", "2023"]) check(sum(simulate(E[y], D.byDistrict[y], { system, method: "sainte-lague", threshold: 0.05 })) === 460, `${y}: «${system}» fordeler 460 seter`);
// Powiatene: summen er nær landstallene (uten utlandet), og kartet dekker dem.
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
for (const [y, o] of Object.entries(O)) {
  const tot = Object.values(o).reduce((a, d) => a + sum(d.v), 0);
  const share = tot / E[y].valid;
  const miss = Object.keys(o).filter((k) => !ids.has(k));
  const circ = new Set(Object.values(o).map((d) => d.d));
  check(share > 0.95 && share <= 1 && !miss.length && circ.size === 41, `${y}: ${Object.keys(o).length} powiater i 41 kretser, ${(share * 100).toFixed(1)} % av stemmene, alle i kartet${miss.length ? " – mangler: " + miss.join(", ") : ""}`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
