// Kontrollerer dataene for Colombia mot kjente tall, fordelingsreglene og regimeperiodene.
// Kjør: node tests/colombia.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/colombia/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "../land/colombia/perioder.js";

const SETER = (y) => ({ 2002: 161, 2014: 163 })[y] ?? 162;
const KRETSER = (y) => (y === 2002 ? 33 : 34);
const KART = () => "k";
const KJENT = { 2002: { PLC: 54, PC: 21 }, 2006: { PLC: 35, U: 30, PC: 29, CR: 20 }, 2010: { U: 48, PC: 36, PLC: 36 }, 2014: { PLC: 39, U: 37, PC: 27, CD: 19 }, 2018: { PLC: 35, CD: 32, CR: 30 }, 2022: { PLC: 33, VEN: 32 }, 2026: { VEN: 42, CD: 29 } };

const les = (f) => JSON.parse(readFileSync(new URL(`../land/colombia/data/${f}`, import.meta.url)));
const D = les("colombia.json");
const O = les("omrader.json");
const P = les("president.json");
const K = les("kart.json");
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

// ---------- Representantenes hus ----------
check(D.elections.map((e) => e.id).join() === "2002,2006,2010,2014,2018,2022,2026", "7 valg 2002–2026");
const avvik = [];
let kretsvalg = 0;
for (const e of D.elections) {
  const kretser = Object.values(D.byDistrict[e.id]);
  const seter = SETER(e.year);
  const antall = KRETSER(e.year);
  const lv = e.lists.reduce((a, l) => a + l[3], 0);
  const ls = e.lists.reduce((a, l) => a + l[4], 0);
  const kv = kretser.reduce((a, d) => a + sum(d.v), 0);
  const ks = kretser.reduce((a, d) => a + sum(d.s), 0);
  check([e.seatsTotal, sum(e.seats), ls, ks].every((n) => n === seter) && kretser.length === antall, `${e.id}: ${seter} seter i ${antall} kretser, og listene, gruppene og kretsene summerer likt`);
  check([lv, kv, sum(e.votes)].every((n) => n === e.valid) && e.valid < e.voters && e.voters < e.electorate, `${e.id}: stemmene summerer til de gyldige, manntall > avgitte > gyldige`);
  for (const [c, d] of Object.entries(D.byDistrict[e.id])) {
    kretsvalg++;
    if (!likt(simulate({ year: e.year, seatsTotal: sum(d.s) }, { [c]: d }, { system: "actual" }), d.s)) avvik.push(`${e.id}-${c}`);
  }
}
check(kretsvalg === 237 && avvik.join() === "2022-1", `Reglene gjenskaper setene for alle lister i ${kretsvalg - avvik.length} av ${kretsvalg} kretsvalg${avvik.length ? ` (avvik: ${avvik.join(", ")})` : ""}`);
for (const [y, o] of Object.entries(KJENT)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n), `${y}: kjente setetall stemmer`);
for (const system of ["ny", "district", "national"]) check(D.elections.every((e) => sum(simulate(e, D.byDistrict[e.id], { system, method: "dhondt", threshold: 0.03 })) === e.seatsTotal), `«${system}» fordeler alle setene i alle valg`);
const partier = (y) => E[y].lists.filter((l) => l[4]).length;
check(partier("2002") === 38 && partier("2010") === 13 && partier("2026") === 32, "38, 13 og 32 lister med sete i 2002, 2010 og 2026");
check(Object.values(D.byDistrict["2002"]).reduce((a, d) => a + sum(Object.fromEntries(Object.entries(d.p).map(([k, l]) => [k, l.length]))), 0) === 594, "594 enkeltlister i 2002");

// ---------- presidentvalgene ----------
check(P.elections.length === 28, "28 presidentvalg 1914–2026");
for (const e of P.elections) {
  const v = e.cands.reduce((a, c) => a + c.v, 0) + e.other;
  const f = VILKAAR[e.id];
  check(v === e.valid && e.other >= 0 && (!e.electorate || e.valid < e.electorate) && f && TYPER[f[0]] && P.parties[e.cands[0].p], `${e.id}: kandidatene summerer til de gyldige stemmene`);
  for (const [felt, st] of [["prov", "v"], ["prov2", "v2"]]) {
    const prov = Object.values(e[felt] ?? {});
    if (!prov.length) continue;
    const størst = [...e.cands].filter((c) => c[st]).sort((a, b) => b[st] - a[st])[0];
    const ps = prov.reduce((a, p) => a + (p[størst.k] || 0), 0);
    check(Math.abs(ps / størst[st] - 1) < (["1990", "1998"].includes(e.id) ? 0.04 : 0.03), `${e.id}${felt === "prov2" ? ", andre runde" : ""}: ${prov.length} områder, og tallene for ${størst.n} summerer til landstallet`);
  }
}
const andel = (id, k, st = "v") => { const e = P.elections.find((q) => q.id === id); return Math.round((e.cands.find((c) => c.n === k)[st] / (st === "v" ? e.valid : e.r2.valid)) * 1000) / 10; };
check(andel("1930", "Olaya Herrera") === 44.9 && andel("1970", "M. Pastrana") === 41.2 && andel("2006", "Uribe") === 63.6 && andel("2010", "Santos", "v2") === 71.6 && andel("2022", "Petro", "v2") === 51.6 && andel("2026", "De la Espriella", "v2") === 50.5, "Kjente presidentresultater stemmer");
check(P.vdem[0][0] <= +PERIODER[0].fra.slice(0, 4) && P.vdem.at(-1)[0] === 2025 && P.vdem.every((d, i) => !i || d[0] === P.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");

// ---------- regimeperiodene ----------
check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(KUPP.length === 2 && KUPP.every((k) => k.dato < k.valg && PERIODER.some((p) => p.type === "militær" && p.fra <= k.dato && k.dato < p.til)), "Alle kuppene ligger i en periode der makten var tatt ved kupp");
check(KUPP.every((k) => k.valg < "1914" || P.elections.some((e) => e.date === k.valg)), "Neste presidentvalg i kupptabellen finnes i dataene");
check(Math.abs(militaeraar() - 5.1) < 0.1, `Makten tatt ved kupp i ${militaeraar().toFixed(1)} år`);
const snitt = (t) => { const v = P.vdem.filter(([y]) => PERIODER.some((p) => p.type === t && +p.fra.slice(0, 4) < y && y < +p.til.slice(0, 4))).map((r) => r[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
check(snitt("militær") < snitt("begrenset") && snitt("begrenset") < snitt("demokrati"), "V-Dems indeks er lavest der makten var tatt ved kupp og høyest i de åpne periodene");

// ---------- kart ----------
const ids = (o) => new Set(K.objects[o].geometries.map((g) => g.id));
check(D.elections.every((e) => { const i = ids(KART(e.year)); return Object.keys(D.byDistrict[e.id]).every((k) => i.has(k) || k === "88") && likt(Object.fromEntries(Object.keys(O[e.id]).map((k) => [k, 1])), Object.fromEntries(Object.keys(D.byDistrict[e.id]).map((k) => [k, 1]))); }), "Kartet og kartdataene dekker alle kretsene i alle valg");
check(P.elections.every((e) => Object.keys(e.prov ?? {}).every((k) => ids(e.inndeling ?? "k").has(k) || k === "88")), "Kartet dekker alle områdene i presidentvalgene");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
