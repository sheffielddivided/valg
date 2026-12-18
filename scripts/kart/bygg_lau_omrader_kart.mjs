// Lager land/<land>/data/kart.json: kommunene i GISCO LAU 2024 slått sammen til områdene i omrader.json.
//   polen:    gminy → powiater (TERYT, fire siffer fra GISCO-koden)
//   tsjekkia: obce → okresy (ČSÚ-kodelisten pscoco, skrevet av scripts/tsjekkia/bygg_data.py)
//   hellas:   lokalsamfunn → valgkretsene fra 2019 (koblingen lau_krets.json, skrevet av scripts/hellas/bygg_data.py)
// Kilde: © EuroGeographics for de administrative grensene (GISCO, LAU 2024).
// Kjør: python3 scripts/kart/hent_lau.py polen=PL tsjekkia=CZ hellas=EL, bygg dataene, deretter node bygg_lau_omrader_kart.mjs <land>
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea } from "d3-geo";

const land = process.argv[2];
const file = (p) => new URL(`../../${p}`, import.meta.url);
const OPPSETT = {
  polen: { min: 370, keep: 0.3, area: (id) => { const s = id.slice(3); return s.slice(4, 6) + s.slice(9, 11); } },
  tsjekkia: {
    min: 77, keep: 0.35,
    area: (() => { const m = JSON.parse(readFileSync(file("data/tsjekkia/raw/kart/obec_okres.json"))); return (id) => m[id.slice(3)]; })(),
  },
  hellas: {
    min: 59, keep: 0.12,
    area: (() => { const m = JSON.parse(readFileSync(file("data/hellas/raw/kart/lau_krets.json"))); return (id) => m[id.slice(3)]; })(),
  },
};
const cfg = OPPSETT[land];
if (!cfg) throw new Error("Bruk: node bygg_lau_omrader_kart.mjs polen|tsjekkia|hellas");

const lau = JSON.parse(readFileSync(file(`data/${land}/raw/kart/lau_2024.json`)));
const obj = Object.values(lau.objects)[0];
const omr = JSON.parse(readFileSync(file(`land/${land}/data/omrader.json`)));
const names = {};
for (const y of Object.keys(omr).sort()) for (const [k, m] of Object.entries(omr[y])) names[k] = m.n;

const groups = {};
const missing = [];
for (const g of obj.geometries) {
  const a = cfg.area(g.properties.GISCO_ID);
  if (!a) { missing.push(g.properties.GISCO_ID); continue; }
  (groups[a] ||= []).push(g);
}
if (missing.length) throw new Error(`Uten område: ${missing.slice(0, 8).join(", ")} (${missing.length})`);
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  return { type: "MultiPolygon", coordinates: oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 1e-10) };
};
const features = Object.entries(groups).map(([code, geoms]) => ({ type: "Feature", id: code, properties: { n: names[code] ?? code }, geometry: fix(merge(lau, geoms)) }));
if (features.length < cfg.min) throw new Error(`Fant ${features.length} områder, ventet minst ${cfg.min}`);
const unnamed = features.filter((f) => !names[f.id]).map((f) => f.id);
if (unnamed.length) console.warn("Uten data:", unnamed.join(", "));
let topo = topology({ k: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, cfg.keep));
topo = quantize(topo, 1e4);
const bad = feature(topo, topo.objects.k).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`Feil omløpsretning: ${bad.slice(0, 5).join(", ")}`);
writeFileSync(file(`land/${land}/data/kart.json`), JSON.stringify(topo));
console.log(`Skrev land/${land}/data/kart.json (${features.length} områder)`);
