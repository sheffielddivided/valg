// Kontroll av Sveits-dataene: node tests/sveits.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { simulate, nationalVotes, allianceEffect } from "../land/sveits/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/sveits/data/sveits.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/sveits/data/kommuner.json", import.meta.url)));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n).sort());

// 34 valg 1902–2023 med riktig antall seter
assert.equal(D.elections.length, 34);
const SEATS = { 1902: 167, 1911: 189, 1919: 189, 1922: 198, 1931: 187, 1943: 194, 1951: 196, 1963: 200 };
for (const e of D.elections) {
  assert.equal(sum(e.seats), e.seatsTotal, `seter ${e.year}`);
  if (SEATS[e.year]) assert.equal(e.seatsTotal, SEATS[e.year], `størrelse ${e.year}`);
  if (e.year >= 1963) assert.equal(e.seatsTotal, 200, `200 seter ${e.year}`);
  assert.ok(Math.abs(sum(e.votes) - 100) < 0.6, `stemmeandeler ${e.year}: ${sum(e.votes)}`);
}

// 2023: setene per parti
const el = (y) => D.elections.find((e) => e.year === y);
assert.deepEqual(clean(el(2023).seats), clean({ SVP: 62, SP: 41, MITTE: 29, FDP: 28, GRUNE: 23, GLP: 10, LEGA: 3, EVP: 2, EDU: 2 }));
assert.ok(el(1917).seats.FDP / el(1917).seatsTotal > 0.5 && el(1917).votes.FDP < 45, "FDP-flertall 1917");

// kantonene: 26 per år, 200 seter, summerer til landstallene
assert.equal(Object.keys(D.byCanton).length, 14);
for (const [y, bc] of Object.entries(D.byCanton)) {
  assert.equal(Object.keys(bc).length, +y >= 1979 ? 26 : 25, `kantoner ${y}`); // Jura fra 1979
  const seats = {};
  for (const d of Object.values(bc)) for (const [k, n] of Object.entries(d.seats)) seats[k] = (seats[k] || 0) + n;
  assert.deepEqual(clean(seats), clean(el(+y).seats), `seter per parti ${y}`);
  const nat = nationalVotes(bc);
  const T = sum(nat);
  for (const [k, v] of Object.entries(el(+y).votes)) assert.ok(Math.abs(((nat[k] || 0) / T) * 100 - v) < 0.1, `partistyrke ${y} ${k}`);
  for (const d of Object.values(bc)) if (!d.tacit) assert.ok(d.valid > 0 && d.voters <= d.eligible, `velgere ${y}`);
  // simulatoren fordeler alltid 200 seter
  for (const system of ["cantons", "national"]) {
    for (const method of ["dhondt", "sainte-lague"]) {
      for (const threshold of [0, 0.03, 0.05]) assert.equal(sum(simulate(bc, { system, method, threshold })), 200, `${y} ${system} ${method} ${threshold}`);
    }
  }
  // listeforbindelser flytter seter mellom partiene, men summen er null
  const eff = allianceEffect(bc);
  assert.equal(sum(eff), 0, `forbindelser summerer til 0 ${y}`);
}
assert.equal(allianceEffect(D.byCanton["2011"]).SVP, -9);

// kommunene
assert.equal(Object.keys(K.years).length, 14);
assert.equal(Object.keys(K.years["2023"].d).length, 2131);
for (const [y, Y] of Object.entries(K.years)) {
  for (const [nr, r] of Object.entries(Y.d)) {
    assert.ok(K.names[nr], `navn ${nr}`);
    assert.equal(r.length, Y.p.length + 2, `kolonner ${y} ${nr}`);
    assert.ok(r[1] <= r[0], `velgere ${y} ${nr}`);
  }
}
console.log("sveits: alle tester ok");
