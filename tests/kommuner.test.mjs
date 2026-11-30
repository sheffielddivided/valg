// Kontrollerer at kommunetallene (omregnet til 2024-kommuner) summerer seg til landstallene,
// og at 2025-tallene summerer seg til hvert valgdistrikt.
// Kjør: node tests/kommuner.test.mjs
import { readFileSync } from "node:fs";

const N = JSON.parse(readFileSync(new URL("../land/norge/data/norge.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/norge/data/kommuner.json", import.meta.url)));
let fail = 0;
for (const e of N.elections) {
  const nat = e.districts.reduce((s, d) => s + Object.values(e.votes[d]).reduce((a, b) => a + b, 0), 0);
  const rows = Object.values(K.valg[e.year]);
  const sum = rows.reduce((s, r) => s + r[1], 0);
  const famSum = rows.reduce((s, r) => s + r.slice(2).reduce((a, b) => a + b, 0), 0);
  // Avrunding ved delinger kan gi noen få stemmer i avvik.
  const ok = Math.abs(sum - nat) <= 20 && Math.abs(famSum - sum) <= 400;
  if (!ok) fail++;
  console.log(`${e.year}: kommuner ${sum}, landet ${nat}${ok ? "" : "  FEIL"}`);
}
const e25 = N.elections.find((e) => e.year === 2025);
for (const d of e25.districts) {
  const dist = Object.values(e25.votes[d]).reduce((a, b) => a + b, 0);
  const kom = Object.entries(K.kommuner).filter(([, k]) => k.distrikt === d).reduce((s, [c]) => s + K.valg["2025"][c][1], 0);
  if (dist !== kom) { fail++; console.log(`2025 ${N.districts[d]}: distrikt ${dist}, kommuner ${kom}  FEIL`); }
}
console.log(fail ? `\n${fail} feil` : "\nOK: kommunetallene stemmer med lands- og distriktstallene");
process.exit(fail ? 1 : 0);
