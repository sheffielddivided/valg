// Lager land/osterrike/data/kart.json: kommunene etter LAU 2024 (Wien er én kommune) og de ni delstatene (slått
// sammen fra kommunene) som TopoJSON. Lager også data/osterrike/kommunenokkel.json, som knytter kommunekodene i
// LAU 2013, 2017 og 2019 til kommunen i 2024 som dekker tyngdepunktet når koden ikke finnes i 2024 (sammenslåinger, særlig Steiermark 2015).
// Kilde: Eurostat GISCO, LAU 2013, 2017, 2019 og 2024 (© EuroGeographics for de administrative grensene).
// Kjør: cd scripts/kart && npm install && node bygg_osterrike_kart.mjs   (før scripts/osterrike/bygg_data.py)
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea, geoCentroid, geoContains, geoDistance } from "d3-geo";

const fix = (g) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const oriented = polys.map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
  return { type: "MultiPolygon", coordinates: oriented };
};
const read = (y) => {
  const t = JSON.parse(readFileSync(new URL(`../../data/osterrike/raw/kart/lau_${y}.json`, import.meta.url)));
  const o = Object.values(t.objects)[0];
  return feature(t, o).features.map((f) => ({ type: "Feature", id: f.properties.GISCO_ID.slice(3), properties: { n: f.properties.LAU_NAME }, geometry: fix(f.geometry) }));
};
// største delpolygon: tyngdepunktet av den ligger nesten alltid inne i kommunen
const mainPart = (f) => {
  const parts = f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c }));
  return parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
};

const k2024 = read(2024);
const ids2024 = new Set(k2024.map((f) => f.id));
const centers = k2024.map((f) => [f, geoCentroid(f)]);
const nokkel = {};
for (const y of [2013, 2017, 2019]) {
  const m = (nokkel[y] = {});
  for (const f of read(y)) {
    if (ids2024.has(f.id)) continue; // uendret kode: samme kommune (eventuelt utvidet)
    const c = geoCentroid(mainPart(f));
    let hit = k2024.find((g) => geoContains(g, c));
    if (!hit) hit = centers.reduce((a, b) => (geoDistance(b[1], c) < geoDistance(a[1], c) ? b : a))[0];
    m[f.id] = hit.id;
  }
  console.log(y, "omkodet", Object.keys(m).length);
}
writeFileSync(new URL("../../data/osterrike/kommunenokkel.json", import.meta.url), JSON.stringify(nokkel, null, 0));

const base = topology({ k: { type: "FeatureCollection", features: k2024 } });
const groups = {};
for (const g of base.objects.k.geometries) (groups[g.id[0]] ||= []).push(g);
const land = Object.entries(groups).map(([id, gs]) => ({ type: "Feature", id, properties: {}, geometry: merge(base, gs) }));

let topo = topology({ k: { type: "FeatureCollection", features: k2024 }, land: { type: "FeatureCollection", features: land } });
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.3));
topo = quantize(topo, 1e4);
for (const o of Object.keys(topo.objects)) {
  const bad = feature(topo, topo.objects[o]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`Feil omløpsretning ${o}: ${bad.slice(0, 5).join(", ")}`);
}
writeFileSync(new URL("../../land/osterrike/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log("Skrev land/osterrike/data/kart.json", Object.fromEntries(Object.entries(topo.objects).map(([k, o]) => [k, o.geometries.length])));
