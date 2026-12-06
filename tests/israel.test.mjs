// Kontroll av Israel-dataene: node tests/israel.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { allocate, historicRules, wasted, byFamily } from "../land/israel/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/israel/data/israel.json", import.meta.url)));
const T = JSON.parse(readFileSync(new URL("../land/israel/data/tettsteder.json", import.meta.url)));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const el = (id) => D.valg.find((e) => e.id === id);

// 26 valg 1949–2026, 120 seter hver gang
assert.equal(D.valg.length, 26);
assert.deepEqual([D.valg[0].id, D.valg.at(-1).id], ["1949", "2026"]);
for (const e of D.valg) {
  assert.equal(sum(e.lister.map((l) => l.seter)), 120, `seter ${e.id}`);
  assert.equal(sum(e.lister.map((l) => l.stemmer)), e.gyldige, `gyldige ${e.id}`);
  assert.ok(D.familier[e.lister[0].familie], `familie ${e.id}`);
  // Ingen liste under sperregrensen har sete, og ingen over står uten.
  for (const l of e.lister) {
    const p = (l.stemmer / e.gyldige) * 100;
    assert.equal(l.seter > 0, p >= e.regler.sperregrense, `sperregrense ${e.id} ${l.navn} ${p.toFixed(2)}`);
  }
  // Reglene gjenskaper setene med høyst to seter flyttet (restmandatavtalene er ikke med).
  const sim = allocate(e.lister, historicRules(e));
  const moved = sum(e.lister.map((l) => Math.abs((sim[l.id] || 0) - l.seter))) / 2;
  assert.ok(moved <= 2, `${e.id}: ${moved} seter avviker`);
}

// Kjente tall: 2022 (valgkomiteen)
const e22 = el("2022");
assert.equal(e22.gyldige, 4764742);
assert.equal(e22.stemmeberettigede, 6788804);
assert.equal(e22.deltakelse, 70.63);
const seats22 = Object.fromEntries(e22.lister.filter((l) => l.seter).map((l) => [l.orig, l.seter]));
assert.deepEqual(seats22, { Likud: 32, "Yesh Atid": 24, "Religious Zionism-Otzma Yehudit": 14, "National Unity": 12, Shas: 11,
  "United Torah Judaism": 7, "Yisrael Beiteinu": 6, "Ra'am": 5, "Hadash–Ta'al": 5, "Israeli Labor Party": 4 });
assert.ok(Math.abs(wasted(e22) - 8.5) < 0.3, `tapte stemmer 2022: ${wasted(e22)}`);
assert.equal(e22.lister.find((l) => l.orig === "Meretz").stemmer, 150793);
assert.equal(el("1949").lister[0].orig, "Mapai");
assert.equal(el("1949").lister[0].seter, 46);
assert.equal(el("1977").lister[0].orig, "Likud");
assert.deepEqual(Object.keys(D.familier).sort(), ["AND", "ARA", "ARB", "HOY", "NAS", "SEN", "ULT", "VEN"]);
assert.equal(byFamily(e22).ULT.seter, 18);

// Kjente tall: 2026 (valgkomiteens endelige resultater 4. november)
const e26 = el("2026");
assert.equal(e26.gyldige, 5691426);
assert.equal(e26.stemmeberettigede, 7331981);
assert.equal(e26.deltakelse, 77.98);
const seats26 = Object.fromEntries(e26.lister.filter((l) => l.seter).map((l) => [l.id, l.seter]));
assert.deepEqual(seats26, { likud: 27, yashar: 21, together: 12, "joint-list": 11, "the-democrats": 8, "ra-am": 8, "yisrael-beiteinu": 7,
  "otzma-yehudit": 7, "united-torah-judaism": 7, shas: 6, "religious-zionist-party": 6 });
assert.equal(e26.lister.find((l) => l.id === "the-reservists").stemmer, 155199);
assert.equal(byFamily(e26).ARA.seter, 19);

// Simulatoren: 2022 med 1 % sperregrense gir Meretz og Balad seter
const s1 = allocate(e22.lister, { threshold: 1, method: "dhondt" });
assert.ok(s1.meretz > 0 && s1.balad > 0, "Meretz og Balad med 1 %");
assert.equal(sum(Object.values(s1)), 120);
assert.equal(sum(Object.values(allocate(e22.lister, { threshold: 0, method: "hare" }))), 120);

// Tettstedene 2009–2026
assert.deepEqual(T.valg.map((v) => v.id), ["2009", "2013", "2015", "2019a", "2019b", "2020", "2021", "2022", "2026"]);
for (const v of T.valg) {
  const y = v.id;
  const e = el(y);
  let valid = 0;
  for (const [code, row] of Object.entries(v.data)) {
    assert.ok(T.steder[code], `${y}: ukjent tettsted ${code}`);
    const [, voters, gyldige, ...votes] = row;
    assert.equal(sum(votes), gyldige, `${y} ${code}: listene summerer ikke til gyldige`);
    assert.ok(voters >= gyldige, `${y} ${code}: velgere`);
    valid += gyldige;
  }
  // Tettstedene + stemmer utenfor tettsted (dobbeltkonvolutter) = landstallet (2013: konvoluttene mangler i fila)
  if (y === "2013") assert.ok(valid / e.gyldige > 0.93 && valid < e.gyldige, `2013 dekning`);
  else assert.equal(valid + v.utenfor.valid, e.gyldige, `${y}: sum tettsteder`);
  for (const id of v.lister) assert.ok(e.lister.some((l) => l.id === id), `${y}: liste ${id}`);
}
const tlv = T.steder["5000"];
assert.equal(tlv.gruppe, "M");
assert.ok(Math.abs(tlv.lon - 34.78) < 0.05 && Math.abs(tlv.lat - 32.08) < 0.05, `Tel Aviv ${tlv.lon},${tlv.lat}`);
assert.equal(T.steder["6100"].gruppe, "J"); // Bnei Brak
const bb = T.valg.find((v) => v.id === "2022");
const utj = bb.lister.indexOf("united-torah-judaism");
assert.ok(bb.data["6100"][3 + utj] / bb.data["6100"][2] > 0.5, "UTJ over halvparten i Bnei Brak");

console.log("OK: Israel", D.valg.length, "valg,", Object.keys(T.steder).length, "tettsteder");
