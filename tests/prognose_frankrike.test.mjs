// Kontroll av prognosedataene for presidentvalget i Frankrike 2027: node tests/prognose_frankrike.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { snitt, andreRunde, hovedHypotese, vekter, normaliser, datoer } from "../prognose/frankrike-2027/snitt.js";

const D = JSON.parse(readFileSync(new URL("../prognose/frankrike-2027/data/frankrike2027.json", import.meta.url)));
const iso = /^\d{4}-\d{2}-\d{2}$/;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const NOW = D.meta.hentet.slice(0, 10);

// første runde: datoer, utvalg og andeler
assert.ok(D.forste.length >= 50, `få målinger: ${D.forste.length}`);
for (const p of D.forste) {
  assert.match(p.start, iso);
  assert.match(p.slutt, iso);
  assert.ok(p.start <= p.slutt && p.slutt <= NOW && p.slutt >= "2023-01-01", `dato ${p.firma} ${p.slutt}`);
  assert.ok(p.n == null || (p.n >= 300 && p.n <= 20000), `utvalg ${p.firma} ${p.n}`);
  assert.ok(p.hyp.length >= 1);
  for (const h of p.hyp) {
    assert.ok(Object.keys(h).length >= 4, `få kandidater ${p.firma} ${p.slutt}`);
    assert.ok(sum(h) > 85 && sum(h) < 108, `sum ${p.firma} ${p.slutt}: ${sum(h)}`);
    for (const [k, v] of Object.entries(h)) assert.ok(v >= 0 && v <= 60 && D.kandidater[k], `${k} ${v}`);
  }
}
assert.ok(D.forste.every((p, i) => i === 0 || D.forste[i - 1].slutt >= p.slutt), "sortert nyest først");

// andre runde: to kandidater som summerer til rundt 100
for (const p of D.andre) {
  assert.equal(p.par.length, 2);
  assert.notEqual(p.par[0], p.par[1]);
  assert.ok(Math.abs(p.a + p.b - 100) <= 1.5, `andre runde ${p.firma} ${p.slutt}: ${p.a + p.b}`);
}

// marked: kurser mellom 0 og 1, ingen plassholdere, historikk med datoer
for (const [k, M] of Object.entries(D.marked)) {
  assert.ok(M.kurser.length >= 3, k);
  for (const r of M.kurser) {
    assert.ok(r.p > 0 && r.p < 1, `${k} ${r.navn} ${r.p}`);
    assert.ok(!/^Candidate [A-Z]+$/.test(r.navn) && r.navn !== "Other");
  }
  for (const pts of Object.values(M.historikk)) for (const [d, p] of pts) assert.ok(iso.test(d) && p >= 0 && p <= 1);
}
const s = sum(normaliser(D.marked.vinner.kurser));
assert.ok(Math.abs(s - 1) < 1e-9);
assert.ok(D.marked.vinner.kurser.reduce((a, r) => a + r.p, 0) < 1.2, "vinnermarkedet summerer til omtrent 100 %");

// snittet: syntetiske målinger
const P = [
  { firma: "A", slutt: "2026-01-10", n: 1000, hyp: [{ X: 30, Y: 20 }, { X: 40 }] },
  { firma: "B", slutt: "2026-01-10", n: 1000, hyp: [{ X: 20, Y: 30 }] },
  { firma: "A", slutt: "2025-10-01", n: 1000, hyp: [{ X: 90, Y: 0 }] },
];
assert.deepEqual(hovedHypotese(P[0]), { X: 30, Y: 20 });
const a = snitt(P, "2026-01-10");
assert.equal(a.X.snitt, 25);
assert.equal(a.X.antall, 2);
assert.equal(vekter(P, "2026-01-24").find((w) => w.p.firma === "B").w, 0.5);
assert.equal(snitt(P, "2026-01-09").X, undefined, "ingen målinger fra framtida");
const R = [{ par: ["X", "Y"], firma: "A", slutt: "2026-01-10", n: 1000, a: 40, b: 60 }, { par: ["Y", "X"], firma: "B", slutt: "2026-01-10", n: 1000, a: 50, b: 50 }];
assert.equal(andreRunde(R, "X", "Y", "2026-01-10").a, 45);
assert.equal(andreRunde(R, "Y", "X", "2026-01-10").a, 55);
assert.deepEqual(datoer("2026-01-01", "2026-01-15", 7), ["2026-01-01", "2026-01-08", "2026-01-15"]);

// de virkelige tallene gir et snitt for de største kandidatene
const real = snitt(D.forste, NOW);
assert.ok(Object.values(real).filter((v) => v.antall >= 5).length >= 5);
console.log("prognose frankrike: alle tester ok");
