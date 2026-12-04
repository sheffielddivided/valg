// Lager land/sveits/data/kart.json: kommunene etter LAU 2024 (dagens inndeling, samme som BFS' resultater) med
// kanton i egenskapene, og innsjøene (BFS-nummer fra 9000) som eget lag. Kantongrensene tegnes i nettleseren som
// grensene mellom kommuner i ulike kantoner.
// Kilde: Eurostat GISCO, LAU 2024 (© EuroGeographics for de administrative grensene).
// Kjør: cd scripts/kart && npm install && node bygg_sveits_kart.mjs   (etter scripts/sveits/bygg_data.py)
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  return { type: "MultiPolygon", coordinates: oriented };
};
const names = JSON.parse(readFileSync(new URL("../../land/sveits/data/kommuner.json", import.meta.url))).names;
const t = JSON.parse(readFileSync(new URL("../../data/sveits/raw/kart/lau_2024.json", import.meta.url)));
const all = feature(t, Object.values(t.objects)[0]).features.map((f) => {
  const id = String(+f.properties.GISCO_ID.slice(5));
  return { type: "Feature", id, properties: { n: f.properties.LAU_NAME, kt: names[id]?.[1] ?? null }, geometry: fix(f.geometry) };
});
const k = all.filter((f) => +f.id < 9000);
const sjo = all.filter((f) => +f.id >= 9000);

let topo = topology({ k: { type: "FeatureCollection", features: k }, sjo: { type: "FeatureCollection", features: sjo } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo = quantize(topo, 1e4);
// små delflater kan kollapse og snu omløpsretning ved forenklingen: de fjernes
for (const o of Object.values(topo.objects)) {
  for (const g of o.geometries) {
    if (g.type !== "MultiPolygon") continue;
    const ok = g.arcs.filter((p) => geoArea(feature(topo, { type: "Polygon", arcs: p })) < 2 * Math.PI);
    if (ok.length < g.arcs.length) console.log("fjernet snudd delflate i", g.id);
    g.arcs = ok;
  }
}
for (const o of Object.keys(topo.objects)) {
  const bad = feature(topo, topo.objects[o]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning ${o}: ${bad.slice(0, 5).join(", ")}`);
}
for (const g of topo.objects.k.geometries) if (!g.properties.kt) delete g.properties.kt;
writeFileSync(new URL("../../land/sveits/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log("Skrev land/sveits/data/kart.json", Object.fromEntries(Object.entries(topo.objects).map(([key, o]) => [key, o.geometries.length])));
