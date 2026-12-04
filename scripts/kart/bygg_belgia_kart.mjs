// Lager land/belgia/data/kart.json: kommunene (LAU 2014: 589 kommuner, LAU 2024: 581 kommuner fra 2019) og de 11
// valgkretsene fra 2014 (slått sammen fra kommunene) som TopoJSON.
// Kilde: Eurostat GISCO, LAU 2014 og 2024 (© EuroGeographics for de administrative grensene).
// Kjør: cd scripts/kart && npm install && node bygg_belgia_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea } from "d3-geo";

const read = (y) => {
  const t = JSON.parse(readFileSync(new URL(`../../data/belgia/raw/kart/lau_${y}.json`, import.meta.url)));
  const o = Object.values(t.objects)[0];
  return feature(t, o).features.map((f) => ({ type: "Feature", id: f.properties.GISCO_ID.slice(3), properties: { n: f.properties.LAU_NAME }, geometry: fix(f.geometry) }));
};
const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  return { type: "MultiPolygon", coordinates: oriented };
};
// valgkrets fra 2014 ut fra NIS-koden
const district = (nis) => {
  const a = Math.floor(nis / 1000);
  if (a === 21) return "BRU";
  if (a === 23 || a === 24) return "VBR";
  if (a === 25) return "BRW";
  return { 1: "ANT", 3: "WVL", 4: "OVL", 5: "HAI", 6: "LIE", 7: "LIM", 8: "LUX", 9: "NAM" }[Math.floor(nis / 10000)];
};

const k2014 = read(2014);
const k2024 = read(2024);
// valgkretsene: slå sammen kommunene i en egen topologi
const base = topology({ k: { type: "FeatureCollection", features: k2024 } });
const groups = {};
for (const g of base.objects.k.geometries) (groups[district(+g.id)] ||= []).push(g);
const kr = Object.entries(groups).map(([id, gs]) => ({ type: "Feature", id, properties: {}, geometry: merge(base, gs) }));

let topo = topology({ k2014: { type: "FeatureCollection", features: k2014 }, k2024: { type: "FeatureCollection", features: k2024 }, kr: { type: "FeatureCollection", features: kr } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo = quantize(topo, 1e4);
for (const o of Object.keys(topo.objects)) {
  const bad = feature(topo, topo.objects[o]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning ${o}: ${bad.slice(0, 5).join(", ")}`);
}
writeFileSync(new URL("../../land/belgia/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log("Skrev land/belgia/data/kart.json", Object.fromEntries(Object.entries(topo.objects).map(([k, o]) => [k, o.geometries.length])));
