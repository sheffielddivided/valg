// Lager land/mauritius/data/kart.json: et skjematisk kart med én like stor rute per valgkrets.
// Det finnes ingen fritt tilgjengelig fil med kretsgrensene. Rutene er plassert for hånd omtrent der stedene i kretsnavnet ligger, og viser verken grenser eller areal.
// Kjør: cd scripts/kart && npm run mauritius
import { readFileSync } from "node:fs";
import { multi, skriv } from "./kartfelles.mjs";

const C = JSON.parse(readFileSync(new URL("../../land/mauritius/data/mauritius.json", import.meta.url))).circles["2024"];
// Rad for rad fra nord til sør, vest til øst.
const RUTER = [
  [0, 0, 5, 6],
  [0, 3, 4, 7],
  [1, 2, 8, 9],
  [20, 19, 18, 10],
  [15, 16, 17, 11],
  [14, 13, 12, 0],
];
const RODRIGUES = [4.4, 1]; // ligger langt øst for hovedøya
const SIDE = 0.92;
const rute = (x, y) => [[[x, -y], [x + SIDE, -y], [x + SIDE, -y - SIDE], [x, -y - SIDE], [x, -y]]];
const plass = { 21: RODRIGUES };
RUTER.forEach((rad, y) => rad.forEach((k, x) => { if (k) plass[k] = [x, y]; }));
skriv("mauritius", { k: Object.entries(plass).map(([k, [x, y]]) => multi(k, C[k], [rute(x, y)])) }, { andel: 1, fliser: true, tekster: Object.entries(plass).map(([k, [x, y]]) => [x + SIDE / 2, -y - SIDE / 2 - 0.06, k]) });
