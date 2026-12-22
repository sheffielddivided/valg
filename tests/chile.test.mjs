// Kontrollerer dataene for Chile mot kjente tall, fordelingsreglene og regimeperiodene.
// Kjør: node tests/chile.test.mjs
import { readFileSync } from "node:fs";
import { simulate, binominal, NYE, SETER as NYE_SETER } from "../land/chile/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "../land/chile/perioder.js";

const SETER = (y) => (y < 2017 ? 120 : 155);
const KRETSER = (y) => (y < 2017 ? 60 : 28);
const KART = (y) => (y < 2017 ? "k60" : "k28");
const KJENT = { 1989: { KONS: 69, HOY: 48, VEN: 2 }, 2009: { HOY: 58, KONS: 57 }, 2013: { KONS: 67, HOY: 49 }, 2017: { HOY: 72, FA: 20 }, 2021: { HOY: 53, FA: 37, KONS: 37, REP: 15, PDG: 6 }, 2025: { KONS: 61, REP: 42, HOY: 34, PDG: 14 } };

const les = (f) => JSON.parse(readFileSync(new URL(`../land/chile/data/${f}`, import.meta.url)));
const D = les("chile.json");
const O = les("omrader.json");
const P = les("president.json");
const K = les("kart.json");
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

// ---------- Deputertkammeret ----------
check(D.elections.map((e) => e.id).join() === "1989,1993,1997,2001,2005,2009,2013,2017,2021,2025", "10 valg 1989–2025");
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
check(kretsvalg === 504 && avvik.join() === "", `Reglene gjenskaper setene for alle lister i ${kretsvalg - avvik.length} av ${kretsvalg} kretsvalg${avvik.length ? ` (avvik: ${avvik.join(", ")})` : ""}`);
for (const [y, o] of Object.entries(KJENT)) check(Object.entries(o).every(([k, n]) => E[y].seats[k] === n), `${y}: kjente setetall stemmer`);
for (const system of ["reform", "district", "national"]) check(D.elections.every((e) => sum(simulate(e, D.byDistrict[e.id], { system, method: "dhondt", threshold: 0.03 })) === e.seatsTotal), `«${system}» fordeler alle setene i alle valg`);
check(D.elections.filter((e) => e.year < 2017).every((e) => Object.values(D.byDistrict[e.id]).every((d) => likt(binominal(d.v), d.s))), "Tomannsregelen gir setene i alle kretser til 2013");
check(sum(NYE_SETER) === 155 && Object.values(NYE).flat().sort((a, b) => a - b).join() === Array.from({ length: 60 }, (_, i) => i + 1).join(), "Reformen: 155 seter, og hver gammel krets inngår i én ny");
check(D.elections.every((e) => sum(D.partiseter[e.id]) === e.seatsTotal) && D.partiseter[1989].PDC === 38 && D.partiseter[2025].Republikanerne === 31, "Partienes seter summerer til kammeret");

// ---------- presidentvalgene ----------
check(P.elections.length === 20, "20 presidentvalg 1925–2025");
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
check(andel("1932", "A. Alessandri") === 55 && andel("1964", "Frei Montalva") === 56.1 && andel("1970", "Allende") === 36.6 && andel("1989", "Aylwin") === 55.2 && andel("2021", "Boric", "v2") === 55.9 && andel("2025", "J.A. Kast", "v2") === 58.2, "Kjente presidentresultater stemmer");
check(P.vdem[0][0] <= +PERIODER[0].fra.slice(0, 4) && P.vdem.at(-1)[0] === 2025 && P.vdem.every((d, i) => !i || d[0] === P.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");

// ---------- regimeperiodene ----------
check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(KUPP.length === 4 && KUPP.every((k) => k.dato < k.valg && PERIODER.some((p) => p.type === "militær" && p.fra <= k.dato && k.dato < p.til)), "Alle kuppene ligger i en periode der makten var tatt ved kupp");
check(KUPP.every((k) => k.valg < "1925" || P.elections.some((e) => e.date === k.valg)), "Neste presidentvalg i kupptabellen finnes i dataene");
check(Math.abs(militaeraar() - 22.5) < 0.1, `Makten tatt ved kupp i ${militaeraar().toFixed(1)} år`);
const snitt = (t) => { const v = P.vdem.filter(([y]) => PERIODER.some((p) => p.type === t && +p.fra.slice(0, 4) < y && y < +p.til.slice(0, 4))).map((r) => r[1]); return v.reduce((a, b) => a + b, 0) / v.length; };
check(snitt("militær") < snitt("begrenset") && snitt("begrenset") < snitt("demokrati"), "V-Dems indeks er lavest der makten var tatt ved kupp og høyest i de åpne periodene");

// ---------- kart ----------
const ids = (o) => new Set(K.objects[o].geometries.map((g) => g.id));
check(D.elections.every((e) => { const i = ids(KART(e.year)); return Object.keys(D.byDistrict[e.id]).every((k) => i.has(k)) && likt(Object.fromEntries(Object.keys(O[e.id]).map((k) => [k, 1])), Object.fromEntries(Object.keys(D.byDistrict[e.id]).map((k) => [k, 1]))); }), "Kartet og kartdataene dekker alle kretsene i alle valg");
check(P.elections.every((e) => Object.keys(e.prov ?? {}).every((k) => ids(e.inndeling ?? "k").has(k))), "Kartet dekker alle områdene i presidentvalgene");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
