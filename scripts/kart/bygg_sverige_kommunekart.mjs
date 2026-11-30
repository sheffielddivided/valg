// Lager land/sverige/data/kommunekart.json: Sveriges 290 kommuner som forenklet TopoJSON.
// Kilde: okfse/sweden-geojson (Open Knowledge Sverige), basert på offentlige kartdata.
// Kjør: cd scripts/kart && npm install && node bygg_sverige_kommunekart.mjs
import { writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";

const SRC = "https://raw.githubusercontent.com/okfse/sweden-geojson/master/swedish_municipalities.geojson";
const geo = await (await fetch(SRC)).json();

// d3-geo krever ytre ringer med klokka (sfærisk). Snu ringene hvis en kommune ville dekket
// nesten hele kloden (areal > 2π steradianer).
const ringArea = (ring) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return a; // fortegnet avgjør retningen; d3 vil ha motsatt av GeoJSON-standarden
};
const orient = (ring, cw) => ((ringArea(ring) > 0) === cw ? ring : ring.slice().reverse());
const rewind = (g) => {
  const poly = (rings) => rings.map((r, i) => orient(r, i !== 0));
  if (g.type === "Polygon") return { type: "Polygon", coordinates: poly(g.coordinates) };
  return { type: "MultiPolygon", coordinates: g.coordinates.map(poly) };
};
const features = geo.features.map((f) => ({
  type: "Feature", id: f.properties.id, properties: { navn: f.properties.kom_namn }, geometry: rewind(f.geometry),
}));
let topo = topology({ kommuner: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.35));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
const { geoArea } = await import("d3-geo");
const bad = feature(topo, topo.objects.kommuner).features.filter((f) => geoArea(f) > 1).length;
if (bad) throw new Error(`${bad} kommuner har feil omløpsretning`);
writeFileSync(new URL("../../land/sverige/data/kommunekart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/sverige/data/kommunekart.json med ${features.length} kommuner`);
