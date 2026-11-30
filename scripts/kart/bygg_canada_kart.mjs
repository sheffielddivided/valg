// Lager land/canada/data/kretskart.json: de 343 valgkretsene (inndelingen fra 2023, brukt i 2025)
// som TopoJSON. Kilde: Elections Canada, FederalElectoralDistricts_2025_SHP.zip (Open Government Licence – Canada).
// Koordinatene beholdes i Statistics Canadas Lambert-projeksjon (meter) og tegnes med d3.geoIdentity.
// Kjør: cd scripts/kart && npm install && node bygg_canada_kart.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as shapefile from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import polygonClipping from "polygon-clipping";

const zip = new URL("../../data/canada/raw/fed2025_shp.zip", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "fed-"));
execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
const base = join(dir, "SHP", readdirSync(join(dir, "SHP")).find((f) => f.endsWith(".shp")).replace(/\.shp$/, ""));
const geo = await shapefile.read(`${base}.shp`, `${base}.dbf`);

// Planar areal for å droppe bittesmå øyer (under 2 km²) i kretser med flere deler.
const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(a / 2); };
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const kept = polys.filter((rings) => ringArea(rings[0]) > 2e6);
  return { type: "MultiPolygon", coordinates: kept.length ? kept : polys };
};
// Noen kretser består av flere rader i filen; de slås sammen til én MultiPolygon.
const byId = new Map();
for (const f of geo.features) {
  const id = String(f.properties.FED_NUM);
  const g = fix(f.geometry);
  if (byId.has(id)) byId.get(id).geometry.coordinates.push(...g.coordinates);
  else byId.set(id, { type: "Feature", id, properties: { prov: Math.floor(f.properties.FED_NUM / 1000) }, geometry: g });
}
const features = [...byId.values()];

// Kretsgrensene følger ikke kysten (havområder er med). Store kretser klippes derfor mot Canadas
// landkontur fra Natural Earth 10m (world-atlas), projisert til samme Lambert-projeksjon (NAD83/GRS80,
// Statistics Canada: parallellene 49 og 77, sentralmeridian -91.8667, origo 63.390675, falsk øst 6 200 000,
// falsk nord 3 000 000). Små bykretser klippes ikke, så kystlinjen i byene ikke blir unøyaktig.
const a = 6378137, f = 1 / 298.257222101, e = Math.sqrt(2 * f - f * f), rad = Math.PI / 180;
const mF = (p) => Math.cos(p) / Math.sqrt(1 - e * e * Math.sin(p) ** 2);
const tF = (p) => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
const [p1, p2, p0, l0] = [49 * rad, 77 * rad, 63.390675 * rad, -91.86666666666666 * rad];
const n = Math.log(mF(p1) / mF(p2)) / Math.log(tF(p1) / tF(p2));
const F = mF(p1) / (n * tF(p1) ** n);
const r0 = a * F * tF(p0) ** n;
const lcc = ([lon, lat]) => {
  const r = a * F * tF(lat * rad) ** n;
  const th = n * (lon * rad - l0);
  return [6200000 + r * Math.sin(th), 3000000 + r0 - r * Math.cos(th)];
};
const world = JSON.parse(readFileSync(new URL("../../data/canada/raw/countries-10m.json", import.meta.url)));
const canada = feature(world, world.objects.countries).features.find((c) => c.id === "124");
const land = canada.geometry.coordinates.map((poly) => poly.map((ring) => ring.map(lcc)));
const BIG = 2e9; // 2 000 km²
let clipped = 0;
for (const f of features) {
  const area = f.geometry.coordinates.reduce((s, poly) => s + ringArea(poly[0]), 0);
  if (area < BIG) continue;
  const out = polygonClipping.intersection(f.geometry.coordinates, land);
  if (out.length) { f.geometry = { type: "MultiPolygon", coordinates: out.filter((poly) => ringArea(poly[0]) > 2e6) }; clipped++; }
}
console.log(`Klippet ${clipped} store kretser mot kystlinjen`);
let topo = topology({ kretser: { type: "FeatureCollection", features } });
topo = presimplify(topo);
topo = simplify(topo, +(process.env.MINW || 4e5)); // minste trekantareal i m²
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 3e4);
writeFileSync(new URL("../../land/canada/data/kretskart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/canada/data/kretskart.json med ${features.length} valgkretser`);
