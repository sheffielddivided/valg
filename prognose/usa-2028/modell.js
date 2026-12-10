// Prognosemodellen for presidentvalget i USA 2028. Brukes av siden og av testen.
//
// 1. Målingssnitt: Demokratenes andel av stemmene til de to kandidatene i alle nasjonale oppgjør, vektet etter
//    alder, utvalg og institutt (samme vekter som snittet for Frankrike, men med lengre halveringstid).
// 2. Kandidateffekter: hvor mye hvert oppgjør avviker fra snittet, fordelt på de to kandidatene med ridge-regresjon,
//    slik at en kandidat med få målinger trekkes mot null.
// 3. Nasjonalt utgangspunkt: snittet kombineres med resultatet i 2024. Usikkerheten i resultatet fra 2024 som
//    prognose er den historiske endringen fra valg til valg; usikkerheten i målingene øker med tiden til valget.
// 4. Delstatene: hver delstat og hvert distrikt i Maine og Nebraska har sin lean fra 2024 og 2020 og følger den
//    nasjonale endringen, med egen tilfeldig variasjon. Valgmennene telles i hver simulering.
import { vekter } from "../frankrike-2027/snitt.js";

const DAG = 86400000;
export const dager = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAG);
export const andelD = (p) => (p.d / (p.d + p.r)) * 100;
export const OPT = { halvering: 60, vindu: 365, k: 4, statSd: 2, distriktSd: 1.5, leanVekt2024: 0.75 };

/** Oppgjør med bare to kandidater (målinger med tredjekandidat er ikke med i modellen). */
export const toveis = (oppgjor) => oppgjor.filter((p) => !p.tredje);

/** Vektet snitt av Demokratenes andel på datoen, over alle oppgjør. */
export function nasjonaltSnitt(oppgjor, dato, opt = {}) {
  const o = { ...OPT, ...opt };
  const ws = vekter(toveis(oppgjor), dato, o);
  let v = 0; let w = 0;
  for (const { p, w: ww } of ws) { v += andelD(p) * ww; w += ww; }
  return w ? { snitt: v / w, antall: ws.length, firma: new Set(ws.map((x) => x.p.firma)).size } : null;
}

/**
 * Kandidateffekter (prosentpoeng på Demokratenes andel): avviket = a[demokrat] + b[republikaner], tilpasset med
 * ridge-straff k (som k ekstra målinger med avvik 0). Positiv b betyr at republikaneren gjør det svakere enn snittet.
 */
export function kandidatEffekter(oppgjor, dato, opt = {}) {
  const o = { ...OPT, ...opt };
  const ps = toveis(oppgjor).filter((p) => p.slutt <= dato && dager(p.slutt, dato) <= o.vindu);
  const res = ps.map((p) => ({ r: p.par[0], d: p.par[1], e: andelD(p) - (nasjonaltSnitt(oppgjor, p.slutt, o)?.snitt ?? andelD(p)) }));
  const eff = {};
  const n = {};
  for (const x of res) { eff[x.r] = 0; eff[x.d] = 0; n[x.r] = (n[x.r] || 0) + 1; n[x.d] = (n[x.d] || 0) + 1; }
  for (let it = 0; it < 30; it++) {
    for (const side of ["d", "r"]) {
      const other = side === "d" ? "r" : "d";
      const s = {};
      for (const x of res) s[x[side]] = (s[x[side]] || 0) + x.e - eff[x[other]];
      for (const [k, v] of Object.entries(s)) eff[k] = v / (n[k] + o.k);
    }
  }
  return Object.fromEntries(Object.keys(eff).map((k) => [k, { eff: eff[k], n: n[k] }]));
}

/** Usikkerheten i målingssnittet som prognose: 2 poeng på valgdagen, økende til 6 poeng to år før. */
export const malingSd = (dagerIgjen) => 2 + 4 * Math.min(1, Math.max(0, dagerIgjen) / 730);

/** Utgangspunktet fra forrige valg: resultatet i 2024 og den historiske endringen mellom valg (rot av snittet av kvadratene). */
export function prior(grunnlag) {
  const e = grunnlag.endringer;
  return { snitt: grunnlag.nasjonalt["2024"], sd: Math.sqrt(e.reduce((a, x) => a + x * x, 0) / e.length) };
}

/** Kombinerer to normalfordelte anslag med vekt etter presisjon. */
export function kombiner(a, b) {
  if (!b) return { ...a, vektMaling: 0 };
  const wa = 1 / a.sd ** 2;
  const wb = 1 / b.sd ** 2;
  return { snitt: (a.snitt * wa + b.snitt * wb) / (wa + wb), sd: Math.sqrt(1 / (wa + wb)), vektMaling: wb / (wa + wb) };
}

/** Delstatens (eller distriktets) avvik fra landet, vektet mellom 2024 og 2020. */
export function lean(enhet, grunnlag, w = OPT.leanVekt2024) {
  return w * (enhet.d2024 - grunnlag.nasjonalt["2024"]) + (1 - w) * (enhet.d2020 - grunnlag.nasjonalt["2020"]);
}

/** Deterministisk tilfeldighetsgenerator (mulberry32) med normalfordelte trekk. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  const normal = () => {
    if (spare != null) { const s = spare; spare = null; return s; }
    let x; let y; let r;
    do { x = 2 * u() - 1; y = 2 * u() - 1; r = x * x + y * y; } while (r >= 1 || r === 0);
    const f = Math.sqrt((-2 * Math.log(r)) / r);
    spare = y * f;
    return x * f;
  };
  return { u, normal };
}

/**
 * Simulerer valgmannskollegiet.
 * scenarier: [{ w, snitt, sd }] – nasjonal andel for Demokratene (to-partiandel) i hvert scenario, med vekt.
 * Returnerer sannsynligheten for hvert utfall, fordelingen av valgmenn, sannsynligheten per enhet og hvor ofte
 * hver enhet er vippestaten (den som gir vinneren valgmann nummer 270).
 */
export function simuler(grunnlag, scenarier, opt = {}) {
  const o = { n: 20000, seed: 2028, ...OPT, ...opt };
  const R = rng(o.seed);
  const E = grunnlag.enheter;
  const L = E.map((e) => lean(e, grunnlag, o.leanVekt2024));
  const idx = Object.fromEntries(E.map((e, i) => [e.id, i]));
  const parent = E.map((e) => (e.stat ? idx[e.stat] : -1));
  const W = scenarier.reduce((a, s) => a + s.w, 0);
  const cum = [];
  let acc = 0;
  for (const s of scenarier) { acc += s.w / W; cum.push(acc); }
  const ev = new Array(539).fill(0);
  const vinnD = new Array(E.length).fill(0);
  const tipp = new Array(E.length).fill(0);
  const nat = [];
  let d = 0; let tie = 0;
  const share = new Float64Array(E.length);
  const stErr = new Float64Array(E.length);
  const order = E.map((_, i) => i);
  for (let k = 0; k < o.n; k++) {
    const x = R.u();
    const s = scenarier[Math.min(scenarier.length - 1, cum.findIndex((c) => x <= c))];
    const n = s.snitt + s.sd * R.normal();
    nat.push(n);
    let dEv = 0;
    for (let i = 0; i < E.length; i++) {
      if (parent[i] < 0) stErr[i] = o.statSd * R.normal();
    }
    for (let i = 0; i < E.length; i++) {
      const err = parent[i] < 0 ? stErr[i] : stErr[parent[i]] + o.distriktSd * R.normal();
      share[i] = n + L[i] + err;
      if (share[i] > 50) { dEv += E[i].valgmenn; vinnD[i]++; }
    }
    ev[dEv]++;
    if (dEv >= 270) d++;
    else if (dEv === 269) tie++;
    if (dEv !== 269) {
      const dWins = dEv >= 270;
      order.sort((a, b) => (dWins ? share[b] - share[a] : share[a] - share[b]));
      let c = 0;
      for (const i of order) { c += E[i].valgmenn; if (c >= 270) { tipp[i]++; break; } }
    }
  }
  let m = 0; let median = 0;
  for (let i = 0; i <= 538; i++) { m += ev[i]; if (m >= o.n / 2) { median = i; break; } }
  nat.sort((a, b) => a - b);
  const q = (p) => nat[Math.floor(p * (nat.length - 1))];
  return {
    pD: d / o.n, pR: (o.n - d - tie) / o.n, pUavgjort: tie / o.n, ev: ev.map((c) => c / o.n), medianD: median,
    enheter: Object.fromEntries(E.map((e, i) => [e.id, { pD: vinnD[i] / o.n, snitt: null, tipp: tipp[i] / o.n }])),
    nasjonalt: { p10: q(0.1), p50: q(0.5), p90: q(0.9) },
  };
}

/** Sannsynlighetene i et nominasjonsmarked, normalisert til 1. */
export function nominasjon(kurser) {
  const s = kurser.reduce((a, r) => a + r.p, 0);
  return Object.fromEntries(kurser.map((r) => [r.navn, r.p / s]));
}

/**
 * Hele prognosen på datoen: nasjonalt snitt, kandidateffekter og scenarier vektet med nominasjonsmarkedene.
 * Kandidater uten oppgjørsmålinger får effekt 0. De `topp` mest sannsynlige i hvert parti er egne scenarier,
 * resten samles i én «annen kandidat» med effekt 0.
 */
export function prognose(D, dato, opt = {}) {
  const o = { topp: 8, justering: 0, ...OPT, ...opt };
  const g = D.grunnlag;
  const pr = prior(g);
  const ms = nasjonaltSnitt(D.oppgjor, dato, o);
  const igjen = dager(dato, D.meta.valgdag);
  const mal = ms ? { snitt: ms.snitt, sd: malingSd(igjen) } : null;
  const nat = kombiner(pr, mal);
  const eff = kandidatEffekter(D.oppgjor, dato, o);
  const sideList = (key) => {
    const p = nominasjon(D.marked[key].kurser);
    const top = Object.entries(p).sort((a, b) => b[1] - a[1]).slice(0, o.topp);
    const rest = 1 - top.reduce((a, [, v]) => a + v, 0);
    return [...top.map(([navn, w]) => ({ navn, w, eff: eff[navn]?.eff ?? 0 })), ...(rest > 1e-9 ? [{ navn: null, w: rest, eff: 0 }] : [])];
  };
  const dem = sideList("dem");
  const rep = sideList("rep");
  // Kandidateffektene skaleres med målingenes vekt i utgangspunktet: langt fra valget teller de lite.
  const scen = [];
  for (const a of dem) for (const b of rep) scen.push({ w: a.w * b.w, d: a.navn, r: b.navn, snitt: nat.snitt + o.justering + nat.vektMaling * (a.eff + b.eff), sd: nat.sd });
  return { prior: pr, maling: ms && { ...ms, sd: mal.sd }, nasjonalt: nat, effekter: eff, dem, rep, scenarier: scen, dagerIgjen: igjen };
}
