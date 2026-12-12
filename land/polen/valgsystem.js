// Polens valgordning for Sejmen 1991–2023, og tenkte alternativer.
// Listene: [nøkkel, navn, gruppe, stemmer, seter, kretser, koalisjon, minoritet].
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

/** Reglene som faktisk gjaldt hvert år. */
export function rulesFor(year) {
  const y = +year;
  // 1991: Hare i kretsene og landslister, men med listesammenslutninger som ikke finnes i dataene. Setene kan ikke regnes ut
  // på nytt, så «faktiske regler» gir de faktiske setene.
  if (y === 1991) return { fixed: true, method: "hare", threshold: 0 };
  if (y <= 1997) return { method: "dhondt", threshold: 0.05, coalition: 0.08, national: { seats: 69, method: "dhondt", threshold: 0.07 } };
  if (y === 2001) return { method: "sl14", threshold: 0.05, coalition: 0.08 };
  return { method: "dhondt", threshold: 0.05, coalition: 0.08 };
}

export const SYSTEM_NOTE = {
  1991: "391 seter i 37 kretser med Hare (største brøk) uten sperregrense, og 69 seter fra landslister",
  1993: "391 seter i 52 kretser med d'Hondt, sperregrense 5 % (koalisjoner 8 %), og 69 seter fra landslister for partier over 7 %",
  1997: "391 seter i 52 kretser med d'Hondt, sperregrense 5 % (koalisjoner 8 %), og 69 seter fra landslister for partier over 7 %",
  2001: "460 seter i 41 kretser med modifisert Sainte-Laguë (første divisor 1,4), sperregrense 5 % (koalisjoner 8 %)",
  other: "460 seter i 41 kretser med d'Hondt, sperregrense 5 % (koalisjoner 8 %), minoritetslister unntatt",
};

const listInfo = (e) => Object.fromEntries(e.lists.map((l) => [l[0], { v: l[3], okr: l[5], coal: l[6], mn: l[7] }]));

/** Listene som går videre til fordeling i kretsene. */
function qualified(e, r) {
  const info = listInfo(e);
  const tot = sum(Object.fromEntries(e.lists.map((l) => [l[0], l[3]])));
  const ok = new Set();
  for (const [k, i] of Object.entries(info)) {
    const t = i.coal && r.coalition != null ? r.coalition : r.threshold;
    if (i.mn && r.exemptMinority !== false) ok.add(k);
    else if (i.v / tot >= t) ok.add(k);
  }
  return ok;
}

/**
 * Seter per liste.
 * rules.system: "actual" (reglene det året), "district" (alle setene i kretsene, valgt metode og sperregrense),
 * "national" (hele landet som én krets).
 */
export function simulate(e, byDistrict, rules) {
  const r = rules.system === "actual" ? rulesFor(e.year) : { method: rules.method, threshold: rules.threshold, coalition: null, exemptMinority: true };
  if (r.fixed) return Object.fromEntries(e.lists.filter((l) => l[4]).map((l) => [l[0], l[4]]));
  const ok = qualified(e, r);
  const pick = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => ok.has(k)));
  const out = {};
  if (rules.system === "national") {
    const v = {};
    for (const d of Object.values(byDistrict)) add(v, d.v);
    return allocate(pick(v), e.seatsTotal, r.method);
  }
  // Seter per krets: de faktiske kretssetene. Uten landsliste fordeles de 69 setene på kretsene etter størrelse.
  const distSeats = Object.fromEntries(Object.entries(byDistrict).map(([c, d]) => [c, sum(d.s)]));
  const natSeats = r.national ? r.national.seats : 0;
  const extra = rules.system === "actual" ? {} : spread(distSeats, e.seatsTotal - sum(distSeats));
  for (const [c, d] of Object.entries(byDistrict)) add(out, allocate(pick(d.v), distSeats[c] + (extra[c] || 0), r.method));
  if (natSeats) {
    const n = r.national;
    const info = listInfo(e);
    const tot = sum(Object.fromEntries(e.lists.map((l) => [l[0], l[3]])));
    const nat = Object.fromEntries(e.lists.filter((l) => l[3] / tot >= n.threshold).map((l) => [l[0], info[l[0]].v]));
    add(out, allocate(nat, natSeats, n.method));
  }
  return nonzero(out);
}

/** Fordel ekstra seter på kretsene etter hvor mange de har fra før (Sainte-Laguë). */
function spread(base, extra) {
  const out = {};
  if (extra <= 0) return out;
  const tot = sum(base);
  const q = Object.fromEntries(Object.entries(base).map(([k, n]) => [k, (n * extra) / tot]));
  for (const k of Object.keys(q)) out[k] = Math.floor(q[k]);
  let rest = extra - sum(out);
  for (const k of Object.keys(q).sort((a, b) => (q[b] % 1) - (q[a] % 1))) { if (rest-- <= 0) break; out[k] += 1; }
  return out;
}
