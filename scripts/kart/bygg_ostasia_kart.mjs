// Lager assets/geo/ostasia.json til innfeltet for Øst-Asia på forsidekartet: Japan, Sør-Korea og Taiwan,
// med Kina, Nord-Korea, Mongolia og Russland som bakgrunn. Kilde: world-atlas 50m (Natural Earth).
// Kjør: cd scripts/kart && npm install && node bygg_ostasia_kart.mjs
import { writeFileSync } from "node:fs";
import { feature, quantize } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import polygonClipping from "polygon-clipping";

const SRC = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json";
const world = await (await fetch(SRC)).json();
const all = feature(world, world.objects.countries).features;
const IDS = ["392", "410", "158", "156", "408", "496", "643"];
// Utsnitt rundt Korea, Japan og Taiwan; landene klippes til rammen.
const BOX = [[[112, 20], [150, 20], [150, 47], [112, 47], [112, 20]]];
const features = all.filter((f) => IDS.includes(String(f.id))).map((f) => {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  // polygon-clipping gir ytre ringer mot klokka (RFC 7946); d3 vil ha dem med klokka.
  const clipped = polygonClipping.intersection(polys, BOX).map((poly) => poly.map((ring) => ring.slice().reverse()));
  return { type: "Feature", id: String(f.id), properties: { name: f.properties.name }, geometry: { type: "MultiPolygon", coordinates: clipped } };
}).filter((f) => f.geometry.coordinates.length);
let t = presimplify(topology({ land: { type: "FeatureCollection", features } }));
t = simplify(t, quantile(t, 0.5));
t.arcs = t.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
t = quantize(t, 1e4);
writeFileSync(new URL("../../assets/geo/ostasia.json", import.meta.url), JSON.stringify(t));
console.log(`Skrev assets/geo/ostasia.json med ${features.length} land`);
