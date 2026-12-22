// Kontrollerer dataene for Argentina mot kjente tall, fordelingsreglene og regimeperiodene.
// Kjør: node tests/argentina.test.mjs
import { readFileSync } from "node:fs";
import { simulate, byRoll } from "../land/argentina/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "../land/argentina/perioder.js";

const les = (f) => JSON.parse(readFileSync(new URL(`../land/argentina/data/${f}`, import.meta.url)));
const D = les("argentina.json");
const O = les("omrader.json");
const P = les("president.json");
const K = les("kart.json");
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// ---------- Deputertkammeret ----------
check(D.elections.length === 22, "22 valg til Deputertkammeret 1983–2025");
const avvik = [];
let kretsvalg = 0;
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  const ventet = e.year === 1983 ? 254 : (e.year - 1983) % 4 === 0 && e.year >= 1991 ? 130 : 127;
  const kretser = Object.values(bd);
  const ok = e.seatsTotal === ventet && sum(e.seats) === ventet && kretser.reduce((a, d) => a + sum(d.s), 0) === ventet;
  const lv = e.lists.reduce((a, l) => a + l[3], 0);
  const kv = kretser.reduce((a, d) => a + sum(d.v), 0);
  check(ok && lv === e.valid && kv === e.valid && sum(e.votes) === e.valid && kretser.length === (e.year === 1987 ? 23 : 24), `${e.id}: ${ventet} seter, og listene, gruppene og kretsene summerer likt`);
  check(kretser.every((d) => d.el > d.vo && d.vo >= sum(d.v)) && e.turnout > 60 && e.turnout < 90, `${e.id}: manntall > avgitte ≥ gyldige i alle kretser`);
  for (const [c, d] of Object.entries(bd)) {
    kretsvalg++;
    const r = simulate({ seatsTotal: sum(d.s) }, { [c]: d }, { system: "actual" });
    if ([...new Set([...Object.keys(r), ...Object.keys(d.s)])].some((k) => (r[k] || 0) !== (d.s[k] || 0))) avvik.push(`${e.id}-${c}`);
  }
}
check(kretsvalg === 527 && avvik.join() === "1993-06", `d'Hondt og 3 % av manntallet gir setene for alle lister i 526 av 527 provinsvalg (avvik: ${avvik.join(", ")})`);
const KJENT = { 1983: { UCR: 129, PJ: 111 }, 1985: { UCR: 65 }, 1999: { ALI: 59, PJ: 50 }, 2011: { PJ: 77 }, 2017: { PRO: 61 }, 2023: { PJ: 51, LLA: 35, PRO: 31 }, 2025: { LLA: 64, PJ: 45, VEN: 3 } };
for (const [y, o] of Object.entries(KJENT)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n), `${y}: kjente setetall stemmer`);
for (const system of ["district", "roll", "national"]) check(D.elections.every((e) => sum(simulate(e, D.byDistrict[e.id], { system, method: "dhondt", threshold: 0.03 })) === e.seatsTotal), `«${system}» fordeler alle setene i alle valg`);
const br = byRoll(D.byDistrict["2025"], 127);
check(sum(br) === 127 && br["06"] > 35 && Math.min(...Object.values(br)) === 1, "Seter etter manntall: Buenos Aires-provinsen får flere enn 35, ingen provins null");
const tot = Object.fromEntries(Object.keys(D.byDistrict["2025"]).map((c) => [c, sum(D.byDistrict["2025"][c].s) + sum(D.byDistrict["2023"][c].s)]));
const smaa = Object.keys(tot).filter((c) => tot[c] === 5);
check(sum(tot) === 257 && Math.min(...Object.values(tot)) === 5 && smaa.length === 10, "Hele kammeret: 257 seter, minst fem per krets, ti kretser med fem");

// ---------- presidentvalgene ----------
check(P.elections.length === 21, "21 presidentvalg 1916–2023");
for (const e of P.elections) {
  const v = e.cands.reduce((a, c) => a + c.v, 0) + e.other;
  const n = Object.keys(e.prov).length;
  check(v === e.valid && e.other >= 0 && e.valid < e.electorate && VILKAAR[e.id] && TYPER[VILKAAR[e.id][0]] && n === (e.date < "1951" ? 15 : ["1958", "1963"].includes(e.id) ? 23 : 24), `${e.id}: kandidatene summerer til de gyldige stemmene, ${n} provinser`);
  const vinner = e.cands[0];
  const ps = Object.values(e.prov).reduce((a, p) => a + (p[vinner.k] || 0), 0);
  check(Math.abs(ps / vinner.v - 1) < 0.03, `${e.id}: provinstallene for ${vinner.n} summerer til landstallet`);
}
const andel = (id, k) => { const e = P.elections.find((q) => q.id === id); return Math.round((e.cands.find((c) => c.k === k).v / e.valid) * 1000) / 10; };
check(andel("1946", "peron") === 53.7 && andel("1963", "illia") === 31.9 && andel("1973b", "peron") === 61.9 && andel("1983", "alfonsin") === 51.7 && andel("2003", "n-kirchner") === 22.2 && andel("2011", "c-kirchner") === 54.1, "Kjente presidentresultater stemmer");
const r2 = (id) => { const e = P.elections.find((q) => q.id === id); return Object.fromEntries(e.cands.filter((c) => c.v2).map((c) => [c.k, c.v2])); };
check(r2("2015").macri === 12988349 && r2("2023").milei === 14554560, "Andre runde i 2015 og 2023");
check(P.blank.find((b) => b.id === "d1957").b > 24 && P.blank.find((b) => b.id === "d1960").b > 24 && P.blank.find((b) => b.id === "p1963").b > 19, "Blanke stemmer 1957, 1960 og 1963");
check(P.vdem[0][0] === 1853 && P.vdem.at(-1)[0] === 2025 && P.vdem.length === 173, "V-Dem uten hull 1853–2025");

// ---------- regimeperiodene ----------
check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)), "Periodene henger sammen uten hull eller overlapp");
check(KUPP.length === 6 && KUPP.every((k) => k.dato < k.valg && PERIODER.some((p) => p.type === "militær" && Math.abs(new Date(p.fra) - new Date(k.dato)) < 10 * 864e5)), "Hvert av de seks kuppene innleder en periode med militærstyre");
check(PERIODER.filter((p) => p.type === "militær").length === 6 && Math.abs(militaeraar() - 23.2) < 0.3, `Militærstyre i ${militaeraar().toFixed(1)} år`);
const snitt = (t) => { const v = P.vdem.filter(([y]) => PERIODER.some((p) => p.type === t && +p.fra.slice(0, 4) < y && y < +p.til.slice(0, 4))).map((r) => r[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
check(snitt("militær") < snitt("begrenset") && snitt("begrenset") < snitt("demokrati"), "V-Dems indeks er lavest under militærstyre og høyest i de åpne periodene");

// ---------- kart ----------
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
check(ids.size === 24, "Kartet har 24 kretser");
check(D.elections.every((e) => Object.keys(O[e.id]).every((k) => ids.has(k) && O[e.id][k].d === k) && Object.keys(O[e.id]).length === Object.keys(D.byDistrict[e.id]).length), "Kartdata for alle kretser i alle valg");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
