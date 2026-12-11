// Lager land/new-zealand/data/kart.json: valgkretsene ved valgene 2008–2023 som TopoJSON.
// Objektene g2007, g2014, g2020 er de allmenne kretsene, m2007, m2014, m2020 Māori-kretsene
// (de dekker hele landet en gang til). 2007-grensene gjelder valgene 2008 og 2011, 2014-grensene 2014 og 2017,
// 2020-grensene 2020 og 2023.
// Kilde: Stats NZ (CC BY 4.0), «General Electorates» og «Māori Electorates» 2007, 2014 og 2020 (ArcGIS-tjenestene).
// Id-en er kretsnavnet slik det står i land/new-zealand/data/new-zealand.json.
// Chathamøyene og de subantarktiske øyene er utelatt (lengdegrad over 180° / sør for 48° S).
// Kretsgrensene omfatter sjøterritoriet, så de klippes mot land: kommunene og lokalstyreområdene (TALB 2023),
// som Stats NZ har klippet langs kysten.
// Kjør: python3 scripts/new-zealand/hent_data.py kart og bygg_data.py, deretter cd scripts/kart && npm install && node bygg_new-zealand_kart.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";
import pc from "polygon-clipping";

const D = JSON.parse(readFileSync(new URL("../../land/new-zealand/data/new-zealand.json", import.meta.url)));
const norm = (s) => s.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/^mt /, "mount ").replace(/[^a-z]/g, "");
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const fastland = (rings) => rings[0].every(([x, y]) => x > 160 && y > -48);
const landGj = JSON.parse(readFileSync(new URL("../../data/new-zealand/raw/kart/land.geojson", import.meta.url)));
const LAND = pc.union(...landGj.features.flatMap((f) => polys(f.geometry).filter(fastland).map((p) => [p])));
console.log(`land: ${LAND.length} polygoner`);
const SETT = { 2007: ["2008", "2011"], 2014: ["2014", "2017"], 2020: ["2020", "2023"] };

const objects = {};
for (const [aar, valg] of Object.entries(SETT)) {
  // Navnene i resultatene for valgene som brukte disse grensene.
  const navn = {};
  for (const v of valg) for (const k of D.electorates[v]) navn[norm(k.n)] = k.n;
  for (const [type, pre] of [["general", "g"], ["maori", "m"]]) {
    const gj = JSON.parse(readFileSync(new URL(`../../data/new-zealand/raw/kart/${type}_${aar}.geojson`, import.meta.url)));
    const felt = Object.keys(gj.features[0].properties).find((k) => k.endsWith("_NAME"));
    const features = gj.features.map((f) => {
      const n = f.properties[felt];
      const id = navn[norm(n)] ?? (n === "Port Waikato" ? "Port Waikato" : null);
      if (!id) throw new Error(`${type} ${aar}: fant ikke ${n} i resultatene`);
      // Bare fastlandet og øyene rundt: ikke Chathamøyene (vest for −170°) eller de subantarktiske øyene.
      const klipt = pc.intersection(polys(f.geometry).filter(fastland), LAND);
      const ps = klipt
        .map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings))
        .filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 1.5e-7);
      return { type: "Feature", id, properties: {}, geometry: { type: "MultiPolygon", coordinates: ps } };
    });
    let t = presimplify(topology({ k: { type: "FeatureCollection", features } }));
    t = simplify(t, quantile(t, pre === "g" ? 0.05 : 0.06));
    objects[pre + aar] = feature(t, t.objects.k);
    console.log(`${pre}${aar}: ${features.length} kretser`);
  }
}
let topo = topology(objects);
topo = quantize(topo, 1e4);
for (const k of Object.keys(objects)) {
  const bad = feature(topo, topo.objects[k]).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`${k}: feil omløpsretning: ${bad.join(", ")}`);
}
const out = new URL("../../land/new-zealand/data/kart.json", import.meta.url);
writeFileSync(out, JSON.stringify(topo));
console.log(`Skrev land/new-zealand/data/kart.json (${Math.round(readFileSync(out).length / 1024)} KB)`);
