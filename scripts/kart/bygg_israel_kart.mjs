// Kart til Israel-studien: Israel, Vestbredden og Gaza og nabolandene fra Natural Earth 10m (world-atlas),
// klippet til et vindu rundt Israel. Tettstedene tegnes som punkter fra koordinatene i tettsteder.json.
// Kjør: cd scripts/kart && npm run israel
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { feature, quantize } from "topojson-client";
import { topology } from "topojson-server";
import polygonClipping from "polygon-clipping";

const RAW = new URL("../../data/israel/raw/kart/", import.meta.url);
const SRC = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-10m.json";
mkdirSync(RAW, { recursive: true });
const file = new URL("countries-10m.json", RAW);
if (!existsSync(file)) writeFileSync(file, Buffer.from(await (await fetch(SRC)).arrayBuffer()));
const world = JSON.parse(readFileSync(file));
const BOX = [[33.6, 29.2], [36.6, 33.6]];
const box = [[[BOX[0][0], BOX[0][1]], [BOX[1][0], BOX[0][1]], [BOX[1][0], BOX[1][1]], [BOX[0][0], BOX[1][1]], [BOX[0][0], BOX[0][1]]]];
const NAVN = { 376: "Israel", 275: "Vestbredden og Gaza", 422: "Libanon", 760: "Syria", 400: "Jordan", 818: "Egypt" };
const feats = feature(world, world.objects.countries).features
  .filter((f) => NAVN[+f.id])
  .map((f) => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    // polygon-clipping gir ytre ringer mot klokka; d3-geo vil ha dem med klokka.
    const clipped = polygonClipping.intersection(polys, box).map((poly) => poly.map((ring) => ring.slice().reverse()));
    return { type: "Feature", id: String(+f.id), properties: { navn: NAVN[+f.id] }, geometry: { type: "MultiPolygon", coordinates: clipped } };
  })
  .filter((f) => f.geometry.coordinates.length);
const topo = quantize(topology({ land: { type: "FeatureCollection", features: feats } }), 1e5);
writeFileSync(new URL("../../land/israel/data/kart.json", import.meta.url), JSON.stringify(topo));
console.log("Skrev land/israel/data/kart.json:", feats.map((f) => f.properties.navn).join(", "));
