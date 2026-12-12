// Kontrollerer dataene for Sør-Korea mot de offisielle setetallene (NEC), formelen fra 2019 og simulatoren.
// Kjør: node tests/sor-korea.test.mjs
import { readFileSync } from "node:fs";
import { simulate, semiCompensatory } from "../assets/js/blandetsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/sor-korea/data/sor-korea.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/sor-korea/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] || 0) === (b[k] || 0));
const show = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");

// Offisielle seter (satellittpartiene i 2020 og 2024 regnet til morpartiene).
const OFF = {
  1988: { PPP: 125, DP: 70, RDP: 59, ULD: 35, IND: 9, OTH: 1 },
  1992: { PPP: 149, DP: 97, UPP: 31, IND: 21, OTH: 1 },
  1996: { PPP: 139, DP: 79, ULD: 50, MDP: 15, IND: 16 },
  2000: { PPP: 133, DP: 115, ULD: 17, MDP: 2, OTH: 1, IND: 5 },
  2004: { DP: 152, PPP: 121, JUS: 10, MDP: 9, ULD: 4, OTH: 1, IND: 2 },
  2008: { PPP: 153, DP: 81, LFP: 18, PPC: 14, JUS: 5, OTH: 3, IND: 25 },
  2012: { PPP: 152, DP: 127, JUS: 13, LFP: 5, IND: 3 },
  2016: { DP: 123, PPP: 122, PP: 38, JUS: 6, IND: 11 },
  2020: { DP: 180, PPP: 103, JUS: 6, PP: 3, ODP: 3, IND: 5 },
  2024: { DP: 175, PPP: 108, RKP: 12, REF: 3, JUS: 1, OTH: 1 },
};
const KRETSER = { 1988: 224, 1992: 237, 1996: 253, 2000: 227, 2004: 243, 2008: 245, 2012: 246, 2016: 253, 2020: 253, 2024: 254 };
for (const [y, off] of Object.entries(OFF)) {
  const e = E[y];
  check(e && same(e.seats, off), `${y}: seter ${e && show(e.seats)}`);
  const kk = D.divisions[y];
  check(kk.length === KRETSER[y] && e.tiers.d.n === KRETSER[y], `${y}: ${KRETSER[y]} kretser`);
  check(kk.every((k) => k.c.filter((c) => c[3]).length === 1), `${y}: hver krets har én vinner`);
  check(kk.every((k) => k.uc || k.c[0][3] === 1 && k.c.every((c) => c[2] <= k.c[0][2])), `${y}: vinneren har flest stemmer`);
  const won = {};
  for (const k of kk) for (const c of k.c) if (c[3]) won[c[1]] = (won[c[1]] || 0) + 1;
  check(same(won, e.tiers.d.seats), `${y}: kretsvinnerne summerer til kretssetene`);
  check(sum(e.tiers.d.seats) + sum(e.tiers.l.seats) === e.seatsTotal, `${y}: krets- og listeseter summerer til ${e.seatsTotal}`);
  for (const system of ["actual", "pr", "smd"]) {
    const r = simulate(e, kk, { system, method: "hare", threshold: 0.03 });
    const want = system === "smd" ? e.tiers.d.n : e.seatsTotal;
    check(r.total === want && sum(r.seats) === want, `${y}: simulator ${system} gir ${want} seter`);
  }
}
for (const [y, r] of [["2020", { linked: 30, parallel: 17 }], ["2024", { linked: 46, parallel: 0 }]]) {
  const e = E[y];
  const smd = {};
  for (const k of D.divisions[y]) for (const c of k.c) if (c[3]) { const n = c[1] === "IND" ? `IND:${k.n}` : c[4]; smd[n] = (smd[n] || 0) + 1; }
  const res = semiCompensatory(e.listParties, smd, { total: 300, ...r });
  check(same(res, e.listElected), `${y}: formelen gir de offisielle listesetene (${show(res)})`);
}
const ids = new Set(K.objects.k.geometries.map((g) => g.id));
const st = new Set(Object.values(D.divisions).flat().map((k) => k.st));
check([...st].every((s) => ids.has(s)), `kartet har alle ${st.size} provinsene med kretser`);
console.log(fail ? `${fail} feil` : "Alle kontroller OK");
process.exit(fail ? 1 : 0);
