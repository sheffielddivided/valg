// Lager land/nederland/data/kommunekart.json: kommunegrensene for valgårene 2010, 2012, 2021, 2023 og 2025.
// Kilde: cartomap/nl (CBS/PDOK, generaliserte gemeentegrenzen), via cartomap.github.io.
// Kjør: cd scripts/kart && npm install && node bygg_nederland_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const YEARS = [2010, 2012, 2021, 2023, 2025];
const objects = {};
for (const y of YEARS) {
  const t = JSON.parse(readFileSync(new URL(`../../data/nederland/raw/kart/gemeente_${y}.topojson`, import.meta.url)));
  const fc = feature(t, Object.values(t.objects)[0]);
  objects[`g${y}`] = { type: "FeatureCollection", features: fc.features.map((f) => ({ type: "Feature", id: f.properties.statcode, properties: { n: f.properties.statnaam }, geometry: f.geometry })) };
}
let topo = topology(objects);
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topo = quantize(topo, 1e4);
for (const y of YEARS) {
  const bad = feature(topo, topo.objects[`g${y}`]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning ${y}: ${bad.slice(0, 5).join(", ")}`);
}
writeFileSync(new URL("../../land/nederland/data/kommunekart.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev land/nederland/data/kommunekart.json (${YEARS.join(", ")})`);
