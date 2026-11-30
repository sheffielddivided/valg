// Lager land/danmark/data/kommunekart.json: Danmarks 98 kommuner (+ Christiansø) som TopoJSON.
// Kilde: magnuslarsen/geoJSON-Danish-municipalities (Geodatastyrelsen og Danske Kommuner).
// Kjør: cd scripts/kart && npm install && node bygg_danmark_kommunekart.mjs
import { writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea } from "d3-geo";

const SRC = "https://raw.githubusercontent.com/magnuslarsen/geoJSON-Danish-municipalities/master/municipalities/municipalities.geojson";
const geo = await (await fetch(SRC)).json();

// Sørg for at ringene har den omløpsretningen d3 forventer (ytre ring mindre enn en halvkule).
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const out = polys.map((rings) => {
    const outer = { type: "Polygon", coordinates: [rings[0]] };
    return geoArea(outer) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings;
  });
  return { type: "MultiPolygon", coordinates: out };
};
// Kildefilen har én feature per øy; slå dem sammen per kommunekode.
const features = geo.features.map((f) => ({ type: "Feature", properties: { id: f.properties.lau_1, navn: f.properties.label_dk }, geometry: fix(f.geometry) }));
let topo = topology({ deler: { type: "FeatureCollection", features } });
const ids = [...new Set(features.map((f) => f.properties.id))];
const merged = ids.map((id) => ({
  type: "Feature", id, properties: { navn: features.find((f) => f.properties.id === id).properties.navn },
  geometry: merge(topo, topo.objects.deler.geometries.filter((g) => g.properties.id === id)),
}));
topo = topology({ kommuner: { type: "FeatureCollection", features: merged } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
const bad = feature(topo, topo.objects.kommuner).features.filter((f) => geoArea(f) > 1).length;
if (bad) throw new Error(`${bad} kommuner har feil omløpsretning`);
writeFileSync(new URL("../../land/danmark/data/kommunekart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/danmark/data/kommunekart.json med ${merged.length} kommuner`);
