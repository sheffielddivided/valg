// Lager land/chile/data/kart.json med åtte objekter: k60 og k28 (valgkretsene til 2013 og fra 2017) og provinsene og regionene i presidentvalgene
// (p16, p24, p25, r13, r15, r16). Chile er 4300 km langt og 180 km bredt, så landet er delt i tre stykker ved siden av hverandre:
// nord, midten (halvannen gang så stort) og sør, og i kretskartene er Santiago by forstørret under midten. Punktene regnes først om til et plan og
// så tilbake til lengde og bredde nær ekvator, slik at nettsidens Mercator-projeksjon tegner planet uforandret.
// Kilder: geoBoundaries (provinser, ODbL) og kretskartene fra scripts/chile/kart_kretser.py. Påskeøya og andre øyer langt til havs er utelatt.
// Kjør: python3 scripts/chile/kart_kretser.py && cd scripts/kart && npm run chile
import { readFileSync } from "node:fs";
import clip from "polygon-clipping";
import { topology } from "topojson-server";
import { merge } from "topojson-client";
import { presimplify, simplify } from "topojson-simplify";
import { multi, polys, skriv } from "./kartfelles.mjs";

const les = (n) => JSON.parse(readFileSync(new URL(`../../data/chile/raw/kart/${n}.geojson`, import.meta.url)));
const lesData = (n) => JSON.parse(readFileSync(new URL(`../../land/chile/data/${n}.json`, import.meta.url)));
const P = lesData("president");
const C = lesData("chile").circles;
const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Stykkene: [lengdegrad i vest, breddegrad i nord, cos(bredde), skala, x og y i planet (km)].
const NORD = [-72, -17.4, 0.91, 1, 0, 0];
const MIDT = [-74, -31.9, 0.82, 1.5, 560, 0];
const SOR = [-75.9, -37.5, 0.68, 0.8, 1180, 0];
const BY = [-70.86, -33.3, 0.835, 11.5, 600, 1240];
const BYGRENSE = [[[-70.86, -33.3], [-70.45, -33.3], [-70.45, -33.68], [-70.86, -33.68], [-70.86, -33.3]]];
const R = 4000; // km i planet per radian
const D = 180 / Math.PI;
const plan = ([w, n, c, s, x0, y0]) => ([lon, lat]) => {
  const x = x0 + (lon - w) * 111.2 * c * s;
  const y = y0 + (n - lat) * 111.2 * s;
  return [((x - 800) / R) * D, (2 * Math.atan(Math.exp((820 - y) / R)) - Math.PI / 2) * D];
};
const flytt = (ps, stykke) => { const f = plan(stykke); return ps.map((rings) => rings.map((r) => r.map(f))); };
const areal = (r) => Math.abs(r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0) / 2);
/** Øyer under 40 km² og alt vest for 76 grader er utelatt. */
const stor = (ps) => { const q = ps.filter((r) => r[0][0][0] > -76 && r[0][0][1] > -56.2 && areal(r[0]) > 0.004); return q.length ? q : ps.filter((r) => r[0][0][0] > -76); };

function figurer(fs, stykke, navn, medBy = false) {
  // Forenkler litt før flyttingen, ellers blir utsnittet av byen tungt å regne på.
  let t = presimplify(topology({ k: { type: "FeatureCollection", features: fs } }));
  t = simplify(t, 2e-6);
  return t.objects.k.geometries.map((g) => {
    const ps = stor(polys(merge(t, [g])));
    const ut = flytt(ps, stykke(g.id));
    const by = medBy ? clip.intersection(ps, [BYGRENSE]) : [];
    return multi(g.id, navn(g.id), by.length ? [...ut, ...flytt(by, BY)] : ut);
  });
}

const nr = (id) => +id.slice(1);
const objekter = {};
objekter.k60 = figurer(les("kretser60").features, (id) => (nr(id) <= 9 ? NORD : nr(id) <= 47 ? MIDT : SOR), (id) => C["2013"][id], true);
objekter.k28 = figurer(les("kretser28").features, (id) => (nr(id) <= 5 ? NORD : nr(id) <= 21 ? MIDT : SOR), (id) => C["2025"][id], true);

// Provinsene slås sammen til inndelingene i president.json.
let pt = presimplify(topology({ k: { type: "FeatureCollection", features: les("provinser").features.map((f) => ({ ...f, id: slug(f.properties.shapeName.replace(/^Provincia (de )?/, "").replace(/ Province$/, "").replace(/^Easter Island$/, "Easter")) })) } }));
pt = simplify(pt, 2e-6);
const NORDLIGE = new Set(["arica-y-parinacota", "tarapaca", "antofagasta", "atacama", "coquimbo"]);
const SORLIGE = new Set(["malleco", "cautin", "la-araucania", "valdivia", "los-rios", "osorno", "llanquihue", "los-lagos", "chiloe", "aysen", "magallanes"]);
for (const [ind, m] of Object.entries(P.inndeling)) {
  const grupper = {};
  for (const g of pt.objects.k.geometries) {
    if (g.id === "easter") continue;
    if (!m[g.id]) throw new Error(`${ind}: ${g.id}`);
    (grupper[m[g.id]] ??= []).push(g);
  }
  const fs = Object.entries(grupper).map(([id, gs]) => ({ type: "Feature", id, properties: {}, geometry: merge(pt, gs) }));
  objekter[ind] = figurer(fs, (id) => (NORDLIGE.has(id) ? NORD : SORLIGE.has(id) ? SOR : MIDT), (id) => P.prov[id]);
}
const tekst = (x, y, t, bare) => [((x - 800) / R) * D, (2 * Math.atan(Math.exp((820 - y) / R)) - Math.PI / 2) * D, t, ...(bare ? [bare] : [])];
skriv("chile", objekter, { andel: +(process.env.ANDEL ?? 0.12), tekster: [tekst(120, 60, "Nord"), tekst(620, 120, "Midten"), tekst(820, 1200, "Santiago by", "k"), tekst(1600, 300, "Sør")] });
