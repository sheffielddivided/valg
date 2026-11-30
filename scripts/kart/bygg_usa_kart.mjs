// Lager land/usa/data/distriktskart.json: kongressdistriktene for den 119. kongressen (valgt i 2024)
// som TopoJSON. Kilde: U.S. Census Bureau, cartographic boundary file cb_2024_us_cd119_20m (offentlig eiendom).
// District of Columbia og Puerto Rico (delegater uten stemmerett) er holdt utenfor.
// Kjør: cd scripts/kart && npm install && node bygg_usa_kart.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as shapefile from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const zip = new URL("../../data/usa/raw/cb_2024_us_cd119_20m.zip", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "cd-"));
execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
const geo = await shapefile.read(join(dir, "cb_2024_us_cd119_20m.shp"), join(dir, "cb_2024_us_cd119_20m.dbf"));
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  const kept = oriented.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 2e-8);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : oriented };
};
const features = geo.features.filter((f) => !["11", "72"].includes(f.properties.STATEFP)).map((f) => ({
  type: "Feature", id: f.properties.GEOID, properties: { st: f.properties.STATEFP }, geometry: fix(f.geometry),
}));
let topo = topology({ distrikter: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.35));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 2e4);
const bad = feature(topo, topo.objects.distrikter).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`Feil omløpsretning: ${bad.join(", ")}`);
writeFileSync(new URL("../../land/usa/data/distriktskart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/usa/data/distriktskart.json med ${features.length} distrikter`);
