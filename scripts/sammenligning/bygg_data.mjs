#!/usr/bin/env node
// Bygger sammenligning/data/sammenligning.json fra alle landstudiene (via adaptere.mjs).
// Kjør etter at et lands data er bygd på nytt, og når et nytt land legges til:  node scripts/sammenligning/bygg_data.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { ADAPTERE, periode } from "./adaptere.mjs";

const ROOT = new URL("../../", import.meta.url);
const OUT = new URL("sammenligning/data/sammenligning.json", ROOT);
const r2 = (x) => Math.round(x * 100) / 100;

export function bygg() {
  const studier = JSON.parse(readFileSync(new URL("assets/data/studier.json", ROOT))).studier;
  const land = studier.map((st) => {
    const adapter = ADAPTERE[st.id];
    if (!adapter) throw new Error(`Mangler adapter for ${st.navn} (${st.id}) i scripts/sammenligning/adaptere.mjs`);
    const a = adapter();
    const valg = a.valg.map((e) => {
      const tot = Object.values(e.stemmer).reduce((x, y) => x + y, 0);
      const stemmer = Object.fromEntries(Object.entries(e.stemmer).filter(([k, n]) => n > 0 || e.mandater[k] > 0).map(([k, n]) => [k, r2((n / tot) * 100)]));
      const mandater = Object.fromEntries(Object.entries(e.mandater).filter(([, n]) => n > 0));
      const p = periode(a.perioder, e.år);
      if (!p) throw new Error(`${st.navn} ${e.id}: ingen periode for ${e.år}`);
      return { id: e.id, år: e.år, ...(e.dato ? { dato: e.dato } : {}), seter: e.seter, type: p.type, stemmer, mandater, deltakelse: e.deltakelse == null ? null : r2(e.deltakelse) };
    }).sort((x, y) => x.år - y.år || (x.dato ?? x.id).localeCompare(y.dato ?? y.id));
    const brukt = new Set(valg.flatMap((e) => [...Object.keys(e.stemmer), ...Object.keys(e.mandater)]));
    const partier = Object.fromEntries([...brukt].sort().map((k) => [k, a.partier[k] ?? { kort: a.andre.includes(k) ? "Andre" : k, farge: "#9a9a9a" }]));
    return { id: st.id, navn: st.navn, url: st.url, periode: st.periode, system: { ...a.system, effektivTerskel: r2(a.system.effektivTerskel) }, perioder: a.perioder, andre: a.andre, partier, valg };
  });
  return { land };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = bygg();
  writeFileSync(OUT, JSON.stringify(data));
  const n = data.land.reduce((a, l) => a + l.valg.length, 0);
  console.log(`${data.land.length} land, ${n} valg, ${Math.round(readFileSync(OUT).length / 1024)} KB`);
}
