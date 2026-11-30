// Kontrollerer at fordelingen etter valgloven gjenskaper de faktiske mandatene.
// Fasit: ParlGov (1989–2019) og offisielt resultat for 2023. 2026 er foreløpig og uten fasit.
// Kjør: node tests/spania.test.mjs
import { readFileSync } from "node:fs";
import { simulate, historicRules } from "../land/spania/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/spania/data/spania.json", import.meta.url)));
const FACIT_2023 = { PP: 137, PSOE: 121, VOX: 33, SUMAR: 31, ERC: 7, JUNTS: 7, BILDU: 6, PNV: 5, BNG: 1, CC: 1, UPN: 1 };
// ParlGov og Infoelectoral grupperer noen små lister ulikt (f.eks. Amaiur 2011 som «EA»,
// Equo 2019 separat, «one-seat»). Vi sammenligner derfor på et nivå der kildene er enige.
const GROUP = { POD: "VENSTRE", IU: "VENSTRE", SUMAR: "VENSTRE", MASPAIS: "VENSTRE", BILDU: "ABERTZALE", EA: "ABERTZALE",
  REG: "SMÅ", andre: "SMÅ", PA: "SMÅ", UPN: "SMÅ", CUP: "SMÅ", PSP: "SMÅ" };
const grp = (o) => { const t = {}; for (const [k, n] of Object.entries(o)) { const g = GROUP[k] ?? k; t[g] = (t[g] || 0) + n; } return t; };
let fail = 0;
const fam = (id) => (l) => D.listFamily[`${id}|${l}`] ?? "andre";
for (const e of D.elections.filter((x) => x.detailed)) {
  const sim = simulate(e, historicRules(), fam(e.id));
  const total = Object.values(sim.byFamily).reduce((a, b) => a + b, 0);
  const facit = e.id === "2023" ? grp(FACIT_2023) : e.factSeats && grp(e.factSeats);
  sim.byFamily = grp(sim.byFamily);
  let msg = `${e.label}: ${total} mandater`;
  if (facit) {
    const keys = new Set([...Object.keys(facit), ...Object.keys(sim.byFamily)]);
    const diff = [...keys].filter((k) => (facit[k] || 0) !== (sim.byFamily[k] || 0)).map((k) => `${k} ${facit[k] || 0}/${sim.byFamily[k] || 0}`);
    if (diff.length) { fail++; msg += ` AVVIK faktisk/simulert: ${diff.join(", ")}`; } else msg += " OK";
  } else msg += " (ingen fasit: foreløpig)";
  if (total !== 350) fail++;
  console.log(msg);
}
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle valg med fasit stemmer eksakt");
process.exit(fail ? 1 : 0);
