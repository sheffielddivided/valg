// Kontrollerer dataene for Brasil mot kjente tall, fordelingsreglene og regimeperiodene.
// Kjør: node tests/brasil.test.mjs
import { readFileSync } from "node:fs";
import { simulate, etterManntall } from "../land/brasil/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, KUPP, VILKAAR, kuppaar } from "../land/brasil/perioder.js";

const SETER = () => 513;
const KRETSER = () => 27;
const KART = () => "k";
const KJENT = { 1998: { DEM: 105, PSDB: 99, MDB: 83, PT: 59 }, 2002: { PT: 91 }, 2010: { PT: 86, MDB: 78 }, 2014: { PT: 69, MDB: 65 }, 2018: { PT: 56, PSL: 52 }, 2022: { PL: 98, PT: 69 }, 2026: { PL: 121, PT: 70 } };

const les = (f) => JSON.parse(readFileSync(new URL(`../land/brasil/data/${f}`, import.meta.url)));
const D = les("brasil.json");
const O = les("omrader.json");
const P = les("president.json");
const K = les("kart.json");
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

// ---------- Deputertkammeret ----------
check(D.elections.map((e) => e.id).join() === "1998,2002,2006,2010,2014,2018,2022,2026", "8 valg 1998–2026");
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
check(kretsvalg === 216 && avvik.join() === "2006-ES", `Reglene gjenskaper setene for alle lister i ${kretsvalg - avvik.length} av ${kretsvalg} kretsvalg${avvik.length ? ` (avvik: ${avvik.join(", ")})` : ""}`);
for (const [y, o] of Object.entries(KJENT)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n), `${y}: kjente setetall stemmer`);
for (const system of ["alone", "roll", "district", "national"]) check(D.elections.every((e) => sum(simulate(e, D.byDistrict[e.id], { system, method: "dhondt", threshold: 0.03 })) === e.seatsTotal), `«${system}» fordeler alle setene i alle valg`);
check(D.elections.every((e) => { const n = Object.values(D.byDistrict[e.id]).map((d) => sum(d.s)); return Math.min(...n) === 8 && Math.max(...n) === 70 && n.filter((x) => x === 8).length === 11; }), "Fra 8 til 70 seter per delstat, elleve delstater med åtte");
const em = etterManntall(D.byDistrict["2026"], 513);
check(sum(em) === 513 && em.SP > 100 && Math.min(...Object.values(em)) >= 1, "Seter etter manntall: São Paulo får flere enn 100");
const partier = (y) => E[y].lists.filter((l) => l[4]).length;
check(partier("2014") === 28 && partier("2018") === 30 && partier("2026") === 20, "28, 30 og 20 partier med sete i 2014, 2018 og 2026");

// ---------- presidentvalgene ----------
check(P.elections.length === 14, "14 presidentvalg 1945–2026");
for (const e of P.elections) {
  const v = e.cands.reduce((a, c) => a + c.v, 0) + e.other;
  const f = VILKAAR[e.id];
  check(v === e.valid && e.other >= 0 && (!e.electorate || e.valid < e.electorate) && f && TYPER[f[0]] && P.parties[e.cands[0].p], `${e.id}: kandidatene summerer til de gyldige stemmene`);
  for (const [felt, st] of [["prov", "v"], ["prov2", "v2"]]) {
    const prov = Object.values(e[felt] ?? {});
    if (!prov.length) continue;
    const størst = [...e.cands].filter((c) => c[st]).sort((a, b) => b[st] - a[st])[0];
    const ps = prov.reduce((a, p) => a + (p[størst.k] || 0), 0);
    check(Math.abs(ps / størst[st] - 1) < 0.03, `${e.id}${felt === "prov2" ? ", andre runde" : ""}: ${prov.length} områder, og tallene for ${størst.n} summerer til landstallet`);
  }
}
const andel = (id, k, st = "v") => { const e = P.elections.find((q) => q.id === id); return Math.round((e.cands.find((c) => c.n === k)[st] / (st === "v" ? e.valid : e.r2.valid)) * 1000) / 10; };
check(andel("1945", "Dutra") === 55.4 && andel("1960", "Quadros") === 48.3 && andel("1989", "Collor", "v2") === 53 && andel("1994", "Cardoso") === 54.3 && andel("2018", "J. Bolsonaro", "v2") === 55.1 && andel("2022", "Lula", "v2") === 50.9 && andel("2026", "Lula", "v2") === 51.8, "Kjente presidentresultater stemmer");
check(P.vdem[0][0] <= +PERIODER[0].fra.slice(0, 4) && P.vdem.at(-1)[0] === 2025 && P.vdem.every((d, i) => !i || d[0] === P.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");

// ---------- regimeperiodene ----------
check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(KUPP.length === 5 && KUPP.every((k) => k.dato < k.valg && PERIODER.some((p) => p.type === "militær" && p.fra <= k.dato && k.dato < p.til)), "Alle kuppene ligger i en periode der makten var tatt ved kupp");
check(KUPP.every((k) => k.valg < "1945" || P.elections.some((e) => e.date === k.valg)), "Neste presidentvalg i kupptabellen finnes i dataene");
check(Math.abs(kuppaar() - 37.9) < 0.1, `Makten tatt ved kupp i ${kuppaar().toFixed(1)} år`);
const snitt = (t) => { const v = P.vdem.filter(([y]) => PERIODER.some((p) => p.type === t && +p.fra.slice(0, 4) < y && y < +p.til.slice(0, 4))).map((r) => r[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
check(snitt("militær") < snitt("begrenset") && snitt("begrenset") < snitt("demokrati"), "V-Dems indeks er lavest der makten var tatt ved kupp og høyest i de åpne periodene");

// ---------- kart ----------
const ids = (o) => new Set(K.objects[o].geometries.map((g) => g.id));
check(D.elections.every((e) => { const i = ids(KART(e.year)); return Object.keys(D.byDistrict[e.id]).every((k) => i.has(k)) && likt(Object.fromEntries(Object.keys(O[e.id]).map((k) => [k, 1])), Object.fromEntries(Object.keys(D.byDistrict[e.id]).map((k) => [k, 1]))); }), "Kartet og kartdataene dekker alle kretsene i alle valg");
check(P.elections.every((e) => Object.keys(e.prov ?? {}).every((k) => ids(e.inndeling ?? "k").has(k))), "Kartet dekker alle områdene i presidentvalgene");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
