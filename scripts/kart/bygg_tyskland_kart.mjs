// Lager land/tyskland/data/valgkretskart.json: de 299 valgkretsene fra 2025 som TopoJSON.
// Kilde: Die Bundeswahlleiterin, btw25_geometrie_wahlkreise_vg250_shp_geo.zip
// (© GeoBasis-DE / BKG, Datenlizenz Deutschland 2.0).
// Kjør: cd scripts/kart && npm install && node bygg_tyskland_kart.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as shapefile from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const zip = new URL("../../data/tyskland/raw/btw25_geometrie_wahlkreise_vg250_shp_geo.zip", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "wkr-"));
execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
const base = join(dir, "btw25_geometrie_wahlkreise_vg250_shp_geo");
const geo = await shapefile.read(`${base}.shp`, `${base}.dbf`, { encoding: "utf-8" });

const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 5e-8);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const features = geo.features.map((f) => ({
  type: "Feature", id: String(f.properties.WKR_NR).padStart(3, "0"),
  properties: { land: String(f.properties.LAND_NR).padStart(2, "0") }, geometry: fix(f.geometry),
}));
let topo = topology({ kretser: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.12));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
const bad = feature(topo, topo.objects.kretser).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`Feil omløpsretning: ${bad.join(", ")}`);
writeFileSync(new URL("../../land/tyskland/data/valgkretskart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/tyskland/data/valgkretskart.json med ${features.length} valgkretser`);
