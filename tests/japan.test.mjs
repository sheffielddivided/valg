// Kontrollerer dataene for Japan mot de offisielle setetallene (MIC) og simulatoren for blandede systemer.
// Kjør: node tests/japan.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../assets/js/blandetsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/japan/data/japan.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/japan/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] || 0) === (b[k] || 0));
const show = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");

// Offisielle seter (kretser + lister). OTH er små partier; i 2024 er Japans konservative parti (CON) eget parti.
const OFF = {
  2009: { CDP: 308, LDP: 119, KOM: 21, JCP: 9, SDP: 7, YP: 5, OTH: 5, IND: 6 },
  2012: { LDP: 294, CDP: 57, ISH: 54, KOM: 31, YP: 18, JCP: 8, SDP: 2, OTH: 11, IND: 5 },
  2014: { LDP: 290, CDP: 73, ISH: 41, KOM: 35, JCP: 21, SDP: 2, OTH: 4, IND: 9 },
  2017: { LDP: 281, CDP: 54, KIB: 50, KOM: 29, JCP: 12, ISH: 11, SDP: 2, IND: 26 },
  2021: { LDP: 259, CDP: 96, ISH: 41, KOM: 32, DPFP: 11, JCP: 10, REI: 3, SDP: 1, IND: 12 },
  2024: { LDP: 191, CDP: 148, ISH: 38, DPFP: 28, KOM: 24, REI: 9, JCP: 8, SAN: 3, CON: 3, SDP: 1, IND: 12 },
  2026: { LDP: 315, CRA: 49, ISH: 36, DPFP: 28, SAN: 15, TMR: 11, JCP: 4, REI: 1, OTH: 1, IND: 5 },
};
const KRETSER = { 2009: 300, 2012: 300, 2014: 295, 2017: 289, 2021: 289, 2024: 289, 2026: 289 };
const LISTE = { 2009: 180, 2012: 180, 2014: 180, 2017: 176, 2021: 176, 2024: 176, 2026: 176 };
for (const [y, off] of Object.entries(OFF)) {
  const e = E[y];
  check(e && same(e.seats, off), `${y}: seter ${e && show(e.seats)}`);
  const kk = D.divisions[y];
  check(kk.length === KRETSER[y] && e.tiers.l.n === LISTE[y], `${y}: ${KRETSER[y]} kretser og ${LISTE[y]} listeseter`);
  check(kk.every((k) => k.c.filter((c) => c[3]).length === 1 && k.c[0][3] === 1 && k.c.every((c) => c[2] <= k.c[0][2])), `${y}: hver krets har én vinner med flest stemmer`);
  const won = {};
  for (const k of kk) for (const c of k.c) if (c[3]) won[c[1]] = (won[c[1]] || 0) + 1;
  check(same(won, e.tiers.d.seats), `${y}: kretsvinnerne summerer til kretssetene`);
  const blokk = {};
  for (const v of Object.values(e.blockSeats)) for (const [n, x] of Object.entries(v)) { const c = D.partyOf[n] || "OTH"; blokk[c] = (blokk[c] || 0) + x; }
  check(same(blokk, e.tiers.l.seats) && Object.keys(e.blockSeats).length === 11, `${y}: listesetene i de 11 blokkene summerer til listesetene`);
  check(Object.keys(e.regions).length === 47, `${y}: listestemmer for alle 47 prefekturene`);
  for (const system of ["actual", "pr", "smd"]) {
    const r = simulate(e, kk, { system, method: "dhondt", threshold: 0 });
    const want = system === "smd" ? e.tiers.d.n : e.seatsTotal;
    check(r.total === want && sum(r.seats) === want, `${y}: simulator ${system} gir ${want} seter`);
  }
}
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
check(ids.size === 47, "kartet har alle 47 prefekturene");
console.log(fail ? `${fail} feil` : "Alle kontroller OK");
process.exit(fail ? 1 : 0);
