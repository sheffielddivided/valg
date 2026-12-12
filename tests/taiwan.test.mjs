// Kontrollerer dataene for Taiwan mot de offisielle setetallene (CEC) og simulatoren for blandede systemer.
// Kjør: node tests/taiwan.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../assets/js/blandetsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/taiwan/data/taiwan.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/taiwan/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] || 0) === (b[k] || 0));
const show = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");

const OFF = {
  1995: { KMT: 85, DPP: 54, NP: 21, IND: 4 },
  1998: { KMT: 123, DPP: 70, IND: 12, NP: 11, OTH: 9 },
  2001: { DPP: 87, KMT: 68, PFP: 46, TSU: 13, IND: 9, NP: 1, OTH: 1 },
  2004: { DPP: 89, KMT: 79, PFP: 34, TSU: 12, NPSU: 6, IND: 4, NP: 1 },
  2008: { KMT: 81, DPP: 27, NPSU: 3, IND: 1, PFP: 1 },
  2012: { KMT: 64, DPP: 40, PFP: 3, TSU: 3, NPSU: 2, IND: 1 },
  2016: { DPP: 68, KMT: 35, NPP: 5, PFP: 3, IND: 1, NPSU: 1 },
  2020: { DPP: 61, KMT: 38, IND: 5, TPP: 5, NPP: 3, TSP: 1 },
  2024: { KMT: 52, DPP: 51, TPP: 8, IND: 2 },
};
for (const [y, off] of Object.entries(OFF)) {
  const e = E[y];
  check(e && same(e.seats, off), `${y}: seter ${e && show(e.seats)}`);
  check(sum(e.seats) === e.seatsTotal && e.seatsTotal === (y === "1995" ? 164 : +y < 2008 ? 225 : 113), `${y}: ${e.seatsTotal} seter totalt`);
  const tierSum = {};
  for (const t of Object.values(e.tiers)) for (const [k, v] of Object.entries(t.seats)) tierSum[k] = (tierSum[k] || 0) + v;
  check(same(tierSum, e.seats), `${y}: delene summerer til setene`);
  const kk = D.divisions[y];
  const won = {};
  for (const k of kk) for (const c of k.c) if (c[3]) won[c[1]] = (won[c[1]] || 0) + 1;
  check(same(won, e.tiers.d.seats), `${y}: kretsvinnerne summerer til kretssetene`);
  check(kk.every((k) => k.c.filter((c) => c[3]).length === k.m), `${y}: hver krets har riktig antall valgte`);
  for (const system of ["actual", "pr", "smd"]) {
    const r = simulate(e, kk, { system, method: "hare", threshold: 0.05 });
    const want = system === "smd" ? e.tiers.d.n : e.seatsTotal;
    check(r.total === want && sum(r.seats) === want, `${y}: simulator ${system} gir ${want} seter`);
  }
  const m = simulate(e, kk, { system: "mmp", method: "sainte-lague", threshold: 0.05 });
  check(m.total >= e.seatsTotal && sum(m.seats) === m.total, `${y}: kompenserende gir minst ${e.seatsTotal} seter (${m.total})`);
}
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
const st = new Set(Object.values(D.divisions).flat().map((k) => k.st).filter((s) => s !== "ABO" && s !== "LIE"));
check([...st].every((s) => ids.has(s)), `kartet har alle ${st.size} fylkene med kretser`);
console.log(fail ? `${fail} feil` : "Alle kontroller OK");
process.exit(fail ? 1 : 0);
