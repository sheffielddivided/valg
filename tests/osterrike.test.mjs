// Kontroll av Østerrike-dataene: node tests/osterrike.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { simulate, tiers } from "../land/osterrike/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/osterrike/data/osterrike.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/osterrike/data/kommuner.json", import.meta.url)));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n).sort());

// 29 valg 1919–2024 med riktig antall seter
assert.equal(D.elections.length, 29);
const SEATS = { 1919: 170, 1920: 183, 1923: 165, 1970: 165, 1971: 183, 2024: 183 };
for (const e of D.elections) {
  assert.equal(sum(e.seats), e.seatsTotal, `seter ${e.year}`);
  if (SEATS[e.year]) assert.equal(e.seatsTotal, SEATS[e.year], `størrelse ${e.year}`);
  assert.ok(Math.abs(sum(e.votes) - 100) < 0.6, `stemmeandeler ${e.year}: ${sum(e.votes)}`);
}

// 2024: setene per parti og de omvendte flertallene i 1953 og 1959
const el = (y) => D.elections.find((e) => e.year === y);
assert.deepEqual(clean(el(2024).seats), clean({ FPO: 57, OVP: 51, SPO: 41, NEOS: 18, GRUNE: 16 }));
for (const y of [1953, 1959]) {
  assert.ok(el(y).votes.SPO > el(y).votes.OVP && el(y).seats.SPO < el(y).seats.OVP, `omvendt flertall ${y}`);
}

// setekvotene: 183 seter på 9 delstater og 39 regionalkretser
assert.equal(sum(D.stateSeats), 183);
assert.equal(sum(D.regionSeats), 183);
assert.equal(Object.keys(D.regionSeats).length, 39);

// delstatene og regionalkretsene summerer til landstallet
for (const [y, bs] of Object.entries(D.byState)) {
  assert.equal(Object.keys(bs).length, 9, `delstater ${y}`);
  const valid = sum(Object.fromEntries(Object.entries(bs).map(([s, d]) => [s, d.valid])));
  assert.equal(valid, sum(D.votes[y]), `gyldige ${y}`);
  for (const d of Object.values(bs)) assert.equal(sum(d.votes), d.valid);
  if (D.byRegion[y]) {
    assert.equal(Object.keys(D.byRegion[y]).length, 39, `kretser ${y}`);
    assert.equal(sum(Object.fromEntries(Object.entries(D.byRegion[y]).map(([c, d]) => [c, d.valid]))), valid, `kretser gyldige ${y}`);
  }
}
assert.deepEqual(Object.keys(D.byRegion), ["2013", "2017", "2019", "2024"]);

// dagens regler (d'Hondt i hele landet, 4 % eller direkte mandat) gjenskaper alle valg 1999–2024
const data = (y) => ({ byState: D.byState[y], byRegion: D.byRegion[y], stateSeats: D.stateSeats, regionSeats: D.regionSeats });
for (const y of Object.keys(D.byState)) {
  const r = simulate(data(y), { system: "national", method: "dhondt", threshold: 0.04, grundmandat: true });
  assert.deepEqual(clean(r), clean(el(+y).seats), `dagens regler ${y}`);
}

// den tredelte beregningen gir BMIs mandatspeil for 2024 på alle nivåer
const t = tiers(data("2024"));
const T = D.tiers2024;
assert.deepEqual(clean(t.total), clean(T.total));
assert.deepEqual(clean(t.federal), clean(T.federal));
for (const s of Object.keys(T.state)) assert.deepEqual(clean(t.state[s]), clean(T.state[s]), `delstat ${s}`);
for (const r of Object.keys(T.region)) assert.deepEqual(clean(t.region[r] || {}), clean(T.region[r]), `regionalkrets ${r}`);

// simulatoren fordeler alltid 183 seter
for (const y of Object.keys(D.byState)) {
  for (const system of ["national", "states", "regions"]) {
    if (system === "regions" && !D.byRegion[y]) continue;
    for (const method of ["dhondt", "sainte-lague"]) {
      for (const threshold of [0, 0.04, 0.1]) {
        assert.equal(sum(simulate(data(y), { system, method, threshold, grundmandat: false })), 183, `${y} ${system} ${method} ${threshold}`);
      }
    }
  }
}

// kommunene: 2093 (inndelingen i 2024), Wien som én kommune, og summen er stemmene avgitt i kommunene
for (const [y, m] of Object.entries(K)) {
  assert.equal(Object.keys(m).length, 2093, `kommuner ${y}`);
  assert.ok(m["90001"], `Wien ${y}`);
  const v = sum(Object.fromEntries(Object.entries(m).map(([c, d]) => [c, sum(d.v)])));
  assert.ok(v > 0.75 * sum(D.votes[y]) && v < sum(D.votes[y]), `kommunestemmer ${y}`);
}

console.log("osterrike: alle tester ok");
