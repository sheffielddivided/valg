// Lager land/botswana/data/kart.json med ett objekt per kretsinndeling: k1965, k1974, k1984, k1994, k2004, k2014 og k2024.
// Kretsene i og rundt Gaborone er små, så området er også tegnet forstørret nede til høyre, der kartet ellers er tomt.
// Kjør: python3 scripts/botswana/kretskart.py && cd scripts/kart && npm run botswana
import { readFileSync, existsSync } from "node:fs";
import clip from "polygon-clipping";
import { multi, skriv } from "./kartfelles.mjs";

const C = JSON.parse(readFileSync(new URL("../../land/botswana/data/botswana.json", import.meta.url))).circles;
const RUTE = [25.72, -24.80, 26.12, -24.46]; // vest, sør, øst, nord
const SKALA = 6.5;
const TIL = [26.75, -24.55]; // øvre venstre hjørne av utsnittet
const firkant = ([v, s, o, n]) => [[[v, s], [o, s], [o, n], [v, n], [v, s]]];
const flytt = ([x, y]) => [TIL[0] + (x - RUTE[0]) * SKALA, TIL[1] + (y - RUTE[3]) * SKALA];

const objekter = {};
for (const y of [1965, 1974, 1984, 1994, 2004, 2014, 2024]) {
  const fil = new URL(`../../data/botswana/raw/kart/k${y}.json`, import.meta.url);
  if (!existsSync(fil)) { console.log("mangler", y); continue; }
  const K = JSON.parse(readFileSync(fil));
  objekter[`k${y}`] = Object.entries(K).map(([id, ringer]) => {
    // xor gir hull der en ring ligger inne i en annen, slik svg tegner dem.
    const hel = clip.xor(...ringer.map((r) => [r]));
    const del = clip.intersection(hel, firkant(RUTE)).map((p) => p.map((r) => r.map(flytt)));
    return multi(id, C[y][id], [...hel, ...del]);
  });
}
skriv("botswana", objekter, { andel: 0.35, minAreal: 1e-9, tekster: [[TIL[0] + ((RUTE[2] - RUTE[0]) * SKALA) / 2, TIL[1] + 0.13, "Gaborone og omegn, forstørret"]] });
