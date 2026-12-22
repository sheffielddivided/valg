// Lager land/argentina/data/kart.json: de 23 provinsene og byen Buenos Aires som TopoJSON med objektet «k» og INDEC-koden som id.
// Byen er for liten til å synes, så den tegnes som en sirkel i havet øst for La Plata-elva.
// Kilde: Natural Earth 10m admin-1 (fritt i offentlig eie), lastet ned med scripts/kart/hent_naturalearth.py.
// Kjør: cd scripts/kart && npm run argentina
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as shapefile from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea, geoCircle } from "d3-geo";

const ISO = { B: "06", C: "02", K: "10", X: "14", W: "18", H: "22", U: "26", E: "30", P: "34", Y: "38", L: "42", F: "46", M: "50", N: "54", Q: "58", R: "62", A: "66", J: "70", D: "74", Z: "78", S: "82", G: "86", T: "90", V: "94" };
const NAVN = JSON.parse(readFileSync(new URL("../../land/argentina/data/president.json", import.meta.url))).prov;
const base = new URL("../../data/ne/raw/ne_10m_admin_1_states_provinces", import.meta.url).pathname;
const src = await shapefile.open(`${base}.shp`, `${base}.dbf`, { encoding: "utf-8" });
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const features = [];
for (let r = await src.read(); !r.done; r = await src.read()) {
  const f = r.value;
  if (f.properties.adm0_a3 !== "ARG") continue;
  const id = ISO[f.properties.iso_3166_2.split("-")[1].replace(/[\0\s]+/g, "")];
  if (!id) throw new Error(f.properties.iso_3166_2);
  if (id === "02") continue;
  const ps = polys(f.geometry).filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 2e-7);
  features.push({ type: "Feature", id, properties: { n: NAVN[id] }, geometry: { type: "MultiPolygon", coordinates: ps } });
}
let t = presimplify(topology({ k: { type: "FeatureCollection", features } }));
t = simplify(t, quantile(t, 0.6));
const land = feature(t, t.objects.k).features.map((f) => ({ ...f, geometry: { type: "MultiPolygon", coordinates: polys(f.geometry).filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) < 2 * Math.PI) } }));
land.push({ type: "Feature", id: "02", properties: { n: NAVN["02"] }, geometry: { type: "MultiPolygon", coordinates: [geoCircle().center([-55.1, -36.2]).radius(1).precision(8)().coordinates] } });
t = quantize(topology({ k: { type: "FeatureCollection", features: land } }), 2e4);
const bad = feature(t, t.objects.k).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`feil omløpsretning: ${bad.join(", ")}`);
const out = new URL("../../land/argentina/data/kart.json", import.meta.url);
mkdirSync(new URL(".", out), { recursive: true });
writeFileSync(out, JSON.stringify(t));
console.log(`argentina: ${land.length} områder, ${Math.round(readFileSync(out).length / 1024)} KB`);
