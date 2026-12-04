// Kontroll av Belgia-dataene: node tests/belgia.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { simulate } from "../land/belgia/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/belgia/data/belgia.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/belgia/data/kommuner.json", import.meta.url)));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// 31 valg 1919–2024 med riktig antall seter
assert.equal(D.elections.length, 31);
const SEATS = { 1919: 186, 1921: 186, 1925: 187, 1936: 202, 1946: 202, 1949: 212, 1991: 212, 1995: 150, 2024: 150 };
for (const e of D.elections) {
  assert.equal(sum(e.seats), e.seatsTotal, `seter ${e.year}`);
  if (SEATS[e.year]) assert.equal(e.seatsTotal, SEATS[e.year], `kammerets størrelse ${e.year}`);
}

// valgkretsene 2003–2024 summerer seg til 150
for (const [y, bd] of Object.entries(D.byDistrict)) {
  assert.equal(Object.keys(bd).length, 11, `kretser ${y}`);
  assert.equal(sum(Object.fromEntries(Object.entries(bd).map(([c, d]) => [c, sum(d.seats)]))), 150, `kretsseter ${y}`);
}

// 2024: setene per parti
const e24 = D.elections.find((e) => e.year === 2024);
assert.deepEqual(
  Object.fromEntries(Object.entries(e24.seats).sort()),
  Object.fromEntries(Object.entries({ NVA: 24, VB: 20, MR: 20, PS: 16, PTB: 15, CDH: 14, VOORUIT: 13, CDV: 11, VLD: 7, GROEN: 6, ECOLO: 3, DEFI: 1 }).sort()),
);
// 2003: Vest-Flanderns seter er regnet ut fra landstallet
assert.deepEqual(D.byDistrict["2003"].WVL.seats, { VOORUIT: 4, VB: 2, CDV: 5, VLD: 4, NVA: 1 });

// d'Hondt med 5 % i hver krets gjenskaper 2014–2024 eksakt, og 2003–2010 utenom Brabant-kretsene
const RULES = { system: "district", method: "dhondt", threshold: 0.05 };
const misses = [];
for (const [y, bd] of Object.entries(D.byDistrict)) {
  for (const [c, d] of Object.entries(bd)) {
    const r = simulate({ [c]: d }, RULES);
    if (Object.keys({ ...r, ...d.seats }).some((k) => (r[k] || 0) !== (d.seats[k] || 0))) misses.push(`${y} ${c}`);
  }
}
assert.ok(misses.every((m) => +m.slice(0, 4) <= 2010 && /BHV|LEU|BRW/.test(m)), misses.join(", "));
assert.deepEqual(misses.filter((m) => +m.slice(0, 4) >= 2014), []);

// simulatoren fordeler alltid 150 seter
for (const system of ["district", "regions", "national"]) assert.equal(sum(simulate(D.byDistrict["2024"], { system, method: "dhondt", threshold: 0.05 })), 150);
const nat = simulate(D.byDistrict["2024"], { system: "national", method: "dhondt", threshold: 0 });
assert.equal(nat.MR, 16);
assert.equal(nat.NVA, 27);

// stemmer per sete: Brussel er billigst i 2024
const price = (c) => sum(D.byDistrict["2024"][c].votes) / sum(D.byDistrict["2024"][c].seats);
assert.ok(price("BRU") < 33000 && price("OVL") > 51000);

// kommuner og regioner
assert.equal(Object.keys(K["2014"]).length, 589);
assert.equal(Object.keys(K["2024"]).length, 581);
assert.equal(K["2024"]["11002"].d, "ANT");
assert.equal(Object.keys(D.regions).length, 31);
assert.ok(!D.regions["1968"].F.DEFI, "dobbeltført FDF-liste i Leuven 1968 er fjernet");

console.log("OK: alle kontroller bestått");
