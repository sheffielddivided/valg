// Lager assets/geo/soramerika.json til innfeltet for Sør-Amerika på forsidekartet. Kilde: world-atlas 50m (Natural Earth).
// Kjør: cd scripts/kart && npm install && npm run soramerika
import { writeFileSync } from "node:fs";
import { feature, quantize } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { geoArea } from "d3-geo";

const SRC = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json";
const world = await (await fetch(SRC)).json();
const IDS = ["032", "068", "076", "152", "170", "218", "328", "600", "604", "740", "858", "862", "254", "250"];
const features = feature(world, world.objects.countries).features.filter((f) => IDS.includes(String(f.id))).flatMap((f) => {
  const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)
    // Bare deler i Sør-Amerika (Fransk Guyana ligger i Frankrike i kilden, og tas med som bakgrunn), uten småøyer.
    .filter((p) => p[0].every(([x, y]) => x > -83 && x < -33 && y < 13.5) && geoArea({ type: "Polygon", coordinates: p }) > 2e-5);
  const id = String(f.id) === "250" ? "254" : String(f.id);
  return polys.length ? [{ type: "Feature", id, properties: { name: f.properties.name }, geometry: { type: "MultiPolygon", coordinates: polys } }] : [];
});
let t = presimplify(topology({ land: { type: "FeatureCollection", features } }));
t = quantize(simplify(t, quantile(t, 0.6)), 1e4);
writeFileSync(new URL("../../assets/geo/soramerika.json", import.meta.url), JSON.stringify(t));
console.log(`Skrev assets/geo/soramerika.json med ${features.length} land`);
