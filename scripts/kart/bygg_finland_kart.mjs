// Lager land/finland/data/kart.json: kommunene (2015, 2019, 2023) og valgkretsene (2023) som TopoJSON.
// Kilde: Tilastokeskus, geo.stat.fi (tilastointialueet: kunta4500k_ÅÅÅÅ, vaalipiiri4500k_2023), CC BY 4.0.
// Kjør: cd scripts/kart && npm install && node bygg_finland_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const read = (f) => JSON.parse(readFileSync(new URL(`../../data/finland/raw/kart/${f}.geojson`, import.meta.url)));
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 2e-7);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const objects = {};
for (const y of [2015, 2019, 2023]) {
  objects[`k${y}`] = { type: "FeatureCollection", features: read(`kunta4500k_${y}`).features.map((f) => ({ type: "Feature", id: f.properties.kunta, properties: { n: f.properties.nimi }, geometry: fix(f.geometry) })) };
}
objects.vp = { type: "FeatureCollection", features: read("vaalipiiri4500k_2023").features.map((f) => ({ type: "Feature", id: f.properties.vaalipiiri, properties: { n: f.properties.nimi }, geometry: fix(f.geometry) })) };
let topo = topology(objects);
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.35));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
for (const o of Object.keys(objects)) {
  const bad = feature(topo, topo.objects[o]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning ${o}: ${bad.slice(0, 5).join(", ")}`);
}
writeFileSync(new URL("../../land/finland/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log("Skrev land/finland/data/kart.json");
