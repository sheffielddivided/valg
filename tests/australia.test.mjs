// Kontrollerer dataene for Australia mot offisielle tall og reglene for preferansevalg.
// Kjør: node tests/australia.test.mjs
import { readFileSync, existsSync } from "node:fs";
import { simulate, preferentialWins, pluralityWins, byState } from "../land/australia/valgsystem.js";

const D = JSON.parse(readFileSync(new URL("../land/australia/data/australia.json", import.meta.url)));
const OP = JSON.parse(readFileSync(new URL("../land/australia/data/opptelling.json", import.meta.url)));
const E = Object.fromEntries(D.elections.map((e) => [e.id, e]));
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => (a[k] || 0) === (b[k] || 0));
const show = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");

// Seter i Representantenes hus (inkludert medlemmene for territoriene før 1966).
const SEATS = { 1949: 123, 1951: 123, 1954: 123, 1955: 124, 1958: 124, 1961: 124, 1963: 124, 1966: 124, 1969: 125, 1972: 125, 1974: 127, 1975: 127, 1977: 124, 1980: 125, 1983: 125,
  1984: 148, 1987: 148, 1990: 148, 1993: 147, 1996: 148, 1998: 148, 2001: 150, 2004: 150, 2007: 150, 2010: 150, 2013: 150, 2016: 150, 2019: 151, 2022: 151, 2025: 150 };
// Offisielle seter per parti for utvalgte valg (AEC; Liberal inkluderer LNP og CLP, Nationals inkluderer WA Nationals).
const OFF = {
  1949: { LIB: 55, NAT: 19, ALP: 48, IND: 1 },
  1961: { LIB: 45, NAT: 17, ALP: 62 },
  1975: { LIB: 69, NAT: 22, ALP: 36 },
  1983: { ALP: 75, LIB: 33, NAT: 17 },
  1990: { ALP: 78, LIB: 55, NAT: 14, IND: 1 },
  1996: { LIB: 76, NAT: 18, ALP: 49, IND: 5 },
  2001: { LIB: 69, NAT: 13, ALP: 65, IND: 3 },
  2004: { LIB: 75, NAT: 12, ALP: 60, IND: 3 },
  2007: { ALP: 83, LIB: 55, NAT: 10, IND: 2 },
  2010: { ALP: 72, LIB: 66, NAT: 7, GRN: 1, IND: 4 },
  2013: { LIB: 81, NAT: 9, ALP: 55, GRN: 1, KAP: 1, UAP: 1, IND: 2 },
  2016: { LIB: 66, NAT: 10, ALP: 69, GRN: 1, KAP: 1, CA: 1, IND: 2 },
  2019: { LIB: 67, NAT: 10, ALP: 68, GRN: 1, KAP: 1, CA: 1, IND: 3 },
  2022: { ALP: 77, LIB: 48, NAT: 10, GRN: 4, KAP: 1, CA: 1, IND: 10 },
  2025: { ALP: 94, LIB: 34, NAT: 9, GRN: 1, KAP: 1, CA: 1, IND: 10 },
};
// Topartipreferert stemme for Labor (AEC; før 1983 anslag).
const TPP = { 1954: 50.7, 1961: 50.5, 1969: 50.2, 1990: 49.9, 1998: 50.98, 2004: 47.26, 2007: 52.7, 2010: 50.12, 2013: 46.51, 2016: 49.64, 2019: 48.47, 2022: 52.13, 2025: 55.22 };
// Valg der blokken med flest TPP-stemmer ikke dannet regjering.
const WRONG = [1954, 1961, 1969, 1990, 1998];

check(D.elections.length === 30, `30 valg 1949–2025 (${D.elections.length})`);
for (const e of D.elections) {
  check(sum(e.seats) === SEATS[e.year] && e.seatsTotal === SEATS[e.year], `${e.id}: ${sum(e.seats)} seter`);
  if (OFF[e.year]) check(same(e.seats, OFF[e.year]), `${e.id}: setene per parti (${show(e.seats)})`);
  if (TPP[e.year]) check(Math.abs(e.tpp.ALP - TPP[e.year]) < 0.02 && Math.abs(e.tpp.ALP + e.tpp.COA - 100) < 0.02, `${e.id}: TPP Labor ${e.tpp.ALP}`);
  check(e.turnout > 88 && e.turnout < 97, `${e.id}: valgdeltakelse ${e.turnout} %`);
  const pct = sum(e.votes) ? (((e.votes.ALP || 0) + (e.votes.LIB || 0) + (e.votes.NAT || 0)) / sum(e.votes)) * 100 : 0;
  check(pct > 60 && pct < 100, `${e.id}: Labor og koalisjonen ${pct.toFixed(1)} % av førstepreferansene`);
}
const wrong = D.elections.filter((e) => e.tpp && (e.tpp.ALP > 50 ? "ALP" : "COA") !== e.gov).map((e) => e.year);
check(same(Object.fromEntries(wrong.map((y) => [y, 1])), Object.fromEntries(WRONG.map((y) => [y, 1]))), `taperen på TPP dannet regjering: ${wrong.join(", ")}`);

// Kretsene 1949–2025 (AEC fra 2004, Wikipedia før): én vinner, vinnerne summerer til setene, TCP-vinneren er den valgte.
for (const [id, kk] of Object.entries(D.divisions).filter(([, kk]) => kk.length)) {
  const e = E[id];
  const one = kk.every((k) => k.c.filter((c) => c[3]).length === 1);
  check(kk.length === SEATS[e.year] && one && new Set(kk.map((k) => k.n)).size === kk.length, `${id}: ${kk.length} kretser med én vinner hver`);
  check(same(preferentialWins(kk), e.seats), `${id}: kretsvinnerne gir setene`);
  const aec = e.year >= 2004;
  // Wikipedia oppgir ofte ikke to-kandidat-tallene når vinneren fikk flertall på førstepreferansene.
  check(kk.every((k) => (!aec && !k.tcp.length) || (k.tcp.length === 2 && k.c[k.tcp[0][0]][3] === 1 && k.tcp[0][1] > k.tcp[1][1])), `${id}: vinneren har flest stemmer i to-kandidat-preferert`);
  if (!aec && e.year >= 1984) check(kk.filter((k) => k.tcp.length === 2).length >= kk.length - 6, `${id}: to-kandidat-tall for nesten alle kretsene`);
  check(kk.every((k) => !k.bak || k.pref), `${id}: alle vunnet bakfra er også avgjort på preferanser`);
  const fv = kk.reduce((n, k) => n + k.fv, 0);
  check(aec || e.year >= 1983 ? fv === sum(e.votes) : Math.abs(fv / sum(e.votes) - 1) < 0.008, `${id}: førstepreferansene summerer til landstallet`);
  check(sum(simulate(e, kk, { system: "fptp" }).seats) === kk.length && sum(pluralityWins(kk)) === kk.length, `${id}: flertallsvalg gir ${kk.length} seter`);
  const st = byState(kk);
  check(sum(simulate(e, kk, { system: "state", method: "sainte-lague", threshold: 0 }).seats) === kk.length && Object.keys(st).length === 8 && kk.filter((k) => !k.uc).every((k) => k.c.reduce((n, c) => n + c[2], 0) > 0), `${id}: forholdstall per delstat gir ${kk.length} seter i 8 delstater og territorier`);
  if (!aec) continue;
  // Opptellingen: siste telling har to kandidater, og vinneren har flest.
  const op = OP[id];
  check(kk.every((k) => { const r = op[k.n]; if (!r) return false; const last = r.at(-1); const w = k.c.findIndex((c) => c[3]); return last.filter((v) => v > 0).length === 2 && last[w] === Math.max(...last); }), `${id}: opptellingen ender med vinneren`);
  // Kartet.
  const kartfil = new URL(`../land/australia/data/kart/${id}.json`, import.meta.url);
  if (existsSync(kartfil)) {
    const t = JSON.parse(readFileSync(kartfil));
    const ids = new Set(t.objects.k.geometries.map((g) => g.id));
    check(kk.every((k) => ids.has(k.n)) && ids.size === kk.length, `${id}: kartet har alle ${kk.length} kretsene`);
  } else check(false, `${id}: kartfil mangler`);
  // Senatet.
  const s = e.senate;
  check(s && sum(s.seats) === s.total && s.total === (e.year === 2016 ? 76 : 40), `${id}: ${s?.total} senatorer`);
}
check(Object.values(D.divisions).every((kk) => kk.length), "alle 30 valg har kretsresultater");
// Simulatoren uten kretsdata gjenskaper resultatet.
check(same(simulate(E["1990"], [], { system: "pref" }).seats, E["1990"].seats), "1990: preferansevalg uten kretsdata gir de faktiske setene");
check(sum(simulate(E["1990"], [], { system: "pr", method: "sainte-lague", threshold: 0 }).seats) === 148, "1990: forholdstallsvalg i hele landet gir 148 seter");

console.log(fail ? `\n${fail} feil` : "\nAlt OK");
process.exit(fail ? 1 : 0);
