// Lager land/spania/data/provinskart.json: Spanias 52 provinser som forenklet TopoJSON.
// Kilde: codeforgermany/click_that_hood (spain-provinces.geojson).
// Kjør: cd scripts/kart && npm install && node bygg_spania_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const geo = JSON.parse(readFileSync(new URL("../../data/spania/raw/spain-provinces.geojson", import.meta.url)));
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  // Dropp holmer under ca. 2 km² (5e-8 steradianer); de forsvinner uansett ved forenklingen.
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 5e-8);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const features = geo.features.map((f) => ({ type: "Feature", id: f.properties.cod_prov, properties: { navn: f.properties.name }, geometry: fix(f.geometry) }));
let topo = topology({ provinser: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.25));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
const bad = feature(topo, topo.objects.provinser).features.filter((f) => geoArea(f) > 1).length;
if (bad) throw new Error(`Feil omløpsretning: ${feature(topo, topo.objects.provinser).features.filter((f) => geoArea(f) > 1).map((f) => f.properties.navn).join(", ")}`);
writeFileSync(new URL("../../land/spania/data/provinskart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/spania/data/provinskart.json med ${features.length} provinser`);
