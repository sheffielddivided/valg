// Lager land/italia/data/kart.json: Italias 20 regioner og provinser som TopoJSON.
// Kilde: openpolis/geojson-italy (ISTATs grenser, CC BY 4.0), via jsDelivr.
// Kjør: cd scripts/kart && npm install && node bygg_italia_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const read = (f) => JSON.parse(readFileSync(new URL(`../../data/italia/raw/${f}`, import.meta.url)));
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 1e-7);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const reg = read("limits_IT_regions.geojson").features.map((f) => ({ type: "Feature", id: f.properties.reg_name, properties: {}, geometry: fix(f.geometry) }));
const prov = read("limits_IT_provinces.geojson").features.map((f) => ({
  type: "Feature", id: String(f.properties.prov_istat_code_num), properties: { navn: f.properties.prov_name, reg: f.properties.reg_name }, geometry: fix(f.geometry),
}));
let topo = topology({ regioni: { type: "FeatureCollection", features: reg }, province: { type: "FeatureCollection", features: prov } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.08));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
for (const o of ["regioni", "province"]) {
  const bad = feature(topo, topo.objects[o]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning: ${bad.join(", ")}`);
}
writeFileSync(new URL("../../land/italia/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/italia/data/kart.json med ${reg.length} regioner og ${prov.length} provinser`);
