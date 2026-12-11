// Lager land/australia/data/kart/<år>.json: valgkretsene (Commonwealth Electoral Divisions) ved valgene 2004–2025
// som TopoJSON, én fil per valg (objektet «k»), så siden bare laster kartet som vises.
// Kilde: Australian Bureau of Statistics (CC BY 4.0), CED i ASGC 2004 og 2007 og ASGS 2011, 2016, 2018, 2021 og 2024,
// generalisert og klippet langs kysten. ASGS 2011 har grensene fra valget i 2010; ved valget i 2013 hadde
// Sør-Australia fått nye grenser med de samme navnene, så kartet for 2013 er omtrentlig der.
// Id-en er kretsnavnet slik AEC skriver det i land/australia/data/australia.json.
// Kjør: python3 scripts/australia/hent_data.py kart og bygg_data.py, deretter cd scripts/kart && npm install && node bygg_australia_kart.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea } from "d3-geo";

const D = JSON.parse(readFileSync(new URL("../../land/australia/data/australia.json", import.meta.url)));
const norm = (s) => s.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const KILDE = { 2004: "ASGC2004", 2007: "ASGC2007", 2010: "ASGS2011", 2013: "ASGS2011", 2016: "ASGS2016", 2019: "ASGS2018", 2022: "ASGS2021", 2025: "ASGS2024" };
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
// Bare fastlandet, Tasmania og øyene like ved: ikke Lord Howe, Norfolk, Christmas Island eller Kokosøyene.
const nær = (rings) => rings[0].every(([x, y]) => x > 112 && x < 154.5 && y < -9 && y > -44.5);

mkdirSync(new URL("../../land/australia/data/kart/", import.meta.url), { recursive: true });
for (const [år, kilde] of Object.entries(KILDE)) {
  const gj = JSON.parse(readFileSync(new URL(`../../data/australia/raw/kart/${kilde}.geojson`, import.meta.url)));
  const felt = Object.keys(gj.features[0].properties).find((k) => /ced.*name/i.test(k));
  const navn = Object.fromEntries(D.divisions[år].map((k) => [norm(k.n), k.n]));
  const features = gj.features.filter((f) => f.geometry).map((f) => {
    const n = f.properties[felt];
    const id = navn[norm(n)];
    if (!id) throw new Error(`${år}: fant ikke ${n} i resultatene`);
    const ps = polys(f.geometry).filter(nær)
      .map((rings) => (geoArea({ type: "Polygon", coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings))
      .filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) > 1e-7);
    return { type: "Feature", id, properties: {}, geometry: { type: "MultiPolygon", coordinates: ps } };
  });
  if (features.length !== D.divisions[år].length) throw new Error(`${år}: ${features.length} kretser i kartet, ${D.divisions[år].length} i resultatene`);
  let t = presimplify(topology({ k: { type: "FeatureCollection", features } }));
  t = simplify(t, quantile(t, 0.12));
  // Forenklingen kan snu små polygoner (de dekker da hele kloden); de fjernes.
  const forenklet = feature(t, t.objects.k).features.map((f) => ({ ...f, geometry: { type: "MultiPolygon", coordinates: polys(f.geometry).filter((rings) => geoArea({ type: "Polygon", coordinates: rings }) < 2 * Math.PI) } }));
  t = quantize(topology({ k: { type: "FeatureCollection", features: forenklet } }), 5e4);
  const bad = feature(t, t.objects.k).features.filter((f) => geoArea(f) > 1).map((f) => f.id);
  if (bad.length) throw new Error(`${år}: feil omløpsretning: ${bad.join(", ")}`);
  const out = new URL(`../../land/australia/data/kart/${år}.json`, import.meta.url);
  writeFileSync(out, JSON.stringify(t));
  console.log(`${år}: ${features.length} kretser, ${Math.round(readFileSync(out).length / 1024)} KB`);
}
