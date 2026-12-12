// Kontroll av sammenligningen: node tests/sammenligning.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { bygg } from "../scripts/sammenligning/bygg_data.mjs";
import { ADAPTERE } from "../scripts/sammenligning/adaptere.mjs";
import { maal, snitt, TYPER } from "../sammenligning/maal.js";

const studier = JSON.parse(readFileSync(new URL("../assets/data/studier.json", import.meta.url))).studier;
const D = JSON.parse(readFileSync(new URL("../sammenligning/data/sammenligning.json", import.meta.url)));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// Hver landstudie må ha en adapter og være med i sammenligningen.
for (const s of studier) assert.ok(ADAPTERE[s.id], `${s.navn} (${s.id}) mangler adapter i scripts/sammenligning/adaptere.mjs`);
assert.deepEqual(D.land.map((l) => l.id), studier.map((s) => s.id), "sammenligningen har ikke alle studiene; kjør node scripts/sammenligning/bygg_data.mjs");

// Datafila er bygd fra de nyeste dataene i studiene.
assert.deepEqual(D, JSON.parse(JSON.stringify(bygg())), "sammenligning.json er utdatert; kjør node scripts/sammenligning/bygg_data.mjs");

// Seter og stemmeandeler for hvert valg.
for (const l of D.land) {
  assert.ok(TYPER[l.system.type], `${l.navn}: ukjent systemtype`);
  assert.ok(l.system.effektivTerskel > 0 && l.system.effektivTerskel <= 50, `${l.navn}: terskel`);
  // Japan (2009–2026) og Taiwan (1995–2024) har færre valg i de offisielle kildene enn de andre landene.
  assert.ok(l.valg.length >= 7, `${l.navn}: for få valg`);
  assert.equal(l.perioder.at(-1).til, null, `${l.navn}: siste periode skal være åpen`);
  let forrige = 0;
  for (const e of l.valg) {
    assert.equal(sum(e.mandater), e.seter, `${l.navn} ${e.id}: seter ${sum(e.mandater)}/${e.seter}`);
    assert.ok(Math.abs(sum(e.stemmer) - 100) < 0.2, `${l.navn} ${e.id}: stemmeandeler ${sum(e.stemmer)}`);
    assert.ok(TYPER[e.type], `${l.navn} ${e.id}: type`);
    assert.ok(e.år >= forrige, `${l.navn}: rekkefølge`);
    forrige = e.år;
    assert.ok(e.deltakelse == null || (e.deltakelse > 30 && e.deltakelse < 100), `${l.navn} ${e.id}: deltakelse ${e.deltakelse}`);
    for (const k of Object.keys(e.mandater)) assert.ok(k in e.stemmer || l.andre.includes(k), `${l.navn} ${e.id}: ${k} har seter uten stemmer`);
    for (const k of [...Object.keys(e.stemmer), ...Object.keys(e.mandater)]) assert.ok(l.partier[k], `${l.navn}: mangler partiinfo for ${k}`);
  }
}

// Målene: et perfekt proporsjonalt valg, flertallsvalg med skapt flertall og «feil vinner».
const m0 = maal({ stemmer: { A: 50, B: 30, C: 20 }, mandater: { A: 5, B: 3, C: 2 }, deltakelse: 80 });
assert.equal(m0.gallagher, 0);
assert.ok(Math.abs(m0.enpStemmer - 1 / (0.25 + 0.09 + 0.04)) < 1e-9);
assert.equal(m0.storste, "A");
assert.equal(m0.bonus, 0);
assert.equal(m0.tapt, 0);
assert.equal(m0.skaptFlertall, false);

const m1 = maal({ stemmer: { A: 40, B: 42, C: 10, X: 8 }, mandater: { A: 60, B: 40 }, deltakelse: null }, ["X"]);
assert.equal(m1.storste, "A");
assert.equal(m1.mestStemmer, "B");
assert.equal(m1.feilVinner, true);
assert.equal(m1.skaptFlertall, true);
assert.equal(m1.bonus, 20);
assert.equal(m1.tapt, 18);
assert.ok(Math.abs(m1.gallagher - Math.sqrt(((20 ** 2) + (2 ** 2) + (10 ** 2) + (8 ** 2)) / 2)) < 1e-9);
assert.equal(m1.enpSeter, 1 / (0.36 + 0.16));

// Samleposten kan ikke være største parti selv om den har flest seter.
assert.equal(maal({ stemmer: { X: 50, A: 30, B: 20 }, mandater: { X: 5, A: 3, B: 2 } }, ["X"]).storste, "A");
assert.equal(snitt([{ g: 1 }, { g: null }, { g: 3 }], "g"), 2);

// Kjente historiske fakta.
const land = (navn) => D.land.find((l) => l.navn === navn);
const valg = (navn, id) => land(navn).valg.find((e) => String(e.id) === String(id) || e.år === id);
const uk = maal(valg("Storbritannia", 2024), land("Storbritannia").andre);
assert.equal(uk.storste, "LAB");
assert.ok(uk.skaptFlertall && uk.storsteStemmer < 35 && uk.storsteSeter > 60, "Labour 2024");
assert.ok(maal(valg("Norge", 1949), land("Norge").andre).skaptFlertall, "Ap-flertall 1949");
assert.ok(maal(valg("Nederland", 2023), land("Nederland").andre).gallagher < 2, "Nederland 2023 proporsjonalt");
assert.ok(D.land.every((l) => l.valg.some((e) => e.type === l.system.type)), "dagens systemtype finnes blant valgene");

console.log(`OK: ${D.land.length} land, ${D.land.reduce((a, l) => a + l.valg.length, 0)} valg`);
