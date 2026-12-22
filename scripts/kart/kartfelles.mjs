// Felles for kartene over Chile, Brasil, Colombia, Botswana og Mauritius: omløpsretning, forenkling og skriving.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { topology } from "topojson-server";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { quantize, feature } from "topojson-client";
import { geoArea, geoCircle } from "d3-geo";

export const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
export const multi = (id, n, coordinates) => ({ type: "Feature", id, properties: { n }, geometry: { type: "MultiPolygon", coordinates } });
export const sirkel = (sentrum, radius) => geoCircle().center(sentrum).radius(radius).precision(8)().coordinates;

/** Ytterringer med klokka og hull mot klokka, slik d3-geo vil ha dem. */
export const rettvei = (rings) => rings.map((r, i) => { const stor = geoArea({ type: "Polygon", coordinates: [r] }) > 2 * Math.PI; return (i === 0) === stor ? r.slice().reverse() : r; });

/** andel er hvor mange av punktene som beholdes. tekster: [lengde, bredde, tekst, bare i dette kartet?]. Forenkler hver samling for seg, legger til figurer som ikke skal forenkles, og skriver TopoJSON. objekter: {navn: [Feature]}. */
export function skriv(land, objekter, { andel = 0.6, ekstra = {}, tekster = [], minAreal = 0, fliser = false } = {}) {
  const fc = (features) => ({ type: "FeatureCollection", features });
  let t = presimplify(topology(Object.fromEntries(Object.entries(objekter).map(([k, f]) => [k, fc(f)]))));
  t = simplify(t, quantile(t, andel));
  const ut = {};
  for (const k of Object.keys(objekter)) {
    ut[k] = feature(t, t.objects[k]).features.map((f) => {
      const ps = polys(f.geometry).map((rings) => rettvei(rings.filter((r) => new Set(r.map(String)).size > 2))).filter((r) => r.length && geoArea({ type: "Polygon", coordinates: r }) > minAreal);
      return multi(f.id, f.properties.n, [...ps, ...(ekstra[f.id] ? [ekstra[f.id]] : [])]);
    });
    for (const f of ut[k]) if (!f.geometry.coordinates.length || geoArea(f) > 1) throw new Error(`${k} ${f.id}: tom eller snudd`);
  }
  t = quantize(topology(Object.fromEntries(Object.entries(ut).map(([k, f]) => [k, fc(f)]))), 2e4);
  if (tekster.length) t.tekster = tekster;
  if (fliser) t.fliser = true; // skjematisk kart, tekstene står oppå flatene
  const fil = new URL(`../../land/${land}/data/kart.json`, import.meta.url);
  mkdirSync(new URL(".", fil), { recursive: true });
  writeFileSync(fil, JSON.stringify(t));
  console.log(`${land}: ${Object.entries(ut).map(([k, f]) => `${k} ${f.length}`).join(", ")} områder, ${Math.round(readFileSync(fil).length / 1024)} KB`);
}
