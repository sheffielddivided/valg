// Kontrollerer dataene for Portugal mot offisielle tall og fordelingsreglene.
// Kjør: node tests/portugal.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/portugal/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/portugal/data/portugal.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/portugal/data/kommuner.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const SEATS = (y) => (y === "1976" ? 263 : +y < 1991 ? 250 : 230);

check(D.elections.length === 18, "18 valg 1976–2025");
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  const n = Object.keys(bd).length;
  const ok = sum(e.seats) === SEATS(e.id) && sum(Object.fromEntries(Object.entries(bd).map(([k, d]) => [k, sum(d.s)]))) === SEATS(e.id) && n === (e.id === "1976" ? 24 : 22);
  // d'Hondt i hver krets, på listene, skal gi nøyaktig de faktiske setene.
  const r = simulate(bd, { system: "district", method: "dhondt", threshold: 0 });
  const act = {};
  for (const d of Object.values(bd)) for (const [k, s] of Object.entries(d.s)) act[k] = (act[k] || 0) + s;
  const bad = Object.keys({ ...r, ...act }).filter((k) => (r[k] || 0) !== (act[k] || 0));
  check(ok && !bad.length, `${e.id}: ${SEATS(e.id)} seter i ${n} kretser, d'Hondt i hver krets gjenskaper setene${bad.length ? " – avvik: " + bad.join(", ") : ""}`);
  const lv = sum(Object.fromEntries(e.lists.map((l) => [l[0], l[3]])));
  check(lv === sum(e.votes) && lv === e.valid, `${e.id}: listene, gruppene og gyldige stemmer summerer likt (${lv})`);
}
// Offisielle seter 2025 (AD 88 + PSD/CDS/PPM på Azorene 3 = 91)
const OFF25 = { PSD: 91, CH: 60, PS: 58, IL: 9, L: 6, PCP: 3, BE: 1, PAN: 1, JPP: 1 };
check(Object.entries(OFF25).every(([k, n]) => E["2025"].seats[k] === n) && sum(E["2025"].seats) === 230, "2025: setene per parti stemmer");
const OFF22 = { PS: 120, PSD: 77, CH: 12, IL: 8, PCP: 6, BE: 5, L: 1, PAN: 1 };
check(Object.entries(OFF22).every(([k, n]) => E["2022"].seats[k] === n), "2022: setene per parti stemmer (PS rent flertall)");
check(E["1987"].seats.PSD === 148 && E["1991"].seats.PSD === 135 && E["2005"].seats.PS === 121, "1987, 1991 og 2005: flertallene stemmer");
// Utlandet har 2 + 2 seter fra 1979.
check(D.elections.every((e) => sum(D.byDistrict[e.id].EU.s) === 2 && sum(D.byDistrict[e.id].FE.s) === 2), "Utenlandskretsene har 2 seter hver i alle valg");
// Kommunene (MAIs foreløpige tall) summerer seg omtrent til de offisielle kretstallene i Portugal.
for (const [y, mun] of Object.entries(K)) {
  const bd = D.byDistrict[y];
  const byC = {};
  for (const m of Object.values(mun)) byC[m.d] = (byC[m.d] || 0) + sum(m.v);
  const home = Object.keys(byC).reduce((a, c) => a + sum(bd[c].v), 0);
  const dev = Math.abs(sum(byC) - home) / home;
  const off = Object.keys(byC).filter((c) => Math.abs(byC[c] - sum(bd[c].v)) > 0.05 * sum(bd[c].v));
  check(Object.keys(mun).length === 308 && Object.keys(byC).length === 20 && dev < 0.003 && !off.length, `${y}: 308 kommuner i de 20 kretsene i Portugal, avvik fra de offisielle tallene ${(dev * 100).toFixed(2)} %${off.length ? " – store avvik: " + off.join(", ") : ""}`);
}
for (const system of ["regions", "national"]) check(sum(simulate(D.byDistrict["2025"], { system, method: "dhondt", threshold: 0 })) === 230, `2025: «${system}» fordeler 230 seter`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
