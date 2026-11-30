// Lager land/norge/data/kommunekart.json: dagens 357 kommuner (2024) som forenklet TopoJSON.
// Kilde: robhop/fylker-og-kommuner, basert på Kartverkets data (CC BY 4.0).
// Kjør: cd scripts/kart && npm install && node bygg_kommunekart.mjs
import { writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize } from "topojson-client";

const SRC = "https://raw.githubusercontent.com/robhop/fylker-og-kommuner/main/Kommuner-M.geojson";
const geo = await (await fetch(SRC)).json();
// d3-geo krever ytre ringer med klokka og hull mot klokka (motsatt av GeoJSON-standarden).
const signedArea = (ring) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return a / 2; // > 0 betyr mot klokka i denne formelen
};
const orient = (ring, clockwise) => ((signedArea(ring) > 0) === clockwise ? ring : ring.slice().reverse());
const rewind = (g) => {
  const poly = (rings) => rings.map((r, i) => orient(r, i !== 0));
  if (g.type === "Polygon") return { type: "Polygon", coordinates: poly(g.coordinates) };
  if (g.type === "MultiPolygon") return { type: "MultiPolygon", coordinates: g.coordinates.map(poly) };
  return g;
};
const features = geo.features.map((f) => ({
  type: "Feature",
  id: f.properties.kommunenummer,
  properties: { navn: f.properties.kommunenavn },
  geometry: rewind(f.geometry),
}));
let topo = topology({ kommuner: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
writeFileSync(new URL("../../land/norge/data/kommunekart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/norge/data/kommunekart.json med ${features.length} kommuner`);
