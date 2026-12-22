// Lager assets/geo/verden.json til verdenskartet på forsiden: alle land fra world-atlas 50m (Natural Earth),
// forenklet og med norske navn.
// Kjør: cd scripts/kart && npm install && npm run bygg
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { feature, quantize } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";

const require = createRequire(import.meta.url);
const iso = require("i18n-iso-countries");
iso.registerLocale(require("i18n-iso-countries/langs/no.json"));

const SRC = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json";
const world = await (await fetch(SRC)).json();

// Navn der ISO-listen mangler, er lange eller avviker fra vanlig norsk bruk. Områder uten ISO-kode har navnet som id.
const NAVN = {
  "840": "USA", "826": "Storbritannia", "410": "Sør-Korea", "408": "Nord-Korea", "158": "Taiwan", "643": "Russland",
  "498": "Moldova", "807": "Nord-Makedonia", "336": "Vatikanstaten", "833": "Man", "275": "Palestina", "364": "Iran",
  "760": "Syria", "834": "Tanzania", "862": "Venezuela", "068": "Bolivia", "704": "Vietnam", "418": "Laos", "096": "Brunei",
  "180": "Den demokratiske republikken Kongo", "178": "Republikken Kongo", "583": "Mikronesiaføderasjonen", "010": "Antarktis",
  "112": "Belarus", "748": "Eswatini", "384": "Elfenbenskysten", "156": "Kina", "344": "Hongkong", "446": "Macao",
  "534": "Sint Maarten", "663": "Saint-Martin", "238": "Falklandsøyene", "654": "St. Helena", "732": "Vest-Sahara",
  "442": "Luxembourg", "104": "Myanmar", "666": "Saint-Pierre og Miquelon",
  Kosovo: "Kosovo", Somaliland: "Somaliland", "N. Cyprus": "Nord-Kypros", "Siachen Glacier": "Siachenbreen",
  "Indian Ocean Ter.": "Australske øyer i Indiahavet",
};
const deler = feature(world, world.objects.countries).features.filter((f) => f.geometry).map((f) => {
  const id = String(f.id ?? f.properties.name);
  const navn = NAVN[id] ?? iso.getName(id, "no");
  if (!navn) console.warn(`Mangler norsk navn: ${id} ${f.properties.name}`);
  return { type: "Feature", id, properties: { navn: navn ?? f.properties.name }, geometry: f.geometry };
});

// Noen land ligger som flere objekter med samme id (Australia). De slås sammen, så hvert land er ett objekt.
const poly = (f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates);
const land = [...new Set(deler.map((f) => f.id))].map((id) => {
  const like = deler.filter((f) => f.id === id);
  return like.length === 1 ? like[0] : { ...like[0], geometry: { type: "MultiPolygon", coordinates: like.flatMap(poly) } };
});

let topo = presimplify(topology({ land: { type: "FeatureCollection", features: land } }));
topo = simplify(topo, quantile(topo, 0.55));
topo.arcs = topo.arcs.map((arc) => arc.map(([x, y]) => [x, y])); // fjern vektene fra presimplify
topo = quantize(topo, 2e4);
writeFileSync(new URL("../../assets/geo/verden.json", import.meta.url), JSON.stringify(topo));
console.log(`Skrev assets/geo/verden.json med ${land.length} land og områder`);
