// Tsjekkias valgordning 1990–2025, og tenkte alternativer.
// Listene: [nøkkel, navn, gruppe, stemmer, seter, partier i koalisjonen].
import { allocate, add, sum, nonzero, quotaSeats } from "../../assets/js/listesystem.js";
import { hare } from "../../assets/js/blandetsystem.js";

/** Sperregrensen for en liste med `n` partier. */
function thresholdFor(year, n) {
  const y = +year;
  if (y === 1990) return 0.05;
  if (y === 1992) return n >= 4 ? 0.1 : n >= 2 ? 0.07 : 0.05;
  if (y <= 1998) return n >= 4 ? 0.11 : n === 3 ? 0.09 : n === 2 ? 0.07 : 0.05;
  if (y <= 2017) return n >= 4 ? 0.2 : n === 3 ? 0.15 : n === 2 ? 0.1 : 0.05;
  return n >= 3 ? 0.11 : n === 2 ? 0.08 : 0.05;
}

export function rulesFor(year) {
  const y = +year;
  if (y <= 1998) return { kind: "hb2" };
  if (y <= 2017) return { kind: "dhondt" };
  return { kind: "imperiali2" };
}

export const SYSTEM_NOTE = {
  old: "200 seter i 8 valgkretser: Hagenbach-Bischoff-kvote i kretsene og restmandater på landsbasis (andre skrutinium)",
  dhondt: "200 seter i 14 valgkretser med d'Hondt; sperregrense 5 % for partier, 10–20 % for koalisjoner",
  imperiali: "200 seter i 14 valgkretser: Imperiali-kvote i kretsene og restmandater på landsbasis; sperregrense 5 %, koalisjoner 8–11 %",
};

const listVotes = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[3]]));

function qualified(e, threshold) {
  const tot = sum(listVotes(e));
  const ok = new Set();
  for (const l of e.lists) {
    const t = threshold == null ? thresholdFor(e.year, l[5] || 1) : threshold;
    if (l[3] / tot >= t) ok.add(l[0]);
  }
  return ok;
}

/** Setene til hver valgkrets: republikkens mandattall (Hare på gyldige stemmer). */
export function districtSeats(byDistrict, total = 200) {
  return hare(Object.fromEntries(Object.entries(byDistrict).map(([c, d]) => [c, sum(d.v)])), total);
}

/** Kretsenes faktiske mandattall (fra 2002 ligger alle mandatene i kretsene). */
export function actualDistrictSeats(e, byDistrict) {
  if (+e.year < 2002 || +e.year >= 2021) return null; // 2021–: mandatene i andre skrutinium legges til kretsene etterpå
  return Object.fromEntries(Object.entries(byDistrict).map(([c, d]) => [c, sum(d.s)]));
}

/** To skrutinier: kvote i kretsene, og restene samlet på landsbasis med Hagenbach-Bischoff og største brøk. */
function twoTier(byDistrict, ok, quota, seatsPer, total) {
  const out = {};
  const rest = {};
  for (const [c, d] of Object.entries(byDistrict)) {
    const v = Object.fromEntries(Object.entries(d.v).filter(([k]) => ok.has(k)));
    const r = quotaSeats(v, seatsPer[c], quota);
    // Flere mandater enn kretsen har: trekk fra listene med minst rest.
    let over = sum(r.won) - seatsPer[c];
    while (over-- > 0) {
      const k = Object.keys(r.won).filter((x) => r.won[x] > 0).sort((a, b) => r.rest[a] - r.rest[b])[0];
      r.won[k] -= 1;
      r.rest[k] += r.q;
    }
    add(out, r.won);
    for (const [k, x] of Object.entries(r.rest)) rest[k] = (rest[k] || 0) + x;
  }
  const left = total - sum(out);
  if (left > 0) {
    const R = sum(rest);
    const q = R / (left + 1);
    const won = {};
    const frac = {};
    for (const [k, x] of Object.entries(rest)) { won[k] = Math.floor(x / q); frac[k] = x - won[k] * q; }
    let more = left - sum(won);
    if (more < 0) { // for mange: fjern fra minste rest
      for (const k of Object.keys(won).sort((a, b) => frac[a] - frac[b])) { if (more >= 0) break; if (won[k] > 0) { won[k] -= 1; more += 1; } }
    }
    for (const k of Object.keys(frac).sort((a, b) => frac[b] - frac[a] || rest[b] - rest[a])) { if (more-- <= 0) break; won[k] += 1; }
    add(out, won);
  }
  return nonzero(out);
}

/**
 * rules.system: "actual" (reglene det året), "district" (alle 200 setene i kretsene, valgt metode og felles sperregrense),
 * "national" (hele landet som én krets).
 */
export function simulate(e, byDistrict, rules) {
  const total = e.seatsTotal;
  if (rules.system === "national") {
    const ok = qualified(e, rules.threshold);
    const v = Object.fromEntries(Object.entries(listVotes(e)).filter(([k]) => ok.has(k)));
    return allocate(v, total, rules.method);
  }
  if (rules.system === "district") {
    const ok = qualified(e, rules.threshold);
    const seatsPer = actualDistrictSeats(e, byDistrict) || districtSeats(byDistrict, total);
    const out = {};
    for (const [c, d] of Object.entries(byDistrict)) add(out, allocate(Object.fromEntries(Object.entries(d.v).filter(([k]) => ok.has(k))), seatsPer[c], rules.method));
    return nonzero(out);
  }
  const r = rulesFor(e.year);
  const ok = qualified(e, null);
  const seatsPer = actualDistrictSeats(e, byDistrict) || districtSeats(byDistrict, total);
  if (r.kind === "dhondt") {
    const out = {};
    for (const [c, d] of Object.entries(byDistrict)) add(out, allocate(Object.fromEntries(Object.entries(d.v).filter(([k]) => ok.has(k))), seatsPer[c], "dhondt"));
    return nonzero(out);
  }
  return twoTier(byDistrict, ok, r.kind === "hb2" ? "hb" : "imperiali", seatsPer, total);
}
