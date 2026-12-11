// Lager land/irland/data/kart.json: valgkretsene ved valgene 2016, 2020 og 2024 som TopoJSON (objektene k2016, k2020, k2024).
// Kilde: Tailte Éireann (CC BY 4.0), «Constituency Boundaries – National Electoral Boundaries» 2013, 2017 og 2023.
// Id-en er kretsens nummer hos ElectionsIreland, slik at kartet kan kobles til land/irland/data/irland.json.
// Kjør: python3 scripts/irland/hent_data.py og bygg_data.py, deretter cd scripts/kart && npm install && node bygg_irland_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature, merge } from "topojson-client";
import { geoArea } from "d3-geo";

// Grensefilene er i Irish Transverse Mercator (EPSG:2157, GRS80). Invers transversal Mercator (Snyder 1987, s. 63–64).
function itmTilGrader([x, y]) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.99982, lat0 = (53.5 * Math.PI) / 180, lon0 = -8;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), e4 = e2 * e2, e6 = e4 * e2;
  const M = (p) => a * ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * p - ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * p)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * p) - ((35 * e6) / 3072) * Math.sin(6 * p));
  const mu = (M(lat0) + (y - 750000) / k0) / (a * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p1 = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu)
    + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const s1 = Math.sin(p1), c1 = Math.cos(p1), t1 = Math.tan(p1);
  const C = ep2 * c1 * c1, T = t1 * t1, N = a / Math.sqrt(1 - e2 * s1 * s1), R = (a * (1 - e2)) / (1 - e2 * s1 * s1) ** 1.5;
  const Dd = (x - 600000) / (N * k0);
  const lat = p1 - ((N * t1) / R) * (Dd ** 2 / 2 - ((5 + 3 * T + 10 * C - 4 * C * C - 9 * ep2) * Dd ** 4) / 24
    + ((61 + 90 * T + 298 * C + 45 * T * T - 252 * ep2 - 3 * C * C) * Dd ** 6) / 720);
  const lon = (Dd - ((1 + 2 * T + C) * Dd ** 3) / 6 + ((5 - 2 * C + 28 * T - 3 * C * C + 8 * ep2 + 24 * T * T) * Dd ** 5) / 120) / c1;
  return [+(lon0 + (lon * 180) / Math.PI).toFixed(6), +((lat * 180) / Math.PI).toFixed(6)];
}
const tilGrader = (g) => ({ ...g, coordinates: g.type === "Polygon" ? g.coordinates.map((r) => r.map(itmTilGrader)) : g.coordinates.map((p) => p.map((r) => r.map(itmTilGrader))) });
if (process.argv[2] === "test") { console.log(itmTilGrader([715830, 734697])); process.exit(0); }

const D = JSON.parse(readFileSync(new URL("../../land/irland/data/irland.json", import.meta.url)));
const norm = (s) => s.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const KILDER = { 2016: ["grenser_2013", "MAX_CON_NA"], 2020: ["grenser_2017", "CON_SEAT_"], 2024: ["grenser_2023", "ENG_NAME_VALUE"] };
// Navn som skrives ulikt i grensefilene og hos ElectionsIreland.
const ALIAS = { limerickcounty: "limerick" };

const objects = {};
for (const [year, [file, field]] of Object.entries(KILDER)) {
  const gj = JSON.parse(readFileSync(new URL(`../../data/irland/raw/kart/${file}.geojson`, import.meta.url)));
  const cons = D.cons[year];
  const byName = Object.fromEntries(Object.entries(cons).map(([id, c]) => [norm(c.n), id]));
  // Først én topologi med alle polygonene, så slås de sammen per valgkrets.
  if (gj.crs?.properties?.name?.includes("2157")) for (const f of gj.features) f.geometry = tilGrader(f.geometry);
  const topo0 = topology({ g: gj });
  const groups = {};
  for (const [i, f] of gj.features.entries()) {
    const navn = f.properties[field].replace(/\s*\(\d+\)\s*$/, "").trim();
    (groups[navn] ||= []).push(topo0.objects.g.geometries[i]);
  }
  const features = Object.entries(groups).map(([navn, geoms]) => {
    const id = byName[norm(navn)] ?? byName[ALIAS[norm(navn)]];
    if (!id) throw new Error(`${year}: fant ikke ${navn} hos ElectionsIreland`);
    const g = merge(topo0, geoms);
    // GeoJSON fra ArcGIS følger høyreregelen; d3 vil ha motsatt omløpsretning.
    const polys = (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings));
    return { type: "Feature", id, properties: { n: cons[id].n }, geometry: { type: "MultiPolygon", coordinates: polys.filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 5e-8).map((rings) => [rings[0], ...rings.slice(1).filter((r) => geoArea({ type: "Polygon", coordinates: [r.slice().reverse()] }) > 5e-9)]) } };
  });
  if (features.length !== Object.keys(cons).length) throw new Error(`${year}: ${features.length} kretser i kartet, ${Object.keys(cons).length} i resultatene`);
  // Hvert år forenkles for seg: kystlinjene i de tre grensefilene er nesten like, og en felles topologi
  // ville delt dem opp i titusenvis av korte buer som ikke kan forenkles.
  let t = presimplify(topology({ k: { type: "FeatureCollection", features } }));
  t = simplify(t, quantile(t, 0.01));
  objects[`k${year}`] = feature(t, t.objects.k);
  console.log(`${year}: ${features.length} valgkretser`);
}
let topo = topology(objects);
topo = quantize(topo, 1e4);
for (const k of Object.keys(objects)) {
  const bad = feature(topo, topo.objects[k]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`${k}: feil omløpsretning: ${bad.join(", ")}`);
}
const out = new URL("../../land/irland/data/kart.json", import.meta.url);
writeFileSync(out, JSON.stringify(topo));
console.log(`Skrev land/irland/data/kart.json (${Math.round(readFileSync(out).length / 1024)} KB)`);
