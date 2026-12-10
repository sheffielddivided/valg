// Lager land/portugal/data/kart.json: de 308 kommunene (concelhos) som TopoJSON, slått sammen fra freguesiene i GISCO LAU 2024.
// Kilde: © EuroGeographics for de administrative grensene (GISCO, LAU 2024). Selvagens-øyene er utelatt.
// Kjør: python3 scripts/portugal/hent_data.py, deretter cd scripts/kart && npm install && node bygg_portugal_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea, geoCentroid } from "d3-geo";

const lau = JSON.parse(readFileSync(new URL("../../data/portugal/raw/kart/lau_2024.json", import.meta.url)));
const obj = Object.values(lau.objects)[0];
const muni = JSON.parse(readFileSync(new URL("../../land/portugal/data/kommuner.json", import.meta.url)));
const names = {};
for (const y of Object.keys(muni).sort()) for (const [k, m] of Object.entries(muni[y])) names[k] = { n: m.n, d: m.d };

const groups = {};
for (const g of obj.geometries) (groups[g.properties.GISCO_ID.slice(3, 7)] ||= []).push(g);
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  // Selvagens (Funchal) ligger nær Kanariøyene; de tas ikke med.
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 2e-9 && geoCentroid({ type: "Polygon", coordinates: rings })[1] > 31.5);
  return { type: "MultiPolygon", coordinates: kept };
};
const features = Object.entries(groups).map(([code, geoms]) => {
  if (!names[code]) throw new Error(`Mangler navn for ${code}`);
  return { type: "Feature", id: code, properties: names[code], geometry: fix(merge(lau, geoms)) };
});
if (features.length !== 308) throw new Error(`Fant ${features.length} kommuner, ventet 308`);
let topo = topology({ k: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.35));
topo = quantize(topo, 1e4);
const bad = feature(topo, topo.objects.k).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`Feil omløpsretning: ${bad.slice(0, 5).join(", ")}`);
writeFileSync(new URL("../../land/portugal/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/portugal/data/kart.json (${features.length} kommuner)`);
