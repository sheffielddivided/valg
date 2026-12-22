// Lager land/{brasil,colombia}/data/kart.json: delstatene og departementene som TopoJSON med objektet «k».
// Brasília, Bogotá og San Andrés er for små til å synes, så de har også en sirkel i havet utenfor (San Andrés bare sirkelen).
// Kilde: Natural Earth 10m admin-1 (fritt i offentlig eie), lastet ned med scripts/kart/hent_naturalearth.py.
// Kjør: cd scripts/kart && npm run brasil-colombia
import { readFileSync } from "node:fs";
import * as shapefile from "shapefile";
import { multi, polys, sirkel, skriv } from "./kartfelles.mjs";

const DEP = { ANT: 1, ATL: 3, BOL: 5, BOY: 7, CAL: 9, CAU: 11, CES: 12, COR: 13, CUN: 15, CHO: 17, HUI: 19, MAG: 21, NAR: 23, RIS: 24, NSA: 25, QUI: 26, SAN: 27, SUC: 28, TOL: 29, VAC: 31, ARA: 40, CAQ: 44, CAS: 46, LAG: 48, GUA: 50, MET: 52, GUV: 54, SAP: 56, AMA: 60, PUT: 64, VAU: 68, VID: 72 };
const navn = (l) => JSON.parse(readFileSync(new URL(`../../land/${l}/data/president.json`, import.meta.url))).prov;
const N = { BRA: navn("brasil"), COL: navn("colombia") };
const ut = { BRA: [], COL: [] };
const base = new URL("../../data/ne/raw/ne_10m_admin_1_states_provinces", import.meta.url).pathname;
const src = await shapefile.open(`${base}.shp`, `${base}.dbf`, { encoding: "utf-8" });
for (let r = await src.read(); !r.done; r = await src.read()) {
  const p = r.value.properties;
  const l = p.adm0_a3;
  if (!ut[l]) continue;
  const kode = p.iso_3166_2.replace(/[\0\s]+/g, "").split("-")[1];
  const id = l === "BRA" ? kode : /^Bogot/.test(p.name) ? "16" : DEP[kode] && String(DEP[kode]);
  if (!id) continue; // en ubebodd øy uten departement
  // Øyer langt til havs (Trindade, Fernando de Noronha, Malpelo) er utelatt.
  const ps = polys(r.value.geometry).filter(([[a]]) => (l === "BRA" ? a[0] < -34 : a[0] > -79.5));
  ut[l].push(multi(id, N[l][id], id === "56" ? [sirkel([-78.6, 11.4], 0.35)] : ps));
}
for (const [l, n] of [["BRA", 27], ["COL", 33]]) if (ut[l].length !== n || ut[l].some((f) => !f.properties.n)) throw new Error(`${l}: ${ut[l].length}`);
skriv("brasil", { k: ut.BRA }, { andel: 0.4, minAreal: 2e-7, ekstra: { DF: sirkel([-35.5, -19], 1.3) }, tekster: [[-35.5, -22, "Brasília"]] });
skriv("colombia", { k: ut.COL }, { andel: 0.5, minAreal: 2e-8, ekstra: { 16: sirkel([-78.9, 5], 0.55) }, tekster: [[-78.9, 3.9, "Bogotá"], [-78.6, 10.6, "San Andrés"]] });
