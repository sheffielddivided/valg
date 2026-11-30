// Lager land/frankrike/data/kretskart.json: valgkretsene (inndelingen brukt 2012–2024) som TopoJSON.
// Kilde: Contours géographiques des circonscriptions législatives (data.gouv.fr, Licence Ouverte 2.0).
// Kretsene i Ny-Caledonia, Fransk Polynesia, Wallis og Futuna, Saint-Barthélemy/Saint-Martin og
// for franskmenn i utlandet finnes ikke i filen.
// Kjør: cd scripts/kart && npm install && node bygg_frankrike_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const geo = JSON.parse(readFileSync(new URL("../../data/frankrike/raw/circ_p10.geojson", import.meta.url)));
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 3e-8);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const features = geo.features.map((f) => ({
  type: "Feature", id: f.properties.codeCirconscription, properties: { dep: f.properties.codeDepartement }, geometry: fix(f.geometry),
}));
let topo = topology({ kretser: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.15));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 2e4);
const bad = feature(topo, topo.objects.kretser).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`Feil omløpsretning: ${bad.join(", ")}`);
writeFileSync(new URL("../../land/frankrike/data/kretskart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/frankrike/data/kretskart.json med ${features.length} valgkretser`);
