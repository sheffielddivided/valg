// Lager land/india/data/kart.json med de 543 kretsene. k2009 gjelder 2009–2019 og k2024 har navnene fra 2024. Grensene er de samme i begge.
// De største byene har små kretser og er også tegnet forstørret i havet ved siden av landet.
// Atollene i Lakshadweep er for små til å synes og er merket med en sirkel ved Kavaratti.
// Kjør: python3 scripts/india/bygg_data.py && cd scripts/kart && npm run india
import { readFileSync } from "node:fs";
import clip from "polygon-clipping";
import { multi, sirkel, skriv } from "./kartfelles.mjs";

const C = JSON.parse(readFileSync(new URL("../../land/india/data/india.json", import.meta.url))).circles;
const K = JSON.parse(readFileSync(new URL("../../data/india/raw/kretser.json", import.meta.url)));
// ramme: [vest, sør, øst, nord], til: øvre venstre hjørne i kartet
const BYER = [
  { navn: "Mumbai", ramme: [72.75, 18.87, 73.05, 19.32], til: [66.4, 17.6], skala: 9 },
  { navn: "Delhi", ramme: [76.83, 28.40, 77.35, 28.89], til: [66.0, 12.6], skala: 7 },
  { navn: "Kolkata", ramme: [88.20, 22.40, 88.50, 22.72], til: [84.6, 16.8], skala: 10 },
  { navn: "Chennai", ramme: [80.14, 12.94, 80.34, 13.17], til: [84.9, 12.2], skala: 12 },
];
const tekster = BYER.map(({ navn, ramme: [v, s, o, n], til, skala }) => [til[0] + ((o - v) * skala) / 2, til[1] + 0.25, `${navn} forstørret`]);
const former = Object.fromEntries(Object.entries(K).map(([id, polygoner]) => {
  const ekstra = BYER.flatMap(({ ramme: [v, s, o, n], til, skala }) => {
    const inne = polygoner.some((p) => p[0].some(([x, y]) => x >= v && x <= o && y >= s && y <= n));
    return inne ? clip.intersection(polygoner, [[[v, s], [o, s], [o, n], [v, n], [v, s]]]).map((p) => p.map((r) => r.map(([x, y]) => [til[0] + (x - v) * skala, til[1] + (y - n) * skala]))) : [];
  });
  return [id, [...polygoner, ...ekstra]];
}));
const lag = (y) => Object.entries(former).map(([id, p]) => multi(id, C[y][id], p));
skriv("india", { k2009: lag(2014), k2024: lag(2024) }, { andel: 0.5, minAreal: 1e-9, tekster, ekstra: { "ld-lakshadweep": sirkel([72.64, 10.56], 0.22) } });
