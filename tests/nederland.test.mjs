// Kontrollerer dataene for Nederland mot offisielle tall og fordelingsreglene.
// Kjør: node tests/nederland.test.mjs
import { readFileSync } from "node:fs";
import { allocate } from "../land/nederland/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/nederland/data/nederland.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

check(D.elections.length === 31, `${D.elections.length} valg 1918–2025 (31)`);
for (const e of D.elections) {
  const s = e.lists.reduce((a, l) => a + l.seats, 0);
  if (s !== e.seatsTotal) check(false, `${e.year}: listene har ${s} seter, kammeret ${e.seatsTotal}`);
}
check(D.elections.every((e) => e.seatsTotal === (e.year <= 1956 ? 100 : 150)), "100 seter til og med 1956, deretter 150");
// Dagens regler gjenskaper resultatene uten listeforbindelser (avskaffet 2017)
for (const y of [2021, 2023, 2025]) {
  const e = E[y];
  const r = allocate(e.lists, e.valid, { seats: 150, method: "dhondt", threshold: 0 });
  const bad = e.lists.filter((l) => (r[l.name] || 0) !== l.seats);
  check(!bad.length, `${y}: d'Hondt over én kvote gjenskaper setene${bad.length ? " – avvik: " + bad.map((l) => `${l.name} ${l.seats}/${r[l.name] || 0}`).join(", ") : ""}`);
}
// Kjente tall
const seat = (y, re) => E[y].lists.find((l) => re.test(l.name))?.seats;
check(seat(2025, /^D66/) === 26 && seat(2025, /PVV/) === 26, "2025: D66 og PVV 26 seter hver");
check(seat(2023, /PVV/) === 37, "2023: PVV 37 seter");
check(seat(1977, /^PvdA$/) === 53, "1977: PvdA 53 seter");
check(Math.abs(E[1959].turnoutPct - 95.6) < 0.1 && Math.abs(E[1971].turnoutPct - 79.1) < 0.1, "Valgdeltakelse 95,6 % i 1959 og 79,1 % i 1971 (etter at stemmeplikten ble opphevet)");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
