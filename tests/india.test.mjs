// Kontrollerer dataene for India mot kjente tall, valgreglene, periodene og kartet.
// Kjør: node tests/india.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/india/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, VENDEPUNKT } from "../land/india/perioder.js";

const SETER = { 1952: 489, 1957: 494, 1962: 494, 1967: 520, 1971: 518, 1977: 542, 1980: 529, 1984: 541, 1989: 529, 1991: 534, 1996: 543, 1998: 543, 1999: 543, 2004: 543, 2009: 543, 2014: 543, 2019: 543, 2024: 543 };
const KJENT = { 1952: { INC: 364 }, 1957: { INC: 371 }, 1967: { INC: 283 }, 1971: { INC: 352 }, 1977: { JNP: 295, INC: 154 }, 1980: { INC: 353 }, 1984: { INC: 414, TDP: 30, BJP: 2 }, 1989: { INC: 197, JD: 143, BJP: 85 }, 1996: { BJP: 161, INC: 140 }, 1998: { BJP: 182, INC: 141 }, 1999: { BJP: 182, INC: 114 },
  2004: { INC: 145, BJP: 138, CPM: 43, SP: 36 }, 2009: { INC: 206, BJP: 116, SP: 23, BSP: 21 }, 2014: { BJP: 282, INC: 44, ADMK: 37, TMC: 34, BJD: 20 }, 2019: { BJP: 303, INC: 52, DMK: 24, YSRCP: 22, TMC: 22 }, 2024: { BJP: 240, INC: 99, SP: 37, TMC: 29, DMK: 22, TDP: 16, JDU: 12 } };
const STEMMER = { 2004: 389779784, 2014: 553802946, 2019: 614172823, 2024: 645362531 };

const les = (f) => JSON.parse(readFileSync(new URL(`../land/india/data/${f}`, import.meta.url)));
const [D, O, K, H] = ["india.json", "omrader.json", "kart.json", "historie.json"].map(les);
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));
const seter = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[4]]));
const fasit = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[3]]));

check(D.elections.map((e) => e.id).join() === Object.keys(SETER).join(), "18 valg 1951–2024");
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  check(e.seatsTotal === SETER[e.id] && sum(e.seats) === SETER[e.id] && sum(seter(e)) === SETER[e.id], `${e.id}: ${SETER[e.id]} seter`);
  check(sum(e.votes) === e.valid && sum(fasit(e)) === e.valid && e.voters < e.electorate && Math.abs((e.voters / e.electorate) * 100 - e.turnout) < 0.02, `${e.id}: listene og gruppene summerer likt, og deltakelsen stemmer med manntallet`);
  if (KJENT[e.id]) check(Object.entries(KJENT[e.id]).every(([k, n]) => seter(e)[k] === n), `${e.id}: kjente setetall stemmer`);
  check(likt(simulate(e, bd, { system: "actual" }), seter(e)), `${e.id}: reglene i valget gir setene`);
  for (const system of bd ? ["delstat", "national"] : ["national"]) for (const threshold of [0, 0.05]) check(sum(simulate(e, bd, { system, method: "sainte-lague", threshold })) === e.seatsTotal, `${e.id}: «${system}» fordeler alle setene med ${threshold * 100} % grense`);
  if (!bd) continue;
  const kretser = Object.values(bd);
  const v = {};
  for (const d of kretser) for (const [k, n] of Object.entries(d.v)) v[k] = (v[k] || 0) + n;
  check(kretser.length === 543 && kretser.every((d) => sum(d.s) === 1), `${e.id}: 543 kretser med ett sete hver`);
  check(sum(v) === e.valid && (!STEMMER[e.id] || e.valid === STEMMER[e.id]), `${e.id}: kretsene summerer til landstallet`);
  // «Andre partier» og de uavhengige er flere kandidater og kan til sammen ha flere stemmer enn vinneren.
  check(kretser.every((d) => !sum(d.v) || Object.entries(d.v).every(([k, n]) => k === "ANDRE" || (k === "IND" && !d.s.IND) || n <= d.v[Object.keys(d.s)[0]])), `${e.id}: flest stemmer gir setet i alle kretser`);
  check(kretser.filter((d) => !sum(d.v)).length === (e.id === "2024" ? 1 : 0) && kretser.every((d) => !sum(d.v) || (d.m >= 0 && d.m < 100)), `${e.id}: marginer i alle omstridte kretser`);
  check(kretser.every((d) => d.t == null || (d.t > 8 && d.t < 100)), `${e.id}: rimelig deltakelse i alle kretser`);
}
const pst = (y, k) => { const e = D.elections.find((q) => q.id === y); return (e.votes[k] / e.valid) * 100; };
check(D.elections.every((e) => Object.entries(e.votes).every(([, n]) => n < e.valid / 2)), "Ingen partier har fått halvparten av stemmene");
check(D.elections.filter((e) => e.lists.some((l) => l[4] * 2 > e.seatsTotal)).length === 10 && Math.abs(pst("2014", "BJP") - 31) < 0.05, "Ti valg ga ett parti flertall, og BJP hadde 31,0 % i 2014");
check(D.elections.filter((e) => D.byDistrict[e.id]).every((e) => Object.values(simulate(e, D.byDistrict[e.id], { system: "delstat", method: "sainte-lague", threshold: 0 })).every((n) => n * 2 <= 543)), "Forholdsvalg i delstatene gir ingen flertall siden 2004");

check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(VENDEPUNKT.every((v, i) => /^\d{4}-\d\d-\d\d$/.test(v.dato) && (!i || v.dato > VENDEPUNKT[i - 1].dato)), "Vendepunktene er i rekkefølge");
check(H.vdem.at(-1)[0] === 2025 && H.vdem.every((d, i) => !i || d[0] === H.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");
for (const y of Object.keys(O)) {
  const ids = K.objects[y === "2024" ? "k2024" : "k2009"].geometries.map((g) => g.id).sort().join();
  const g = Object.fromEntries(D.elections.find((e) => e.id === y).lists.map((l) => [l[0], l[2]]));
  check(Object.entries(O[y]).every(([i, d]) => d.w === g[Object.keys(D.byDistrict[y][i].s)[0]]), `${y}: kartet farger etter partiet som fikk setet`);
  check(ids === Object.keys(D.byDistrict[y]).sort().join() && ids === Object.keys(O[y]).sort().join(), `${y}: kartet har de samme kretsene som dataene`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
