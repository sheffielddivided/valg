// Lager et lite TopoJSON-utsnitt (Europa, Nord-Amerika og nabolag) fra world-atlas 50m,
// og assets/geo/oseania.json (Australia og New Zealand) til innfeltet på forsidekartet.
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
const centerIn = (coords) => {
  const pts = coords.flat(Infinity);
  let [x0, y0, x1, y1] = [180, 90, -180, -90];
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return cx < -30 ? cy > 8 && cx > -170 : cy > 27 && cx < 60;
};
const inWindow = (f) => f.properties.name === "Russia" || centerIn(f.geometry.coordinates);
// Land med fjerne oversjøiske områder (Frankrike med Fransk Guyana, Réunion osv.) har midten av
// avgrensningsboksen utenfor vinduet. For dem beholdes bare delene som ligger i vinduet.
const trim = (f) => {
  if (inWindow(f) || f.geometry.type !== "MultiPolygon") return f;
  // Største del (målt i grader²) må ligge i vinduet, ellers holdes landet utenfor.
  const size = (poly) => { const p = poly[0]; let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return Math.abs(a); };
  const main = f.geometry.coordinates.reduce((a, b) => (size(b) > size(a) ? b : a));
  if (!centerIn(main)) return f;
  return { ...f, geometry: { type: "MultiPolygon", coordinates: f.geometry.coordinates.filter((poly) => centerIn(poly)) } };
};
const kept = all.filter((f) => f.geometry && f.properties.name !== "Antarctica").map(trim).filter(inWindow)
  .map((f) => ({ type: "Feature", id: f.id ?? f.properties.name, properties: { name: f.properties.name }, geometry: f.geometry }));

// Oseania (Australia og New Zealand) vises i et eget innfelt nede til venstre på forsidekartet.
// Bare øyene rundt fastlandene: ikke Chathamøyene, de subantarktiske øyene eller oversjøiske områder.
const near = (poly) => { const [x, y] = poly[0][0]; return x > 110 && x < 180 && y < -9 && y > -48; };
const oseania = all.filter((f) => ["036", "554"].includes(String(f.id)))
  .map((f) => ({ type: "Feature", id: f.id, properties: { name: f.properties.name }, geometry: { type: "MultiPolygon", coordinates: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).filter(near) } }));

let topo = topology({ land: { type: "FeatureCollection", features: kept } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.55));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y])); // fjern vektene fra presimplify
topo = quantize(topo, 1e4);
writeFileSync(new URL("../../assets/geo/verden.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev assets/geo/verden.json med ${kept.length} land`);

let topoO = presimplify(topology({ land: { type: "FeatureCollection", features: oseania } }));
topoO = simplify(topoO, quantile(topoO, 0.55));
topoO.arcs = topoO.arcs.map((arc) => arc.map(([x, y]) => [x, y]));
topoO = quantize(topoO, 1e4);
writeFileSync(new URL("../../assets/geo/oseania.json", import.meta.url), JSON.stringify(topoO));
console.log("Skrev assets/geo/oseania.json");
