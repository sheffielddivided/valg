// Kontroll av prognosedataene og modellen for presidentvalget i USA 2028: node tests/prognose_usa.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { nasjonaltSnitt, kandidatEffekter, kombiner, prior, malingSd, simuler, prognose, andelD, lean, nominasjon } from "../prognose/usa-2028/modell.js";

const D = JSON.parse(readFileSync(new URL("../prognose/usa-2028/data/usa2028.json", import.meta.url)));
const iso = /^\d{4}-\d{2}-\d{2}$/;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const NOW = D.meta.hentet.slice(0, 10);

// oppgjørene: republikaner først, demokrat sist, gyldige datoer og andeler
assert.ok(D.oppgjor.length >= 30, `få oppgjørsmålinger: ${D.oppgjor.length}`);
for (const p of D.oppgjor) {
  assert.match(p.start, iso);
  assert.match(p.slutt, iso);
  assert.ok(p.start <= p.slutt && p.slutt <= NOW && p.slutt >= "2024-11-05", `dato ${p.firma} ${p.slutt}`);
  assert.ok(p.n == null || (p.n >= 200 && p.n <= 50000), `utvalg ${p.firma} ${p.n}`);
  assert.equal(D.kandidater[p.par[0]].parti, "R", `${p.par[0]} skal være republikaner`);
  assert.equal(D.kandidater[p.par[1]].parti, "D", `${p.par[1]} skal være demokrat`);
  assert.ok(p.r >= 15 && p.r <= 70 && p.d >= 15 && p.d <= 70 && p.r + p.d + (p.tredjeV || 0) <= 101, `andeler ${p.firma} ${p.slutt}: ${p.r}/${p.d}`);
}
assert.ok(D.oppgjor.every((p, i) => i === 0 || D.oppgjor[i - 1].slutt >= p.slutt), "sortert nyest først");
for (const p of D.delstater) assert.ok(p.stat && p.r > 0 && p.d > 0 && iso.test(p.slutt));

// nominasjonsmålingene
for (const party of ["D", "R"]) {
  assert.ok(D.primaer[party].length >= 40, `få målinger ${party}`);
  for (const p of D.primaer[party]) for (const h of p.hyp) {
    assert.ok(Object.keys(h).length >= 3 && sum(h) > 30 && sum(h) <= 110, `${party} ${p.firma} ${p.slutt}: ${sum(h)}`);
    for (const [k, v] of Object.entries(h)) assert.ok(v >= 0 && v <= 80 && D.kandidater[k], `${k} ${v}`);
  }
}

// grunnlaget: 538 valgmenn, og 2024 gir Harris 226
const G = D.grunnlag;
assert.equal(G.enheter.reduce((a, e) => a + e.valgmenn, 0), 538);
assert.equal(G.enheter.length, 56, "50 delstater, DC og fem distrikter i Maine og Nebraska");
assert.ok(Math.abs(G.nasjonalt["2024"] - 49.25) < 0.01 && Math.abs(G.nasjonalt["2020"] - 52.27) < 0.01);
assert.equal(G.enheter.filter((e) => e.d2024 > 50).reduce((a, e) => a + e.valgmenn, 0), 226, "Harris fikk 226 valgmenn");
assert.equal(G.enheter.filter((e) => e.d2020 > 50).reduce((a, e) => a + e.valgmenn, 0), 303, "Bidens delstater gir 303 valgmenn etter folketellingen i 2020");
assert.ok(G.enheter.find((e) => e.id === "NE-2").d2024 > 50 && G.enheter.find((e) => e.id === "ME-2").d2024 < 50);

// marked
for (const k of ["vinner", "parti", "dem", "rep"]) {
  const M = D.marked[k];
  assert.ok(M.kurser.length >= 2, k);
  for (const r of M.kurser) assert.ok(r.p > 0 && r.p < 1 && !/^(Candidate|Person|Party) [A-Z]+$/.test(r.navn), `${k} ${r.navn}`);
}
assert.deepEqual(D.marked.parti.kurser.map((r) => r.navn).sort(), ["Democratic", "Republican"]);
assert.ok(Math.abs(sum(nominasjon(D.marked.dem.kurser)) - 1) < 1e-9);

// modellen på syntetiske tall
const poll = (r, d, par, slutt, firma = "A") => ({ par, r, d, slutt, firma, n: 1000 });
const T = [poll(45, 55, ["R1", "D1"], "2027-01-10", "A"), poll(55, 45, ["R1", "D2"], "2027-01-10", "B"), poll(40, 60, ["R1", "D1"], "2027-01-10", "C", true)];
T.push({ ...poll(30, 30, ["R1", "D1"], "2027-01-10", "E"), tredje: "X", tredjeV: 30 });
assert.equal(nasjonaltSnitt(T, "2027-01-10").snitt, (55 + 45 + 60) / 3, "målinger med tredjekandidat er ikke med");
assert.equal(nasjonaltSnitt(T, "2027-01-09"), null, "ingen målinger fra framtida");
const eff = kandidatEffekter(T, "2027-01-10");
assert.ok(eff.D1.eff > 0 && eff.D2.eff < 0 && eff.D1.eff < 7.5, "D1 er sterkere enn snittet, men trekkes mot null");
assert.equal(andelD({ r: 40, d: 60 }), 60);
const k = kombiner({ snitt: 50, sd: 2 }, { snitt: 54, sd: 2 });
assert.ok(Math.abs(k.snitt - 52) < 1e-9 && Math.abs(k.sd - Math.SQRT2) < 1e-9 && Math.abs(k.vektMaling - 0.5) < 1e-9);
assert.ok(Math.abs(prior(G).sd - 4.08) < 0.05, `historisk endring ${prior(G).sd}`);
assert.equal(malingSd(0), 2);
assert.equal(malingSd(730), 6);
assert.equal(malingSd(2000), 6);
assert.ok(Math.abs(lean(G.enheter.find((e) => e.id === "PA"), G, 1) - (49.137 - 49.25)) < 1e-9);

// simuleringen: 2024-resultatet uten usikkerhet gir 226 valgmenn, og den er deterministisk og monoton
const fast = { statSd: 0, distriktSd: 0, leanVekt2024: 1, n: 50 };
const s24 = simuler(G, [{ w: 1, snitt: G.nasjonalt["2024"], sd: 0 }], fast);
assert.equal(s24.ev[226], 1, "2024 gjenskapes: 226 valgmenn til Demokratene");
assert.equal(s24.pD, 0);
const s20 = simuler(G, [{ w: 1, snitt: G.nasjonalt["2020"], sd: 0 }], { ...fast, leanVekt2024: 0 });
assert.equal(s20.ev[303], 1, "2020 gjenskapes med dagens valgmenn: 303");
const a = simuler(G, [{ w: 1, snitt: 50, sd: 3 }], { n: 3000, seed: 3 });
const b = simuler(G, [{ w: 1, snitt: 50, sd: 3 }], { n: 3000, seed: 3 });
assert.deepEqual(a, b, "samme frø gir samme resultat");
assert.ok(Math.abs(a.pD + a.pR + a.pUavgjort - 1) < 1e-9);
const hi = simuler(G, [{ w: 1, snitt: 52, sd: 3 }], { n: 3000, seed: 3 });
assert.ok(hi.pD > a.pD && hi.enheter.PA.pD > a.enheter.PA.pD, "høyere nasjonal andel gir høyere sannsynlighet");
const mix = simuler(G, [{ w: 1, snitt: 60, sd: 0.1 }, { w: 1, snitt: 40, sd: 0.1 }], { n: 4000, seed: 9 });
assert.ok(Math.abs(mix.pD - 0.5) < 0.03, `scenariene vektes likt: ${mix.pD}`);
assert.ok(Math.abs(sum(Object.fromEntries(Object.entries(a.enheter).map(([id, v]) => [id, v.tipp]))) - (1 - a.pUavgjort)) < 1e-9, "én vippestat per avgjort simulering");

// prognosen på de virkelige tallene
const P = prognose(D, NOW);
assert.ok(P.maling && P.maling.antall >= 5);
assert.ok(P.nasjonalt.vektMaling > 0 && P.nasjonalt.vektMaling < 1);
assert.ok(Math.abs(P.scenarier.reduce((x, s) => x + s.w, 0) - 1) < 1e-9, "scenariene summerer til 1");
const S = simuler(G, P.scenarier, { n: 4000 });
assert.ok(S.pD > 0.05 && S.pD < 0.95, `pD ${S.pD}`);
console.log(`prognose usa: alle tester ok (D ${Math.round(S.pD * 100)} %)`);
