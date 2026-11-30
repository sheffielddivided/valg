// Lager et lite TopoJSON-utsnitt (Europa, Nord-Amerika og nabolag) fra world-atlas 50m.
// Kjør: cd scripts/kart && npm install && npm run bygg
import { writeFileSync } from "node:fs";
import { feature, quantize } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";

const SRC = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json";
const world = await (await fetch(SRC)).json();
const all = feature(world, world.objects.countries).features;

// Grovt vindu rundt Europa og Nord-Amerika. Land utenfor vises ikke.
// Et land tas med hvis midten av avgrensningsboksen ligger i vinduet (Russland tas alltid med).
const inWindow = (f) => {
  if (f.properties.name === "Russia") return true;
  const pts = f.geometry.coordinates.flat(Infinity);
  let [x0, y0, x1, y1] = [180, 90, -180, -90];
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return cx < -30 ? cy > 8 && cx > -170 : cy > 27 && cx < 60;
};
const kept = all.filter((f) => f.geometry && inWindow(f) && f.properties.name !== "Antarctica")
  .map((f) => ({ type: "Feature", id: f.id ?? f.properties.name, properties: { name: f.properties.name }, geometry: f.geometry }));

let topo = topology({ land: { type: "FeatureCollection", features: kept } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.55));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y])); // fjern vektene fra presimplify
topo = quantize(topo, 1e4);
writeFileSync(new URL("../../assets/geo/verden.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev assets/geo/verden.json med ${kept.length} land`);
