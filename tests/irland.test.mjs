// Kontrollerer dataene for Irland mot offisielle tall og STV-reglene.
// Kjør: node tests/irland.test.mjs
import { readFileSync } from "node:fs";
import { simulate, actualSeats, transferEffect, contested, droop, topM } from "../land/irland/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/irland/data/irland.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/irland/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// Antall seter i Dáil ved hvert valg.
const SEATS = (y) => (y <= 1933 ? 153 : y <= 1944 ? 138 : y <= 1957 ? 147 : y <= 1973 ? 144 : y === 1977 ? 148 : y <= 2011 ? 166 : y === 2016 ? 158 : y === 2020 ? 160 : 174);
const CONS = { 1969: 42, 1973: 42, 1977: 42, 1981: 41, "1982a": 41, "1982b": 41, 1987: 41, 1989: 41, 1992: 41, 1997: 41, 2002: 42, 2007: 43, 2011: 43, 2016: 40, 2020: 39, 2024: 43 };

check(D.elections.length === 31, `31 valg 1923–2024 (${D.elections.length})`);
for (const e of D.elections) {
  const cons = D.cons[e.id];
  const ks = Object.values(cons);
  const seats = sum(e.seats);
  const nCons = CONS[e.id] ?? CONS[e.year];
  let bad = [];
  for (const k of ks) {
    const won = k.c.filter((c) => c[3]).length;
    if (won !== k.m) bad.push(`${k.n}: ${won}/${k.m} valgt`);
    if (contested(k)) {
      const v = k.c.reduce((a, c) => a + (c[2] || 0), 0);
      if (v !== k.v) bad.push(`${k.n}: stemmer ${v}/${k.v}`);
      // Formannen gjenvelges automatisk, så kvoten regnes på setene det faktisk konkurreres om.
      const mc = k.m - k.c.filter((c) => c[2] == null && c[3]).length;
      if (k.q && Math.abs(k.q - droop(k.v, mc)) > 2) bad.push(`${k.n}: kvote ${k.q}, Droop ${droop(k.v, mc)}`);
    }
  }
  check(seats === SEATS(e.year) && e.seatsTotal === seats && (!nCons || ks.length === nCons) && !bad.length,
    `${e.label}: ${seats} seter i ${ks.length} kretser, valgte, stemmer og kvote stemmer i hver krets${bad.length ? " – " + bad.slice(0, 4).join("; ") : ""}`);
  const act = actualSeats(cons);
  const same = Object.keys({ ...act, ...e.seats }).every((k) => (act[k] || 0) === (e.seats[k] || 0));
  const totals = ["topm", "district", "national"].every((system) => sum(simulate(cons, { system, method: "dhondt", threshold: 0 })) === seats);
  check(same && totals, `${e.label}: simuleringene fordeler alle ${seats} setene, og STV gir de faktiske`);
}

// Offisielle seter (formannen regnet til sitt parti).
const OFF = {
  2024: { FF: 48, SF: 39, FG: 38, LAB: 11, SD: 11, II: 4, PBP: 3, AON: 2, GRN: 1, IND: 16, OTH: 1 },
  2020: { FF: 38, SF: 37, FG: 35, GRN: 12, LAB: 6, SD: 6, PBP: 5, AON: 1, IND: 19, OTH: 1 },
  2016: { FG: 50, FF: 44, SF: 23, LAB: 7, PBP: 6, SD: 3, GRN: 2, IND: 19, OTH: 4 },
  2011: { FG: 76, LAB: 37, FF: 20, SF: 14 },
  2002: { FF: 81, FG: 31, LAB: 21, PD: 8, GRN: 6, SF: 5 },
  1977: { FF: 84, FG: 43, LAB: 18 }, // 17 valgt + formannen Seán Treacy (Labour)
  1951: { FF: 69, FG: 40, LAB: 16, CNP: 2, BND: 6 },
  1948: { FF: 68, FG: 31, LAB: 19, CNP: 10 }, // Labour 14 + National Labour 5
  1944: { FF: 76, FG: 30, LAB: 12 }, // Labour 8 + National Labour 4
  1938: { FF: 77, FG: 45, LAB: 9 },
  "1927a": { FG: 47, FF: 44, LAB: 22, NL: 8 },
};
for (const [y, o] of Object.entries(OFF)) {
  const bad = Object.entries(o).filter(([k, n]) => (E[y].seats[k] || 0) !== n).map(([k, n]) => `${k} ${E[y].seats[k] || 0}/${n}`);
  check(!bad.length, `${y}: setene per parti stemmer med de offisielle tallene${bad.length ? " – " + bad.join(", ") : ""}`);
}
// Andel førstepreferanser 2024 (offisielt: FF 21,9 %, FG 20,8 %, SF 19,0 %).
const andel = (y, k) => (E[y].votes[k] / sum(E[y].votes)) * 100;
check(Math.abs(andel("2024", "FF") - 21.9) < 0.06 && Math.abs(andel("2024", "FG") - 20.8) < 0.06 && Math.abs(andel("2024", "SF") - 19.0) < 0.06, "2024: andelene førstepreferanser for FF, FG og SF stemmer");
check(E["2020"].votes.SF > E["2020"].votes.FF && E["2020"].seats.SF < E["2020"].seats.FF, "2020: Sinn Féin fikk flest førstepreferanser, men færre seter enn FF");
check(E["2024"].womenTD === 44 && E["2020"].womenTD === 36 && E["2016"].womenTD === 35, "Kvinner valgt: 35 i 2016, 36 i 2020 og 44 i 2024");

// Uten overføringer: de M med flest førstepreferanser; overføringene endrer noen, men ikke de fleste setene.
for (const y of ["1948", "1987", "2024"]) {
  const te = transferEffect(D.cons[y]);
  check(te.changed > 0 && te.changed < te.contestedSeats * 0.25 && sum(te.byGroup) === 0, `${y}: overføringene snudde ${te.changed} av ${te.contestedSeats} seter, og gevinst og tap går opp`);
}
const k0 = Object.values(D.cons["2024"])[0];
check(topM(k0).length === k0.m, "topM velger like mange som setene");

// Overføringene fra Wikipedia.
for (const y of ["2016", "2020", "2024"]) {
  const T = D.transfers[y];
  const n = Object.keys(D.cons[y]).length;
  const ok = T.cons.length >= n * 0.8 && Object.values(T.alle).every((r) => Object.values(r).every((v) => v >= 0)) && sum(T.alle.SF ?? {}) > 10000;
  check(ok, `${y}: overføringer for ${T.cons.length} av ${n} kretser (${T.steps} tellinger)`);
}
const sfFF = D.transfers["2024"].uten.FF;
check(sfFF && (sfFF.FG || 0) > (sfFF.SF || 0), "2024: Fianna Fáil-velgerne gikk oftere videre til Fine Gael enn til Sinn Féin");

// Kartet har alle kretsene ved de tre siste valgene.
for (const y of ["2016", "2020", "2024"]) {
  const g = K.objects[`k${y}`].geometries;
  const ids = new Set(g.map((x) => x.id));
  check(g.length === Object.keys(D.cons[y]).length && Object.keys(D.cons[y]).every((id) => ids.has(id)), `${y}: kartet har alle ${g.length} kretsene`);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
