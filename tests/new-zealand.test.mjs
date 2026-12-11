// Kontrollerer dataene for New Zealand mot offisielle tall og MMP-reglene.
// Kjør: node tests/new-zealand.test.mjs
import { readFileSync } from "node:fs";
import { simulate, mmp, electorateWins, CURRENT } from "../land/new-zealand/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/new-zealand/data/new-zealand.json", import.meta.url)));
const K = JSON.parse(readFileSync(new URL("../land/new-zealand/data/kart.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] || 0) === (b[k] || 0));
const show = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");

// Seter i parlamentet ved hvert valg (valgdagens resultat; 2023 uten Port Waikato-suppleringsvalget).
const SEATS = (y) => (y <= 1966 ? 80 : y === 1969 ? 84 : y <= 1975 ? 87 : y <= 1981 ? 92 : y === 1984 ? 95 : y <= 1990 ? 97 : y === 1993 ? 99 : { 2005: 121, 2008: 122, 2011: 121, 2014: 121, 2023: 122 }[y] ?? 120);
// Valgkretser med valg (2023: Port Waikato avlyst).
const ELECT = { 1996: 65, 1999: 67, 2002: 69, 2005: 69, 2008: 70, 2011: 70, 2014: 71, 2017: 71, 2020: 72, 2023: 71 };
const MAORI = (y) => (y <= 1993 ? 4 : y === 1996 ? 5 : y === 1999 ? 6 : 7);

// Offisielle seter per parti for utvalgte valg (Electoral Commission / Wilson, «New Zealand Parliamentary Record»).
const OFF = {
  1935: { LAB: 53, NAT: 16, IND: 7, CTY: 2, RAT: 2 },
  1938: { LAB: 53, NAT: 25, IND: 2 },
  1954: { NAT: 45, LAB: 35 },
  1966: { NAT: 44, LAB: 35, SC: 1 },
  1978: { NAT: 51, LAB: 40, SC: 1 },
  1981: { NAT: 47, LAB: 43, SC: 2 },
  1984: { LAB: 56, NAT: 37, SC: 2 },
  1990: { NAT: 67, LAB: 29, ALL: 1 },
  1993: { NAT: 50, LAB: 45, ALL: 2, NZF: 2 },
  1996: { NAT: 44, LAB: 37, NZF: 17, ALL: 13, ACT: 8, UF: 1 },
  1999: { LAB: 49, NAT: 39, ALL: 10, ACT: 9, GRN: 7, NZF: 5, UF: 1 },
  2002: { LAB: 52, NAT: 27, NZF: 13, ACT: 9, GRN: 9, UF: 8, PRO: 2 },
  2005: { LAB: 50, NAT: 48, NZF: 7, GRN: 6, MAO: 4, UF: 3, ACT: 2, PRO: 1 },
  2008: { NAT: 58, LAB: 43, GRN: 9, ACT: 5, MAO: 5, PRO: 1, UF: 1 },
  2011: { NAT: 59, LAB: 34, GRN: 14, NZF: 8, MAO: 3, MANA: 1, ACT: 1, UF: 1 },
  2014: { NAT: 60, LAB: 32, GRN: 14, NZF: 11, MAO: 2, ACT: 1, UF: 1 },
  2017: { NAT: 56, LAB: 46, NZF: 9, GRN: 8, ACT: 1 },
  2020: { LAB: 65, NAT: 33, GRN: 10, ACT: 10, MAO: 2 },
  2023: { NAT: 48, LAB: 34, GRN: 15, ACT: 11, NZF: 8, MAO: 6 },
};
// Offisielle kretsseter under MMP for utvalgte valg.
const OFF_E = {
  2008: { NAT: 41, LAB: 21, MAO: 5, ACT: 1, PRO: 1, UF: 1 },
  2020: { LAB: 46, NAT: 23, GRN: 1, ACT: 1, MAO: 1 },
  2023: { NAT: 43, LAB: 17, MAO: 6, GRN: 3, ACT: 2 },
};

check(D.elections.length === 30, `30 valg 1935–2023 (${D.elections.length})`);
for (const e of D.elections) {
  const kk = D.electorates[e.id];
  const seats = sum(e.seats);
  const nEl = e.system === "FPP" ? seats : ELECT[e.year];
  const nM = kk.filter((k) => k.maori).length;
  const names = new Set(kk.map((k) => k.n));
  check(seats === SEATS(e.year) && e.seatsTotal === seats && kk.length === nEl && nM === MAORI(e.year) && names.size === kk.length,
    `${e.id}: ${seats} seter, ${kk.length} kretser (${nM} Māori-kretser), ingen dobbeltnavn`);
  const wins = electorateWins(kk);
  const ref = e.system === "FPP" ? e.seats : e.eseats;
  check(same(wins, ref), `${e.id}: kretsvinnerne stemmer med ${e.system === "FPP" ? "setene" : "kretssetene"} (${show(wins)})`);
  check(kk.every((k) => k.w && k.wp && (k.uc || (k.maj > 0 && k.s))), `${e.id}: alle kretser har vinner, parti, flertall og nummer to`);
  if (OFF[e.year]) check(same(e.seats, OFF[e.year]), `${e.id}: setene per parti er de offisielle (${show(e.seats)})`);
  if (OFF_E[e.year]) check(same(e.eseats, OFF_E[e.year]), `${e.id}: kretssetene per parti er de offisielle`);
  check(e.turnout > 60 && e.turnout < 100, `${e.id}: valgdeltakelse ${e.turnout} %`);
  if (e.system === "MMP") {
    const r = simulate(e, kk, CURRENT);
    check(same(r.seats, e.seats) && r.total === seats, `${e.id}: MMP-reglene gjenskaper setene (overheng ${r.overhang})`);
    check(e.lseats && same(Object.fromEntries(Object.keys(e.seats).map((k) => [k, (e.eseats[k] || 0) + (e.lseats[k] || 0)])), e.seats), `${e.id}: kretsseter + listeseter = seter`);
  }
  const t = sum(e.votes);
  check(Object.values(e.votes).every((v) => v > 0) && t > 800000, `${e.id}: ${t.toLocaleString("en")} stemmer`);
}

// Kjente avvik mellom stemmer og seter.
const pct = (y, k) => (E[y].votes[k] / sum(E[y].votes)) * 100;
check(pct("1978", "LAB") > pct("1978", "NAT") && E["1978"].seats.NAT > E["1978"].seats.LAB, "1978: Labour flest stemmer, National flest seter");
check(pct("1981", "LAB") > pct("1981", "NAT") && E["1981"].seats.NAT > E["1981"].seats.LAB, "1981: Labour flest stemmer, National flest seter");
check(pct("1981", "SC") > 20 && E["1981"].seats.SC === 2, `1981: Social Credit ${pct("1981", "SC").toFixed(1)} % og 2 seter`);
check(Math.abs(pct("2008", "NZF") - 4.07) < 0.02 && !E["2008"].seats.NZF, `2008: NZ First ${pct("2008", "NZF").toFixed(2)} % og ingen seter`);
check(Math.abs(pct("2020", "LAB") - 50.0) < 0.05, `2020: Labour ${pct("2020", "LAB").toFixed(2)} % av partistemmene`);

// Reglene: uten hale-regelen faller ACT i 2008 ut med bare Epsom; uten overheng holder summen seg på 120.
{
  const e = E["2008"];
  const r = mmp(e.votes, electorateWins(D.electorates["2008"]), { ...CURRENT, coattail: false });
  // Māori Party (2,4 %) kvalifiserer heller ikke; kretssetene trekkes fra de 120, så det blir ikke overheng.
  check(r.seats.ACT === 1 && r.seats.MAO === 5 && r.total === 120, `2008 uten hale-regelen: ACT ${r.seats.ACT} sete, ${r.total} seter`);
  const r2 = mmp(e.votes, electorateWins(D.electorates["2008"]), { ...CURRENT, overhang: false });
  check(r2.total === 120 && r2.seats.MAO === 5, `2008 uten overheng: ${r2.total} seter, Māori Party beholder 5`);
  const r3 = simulate(E["1993"], D.electorates["1993"], { ...CURRENT });
  // 99 kretser og 120 seter: National vant flere kretser enn partiet har krav på, så det blir overheng.
  check(r3.total === 120 + r3.overhang && r3.overhang > 0 && r3.seats.ALL > 15, `1993 med MMP: Alliance ${r3.seats.ALL} seter, ${r3.overhang} overheng`);
}

// Kartet: hvert grensesett har alle kretsene ved de to valgene det ble brukt.
const norm = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^mt /, "mount ").replace(/[^a-z]/g, "");
for (const [obj, years] of [["2007", ["2008", "2011"]], ["2014", ["2014", "2017"]], ["2020", ["2020", "2023"]]]) {
  const ids = new Set([...K.objects[`g${obj}`].geometries, ...K.objects[`m${obj}`].geometries].map((g) => norm(g.id)));
  for (const y of years) {
    const miss = D.electorates[y].filter((k) => !ids.has(norm(k.n))).map((k) => k.n);
    check(!miss.length && K.objects[`m${obj}`].geometries.length === 7, `kart ${obj}: alle kretsene i ${y} finnes${miss.length ? ` – mangler ${miss.join(", ")}` : ""}`);
  }
}
for (const y of ["2017", "2020", "2023"]) {
  const pv = D.partyVoteByElectorate[y];
  const n = Object.keys(pv).length;
  const ok = Object.values(pv).every((o) => sum(o) > 90 && sum(o) <= 100.5);
  check(n === (y === "2017" ? 71 : 72) && ok, `${y}: partistemmer for ${n} kretser, summen 90–100 %`);
}

console.log(fail ? `\n${fail} feil` : "\nAlle kontroller OK");
process.exit(fail ? 1 : 0);
