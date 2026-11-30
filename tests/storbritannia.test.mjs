// Kontrollerer de britiske dataene mot offisielle landstall (mandater og stemmer).
// Kjør: node tests/storbritannia.test.mjs
import { readFileSync } from "node:fs";

const D = JSON.parse(readFileSync(new URL("../land/storbritannia/data/uk.json", import.meta.url)));

// Offisielle mandater (Con inkl. allierte 1950–51). Talkens mandat (Speaker) gjør at
// enkelte år kan avvike med ett mandat, så vi tillater ±2.
const SEATS = {
  1950: { CON: 298, LAB: 315, LIB: 9 }, 1951: { CON: 321, LAB: 295, LIB: 6 },
  1955: { CON: 345, LAB: 277, LIB: 6 }, 1959: { CON: 365, LAB: 258, LIB: 6 },
  1964: { CON: 304, LAB: 317, LIB: 9 }, 1966: { CON: 253, LAB: 364, LIB: 12 },
  1970: { CON: 330, LAB: 288, LIB: 6 }, "1974F": { CON: 297, LAB: 301, LIB: 14 },
  "1974O": { CON: 277, LAB: 319, LIB: 13 }, 1979: { CON: 339, LAB: 269, LIB: 11 },
  1983: { CON: 397, LAB: 209, LIB: 23 }, 1987: { CON: 376, LAB: 229, LIB: 22 },
  1992: { CON: 336, LAB: 271, LIB: 20 }, 1997: { CON: 165, LAB: 418, LIB: 46 },
  2001: { CON: 166, LAB: 413, LIB: 52 }, 2005: { CON: 198, LAB: 355, LIB: 62 },
  2010: { CON: 306, LAB: 258, LIB: 57 }, 2015: { CON: 330, LAB: 232, LIB: 8, SNP: 56, REF: 1 },
  2017: { CON: 317, LAB: 262, LIB: 12, SNP: 35, DUP: 10 }, 2019: { CON: 365, LAB: 202, LIB: 11, SNP: 48 },
  2024: { CON: 121, LAB: 411, LIB: 72, SNP: 9, REF: 5, GRN: 4 },
};
// Offisielle stemmetall (Storbritannia og Nord-Irland).
const VOTES = {
  2019: { CON: 13966454, LAB: 10269051 },
  2024: { LAB: 9708716, CON: 6828925, LIB: 3519143, REF: 4117610 },
};

let fail = 0;
for (const e of D.elections) {
  const seats = {};
  const votes = {};
  for (const r of e.rows) {
    const w = e.parties[r[4]];
    seats[w] = (seats[w] || 0) + 1;
    e.parties.forEach((p, i) => { votes[p] = (votes[p] || 0) + r[6 + i]; });
  }
  const errs = [];
  for (const [p, n] of Object.entries(SEATS[e.id] || {})) {
    if (Math.abs((seats[p] || 0) - n) > 2) errs.push(`${p} mandater ${seats[p] || 0} ≠ ${n}`);
  }
  for (const [p, n] of Object.entries(VOTES[e.id] || {})) {
    if (Math.abs((votes[p] || 0) - n) > n * 0.002) errs.push(`${p} stemmer ${votes[p]} ≠ ${n}`);
  }
  if (errs.length) fail++;
  console.log(`${e.label}: ${errs.length ? "FEIL " + errs.join("; ") : "OK"} (${e.rows.length} valgkretser)`);
}
console.log(fail ? `\n${fail} valg avviker` : "\nOK: alle valg stemmer med offisielle tall (±2 mandater)");
process.exit(fail ? 1 : 0);
