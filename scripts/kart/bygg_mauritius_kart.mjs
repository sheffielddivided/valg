// Lager land/mauritius/data/kart.json med de 21 valgkretsene. Rodrigues er flyttet 560 kilometer vestover, til havet nordøst for hovedøya.
// Kjør: python3 scripts/mauritius/kretskart.py && cd scripts/kart && npm run mauritius
import { readFileSync } from "node:fs";
import clip from "polygon-clipping";
import { multi, skriv } from "./kartfelles.mjs";

const les = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url)));
const C = les("land/mauritius/data/mauritius.json").circles["2024"];
const K = les("data/mauritius/raw/kart/k.json");
const TIL = [57.74, -19.985]; // øvre venstre hjørne for Rodrigues
const alle = K["21"].flat();
const fra = [Math.min(...alle.map((p) => p[0])), Math.max(...alle.map((p) => p[1]))];
const bredde = Math.max(...alle.map((p) => p[0])) - fra[0];
K["21"] = K["21"].map((r) => r.map(([x, y]) => [x - fra[0] + TIL[0], y - fra[1] + TIL[1]]));
skriv("mauritius", { k: Object.entries(K).map(([id, ringer]) => multi(id, C[id], clip.xor(...ringer.map((r) => [r])))) }, { andel: 0.5, minAreal: 1e-11, tekster: [[TIL[0] + bredde / 2, TIL[1] - 0.128, "Rodrigues, flyttet"]] });
