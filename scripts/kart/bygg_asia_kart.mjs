// Lager land/<land>/data/kart.json for Taiwan, Japan og Sør-Korea: fylkene, prefekturene og provinsene
// (første administrative nivå) som TopoJSON med objektet «k» og ISO 3166-2-koden uten landprefiks som id.
// Kilde: Natural Earth 10m admin-1 (fritt i offentlig eie), lastet ned med scripts/kart/hent_naturalearth.py.
// Kjør: python3 scripts/kart/hent_naturalearth.py && cd scripts/kart && npm install && node bygg_asia_kart.mjs taiwan
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import * as shapefile from "shapefile";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const LAND = { taiwan: "TWN", japan: "JPN", "sor-korea": "KOR" };
const land = process.argv[2];
if (!LAND[land]) throw new Error(`Bruk: node bygg_asia_kart.mjs ${Object.keys(LAND).join("|")}`);
const base = new URL("../../data/ne/raw/ne_10m_admin_1_states_provinces", import.meta.url).pathname;
const src = await shapefile.open(`${base}.shp`, `${base}.dbf`, { encoding: "utf-8" });
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const features = [];
for (let r = await src.read(); !r.done; r = await src.read()) {
  const f = r.value;
  if (f.properties.adm0_a3 !== LAND[land]) continue;
  const id = f.properties.iso_3166_2.split("-")[1].replace(/[\0\s]+/g, "");
  // Fjerne øyer langt ute i havet (Ogasawara, Minamitorishima og Okinotorishima) gjør kartet over Japan for lite.
  const fjern = (rings) => land === "japan" && rings[0].every(([x, y]) => x > 135 && y < 31);
  const ps = polys(f.geometry).filter((rings) => !fjern(rings) && geoArea({ type: "Polygon", coordinates: rings }) > 2e-8);
  features.push({ type: "Feature", id, properties: {}, geometry: { type: "MultiPolygon", coordinates: ps } });
}
let t = presimplify(topology({ k: { type: "FeatureCollection", features } }));
t = simplify(t, quantile(t, 0.35));
const forenklet = feature(t, t.objects.k).features.map((f) => ({ ...f, geometry: { type: "MultiPolygon", coordinates: polys(f.geometry).filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) < 2 * Math.PI) } }));
t = quantize(topology({ k: { type: "FeatureCollection", features: forenklet } }), 5e4);
const bad = feature(t, t.objects.k).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
if (bad.length) throw new Error(`feil omløpsretning: ${bad.join(", ")}`);
mkdirSync(new URL(`../../land/${land}/data/`, import.meta.url), { recursive: true });
const out = new URL(`../../land/${land}/data/kart.json`, import.meta.url);
writeFileSync(out, JSON.stringify(t));
console.log(`${land}: ${features.length} områder (${features.map((f) => f.id).sort().join(" ")}), ${Math.round(readFileSync(out).length / 1024)} KB`);
