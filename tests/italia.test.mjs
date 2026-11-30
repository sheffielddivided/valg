// Kontrollerer dataene for Italia mot offisielle tall.
// Kjør: node tests/italia.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/italia/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/italia/data/italia.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.year, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// Kammerets størrelse
const SIZE = { 1948: 574, 1953: 590, 1958: 596, 1963: 630, 1992: 630, 2013: 630, 2018: 630, 2022: 400 };
for (const [y, n] of Object.entries(SIZE)) check(sum(E[y].seats) === n && E[y].seatsTotal === n, `${y}: ${sum(E[y].seats)} seter (offisielt ${n})`);
// Listestemmer (andel av gyldige listestemmer i Italia), offisielle tall
const share = (y, k) => (E[y].votes[k] / E[y].valid) * 100;
const VOTES = [[1948, "CEN", 48.5], [1948, "COM", 31.0], [1976, "COM", 36.1], [1983, "CEN", 32.9], [2013, "M5S", 25.6], [2018, "M5S", 32.7], [2022, "DX", 26.0]];
for (const [y, k, v] of VOTES) check(near(share(y, k), v, 0.5), `${y}: ${D.parties[k].short} ${share(y, k).toFixed(1)} % (offisielt ${v} %)`);
// Koalisjoner med flertallsbonus
const cshare = (y, c) => (E[y].coalitions.votes[c] / sum(E[y].coalitions.votes)) * 100;
check(near(cshare(2013, "CSX"), 29.55, 0.5) && E[2013].coalitions.seats.CSX >= 340, `2013: Italia Bene Comune ${cshare(2013, "CSX").toFixed(1)} % og ${E[2013].coalitions.seats.CSX} seter (offisielt 29,55 % og 340 + utlandet)`);
check(near(cshare(2022, "CDX"), 43.8, 0.6) && E[2022].coalitions.seats.CDX === 237, `2022: sentrum-høyre ${cshare(2022, "CDX").toFixed(1)} % og ${E[2022].coalitions.seats.CDX} seter (offisielt 43,8 % og 237)`);
check(Math.abs(cshare(2006, "UNIONE") - cshare(2006, "CDL")) < 0.5, "2006: L'Unione og Casa delle Libertà nesten like store");
// Simulatoren
for (const system of ["national", "region", "bonus"]) {
  const r = simulate(E[2022], { system, method: "dhondt", threshold: 0.03 });
  check(sum(r) === 400, `2022: «${system}» fordeler ${sum(r)} seter`);
}
const b = simulate(E[2013], { system: "bonus", method: "hare", threshold: 0 });
check(b.PD === 340, `2013: bonus til største familie gir PD ${b.PD} av 630 (som Porcellum)`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
