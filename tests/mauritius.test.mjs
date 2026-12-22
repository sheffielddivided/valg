// Kontrollerer dataene for Mauritius mot kjente tall, valgreglene, periodene og kartet.
// Kjør: node tests/mauritius.test.mjs
import { readFileSync } from "node:fs";
import { simulate } from "../land/mauritius/valgsystem.js";
import { TYPER } from "../assets/js/regimehistorie.js";
import { PERIODER, VENDEPUNKT } from "../land/mauritius/perioder.js";

// Seter med beste tapere, og hvor mange beste tapere det var.
const KJENT = {
  1967: [{ PTR: 43, PMSD: 27 }, 8], 1976: [{ MMM: 34, PTR: 28, PMSD: 8 }, 8], 1982: [{ MMM: 60, PTR: 2, PMSD: 2, OPR: 2 }, 4], 1983: [{ MSM: 46, MMM: 22, OPR: 2 }, 8], 1987: [{ MSM: 44, MMM: 24, OPR: 2 }, 8],
  1991: [{ MSM: 57, PTR: 7, OPR: 2 }, 4], 1995: [{ PTR: 60, PMSD: 1, FSM: 1, OPR: 2, MR: 2 }, 4], 2000: [{ MSM: 58, PTR: 8, OPR: 2, MR: 2 }, 8], 2005: [{ PTR: 42, MMM: 24, OPR: 2, MR: 2 }, 8],
  2010: [{ PTR: 45, MMM: 20, FSM: 1, OPR: 1, MR: 2 }, 7], 2014: [{ MSM: 51, PTR: 16, OPR: 2 }, 7], 2019: [{ MSM: 42, PTR: 17, MMM: 9, OPR: 2 }, 8], 2024: [{ PTR: 60, MSM: 2, OPR: 2, MR: 2 }, 4],
};
// Landstall fra Wikipedia, som er hentet uavhengig av protokollene.
const OFF = { 1967: ["PTR", 444737], 1976: ["MMM", 469420], 1991: ["MSM", 944521], 1995: ["PTR", 1084236], 2024: ["PTR", 1438333] };
const UTEN_PROTOKOLL = { 2000: "16", 2010: "5" };

const les = (f) => JSON.parse(readFileSync(new URL(`../land/mauritius/data/${f}`, import.meta.url)));
const [D, O, C, H, K] = ["mauritius.json", "omrader.json", "kandidater.json", "historie.json", "kart.json"].map(les);
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const likt = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] || 0) === (b[k] || 0));

check(D.elections.map((e) => e.id).join() === Object.keys(KJENT).join(), "13 valg 1967–2024");
for (const e of D.elections) {
  const bd = D.byDistrict[e.id];
  const [seter, beste] = KJENT[e.id];
  check(likt(e.seats, seter) && sum(e.nat) === beste && e.seatsTotal === 62 + beste, `${e.id}: 62 valgte og ${beste} beste tapere, fordelt som i de offisielle resultatene`);
  check(Object.keys(bd).length === 21 && Object.entries(bd).every(([k, d]) => sum(d.s) === (k === "21" ? 2 : 3)), `${e.id}: 20 kretser med tre seter og Rodrigues med to`);
  check(OFF[e.id] === undefined || Math.abs(e.votes[OFF[e.id][0]] - OFF[e.id][1]) < 1, `${e.id}: stemmene til den største alliansen er som i Wikipedia`);
  check(sum(e.votes) === Object.values(bd).reduce((a, d) => a + sum(d.v), 0) && sum(e.votes) === e.lists.reduce((a, l) => a + l[3], 0), `${e.id}: kretsene, listene og gruppene summerer likt`);
  check(Object.entries(bd).every(([k, d]) => sum(d.v) <= d.b * (k === "21" ? 2 : 3) * 1.001) && sum(e.votes) > 2.5 * Object.values(bd).reduce((a, d) => a + d.b, 0), `${e.id}: ingen krets har flere stemmer enn sedlene gir rom for`);
  const feil = Object.entries(C.kandidater[e.id]).filter(([k, l]) => {
    if (k === UTEN_PROTOKOLL[e.id]) return l.length !== 3 || l.some((c) => c[3] !== null || c[4] !== 1);
    const v = {};
    for (const c of l) v[c[1]] = (v[c[1]] || 0) + c[3];
    const s = {};
    for (const c of l) if (c[4] === 1) s[c[1]] = (s[c[1]] || 0) + 1;
    const n = k === "21" ? 2 : 3;
    return Object.entries(v).some(([p, n]) => n > (bd[k].v[p] || 0)) || Object.keys(bd[k].s).some((p) => v[p] < bd[k].v[p] * 0.9) || !likt(s, bd[k].s) || l.some((c, i) => (c[4] === 1) !== (i < n) || (i && c[3] > l[i - 1][3]) || c[3] > bd[k].b);
  });
  check(!feil.length, `${e.id}: kandidatene med flest stemmer er valgt i alle kretser, og stemmene går opp med listenes${feil.length ? ` (feil: ${feil.map((f) => f[0])})` : ""}`);
  const S = C.samfunn[e.id];
  const bt = Object.values(C.kandidater[e.id]).flat().filter((c) => c[4] === 2);
  check(sum(S.v) === 62 && sum(S.b) === beste && bt.length === beste && likt(Object.fromEntries(["H", "G", "M", "S"].map((g) => [g, bt.filter((c) => c[2] === g).length])), S.b), `${e.id}: gruppene summerer til 62 og ${beste}`);
  check(likt(simulate(e, bd, { system: "actual" }), Object.fromEntries(e.lists.map((l) => [l[0], l[4]]))), `${e.id}: «reglene i valget» gir de faktiske setene`);
  check(sum(simulate(e, bd, { system: "uten" })) === 62 && sum(simulate(e, bd, { system: "district", method: "dhondt" })) === 62 && sum(simulate(e, bd, { system: "national", method: "sainte-lague", threshold: 0.03 })) === e.seatsTotal, `${e.id}: de tenkte ordningene fordeler alle setene`);
}
check(["1982", "1995", "2024"].every((y) => Object.entries(D.byDistrict[y]).filter(([k]) => k !== "21").every(([, d]) => Object.keys(d.s).length === 1)), "60 av 60 på hovedøya i 1982, 1995 og 2024");

check(PERIODER.every((p, i) => TYPER[p.type] && p.fra < p.til && (i === 0 || p.fra === PERIODER[i - 1].til)) && PERIODER.at(-1).til === "2026-01-01", "Periodene henger sammen uten hull eller overlapp");
check(VENDEPUNKT.every((v, i) => /^\d{4}-\d\d-\d\d$/.test(v.dato) && (!i || v.dato > VENDEPUNKT[i - 1].dato)), "Vendepunktene er i rekkefølge");
check(H.vdem.at(-1)[0] === 2025 && H.vdem.every((d, i) => !i || d[0] === H.vdem[i - 1][0] + 1), "V-Dem uten hull til 2025");
const ids = K.objects.k.geometries.map((g) => g.id).sort().join();
check(D.elections.every((e) => Object.keys(D.byDistrict[e.id]).sort().join() === ids && Object.keys(O[e.id]).sort().join() === ids), "Kartet dekker alle de 21 kretsene");
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
