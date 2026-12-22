// Colombias valgordning for Representantenes hus 2002–2026 (de territoriale setene), og tenkte alternativer.
// Kretsene: {v: stemmer per parti, s: seter, el: manntall, wb: blanke stemmer, p: {parti: stemmene til hver av partiets lister} (bare 2002)}.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

/** Valgkvotienten (cuociente electoral): gyldige stemmer delt på seter. Blanke stemmer regnes som gyldige i Colombia. */
export const kvotient = (d, seter) => (sum(d.v) + (d.wb || 0)) / seter;

/** 2002: Hare-kvote og største rest mellom listene hver for seg, uten sperregrense. Et parti kunne stille så mange lister det ville. */
function gammel(d, seter) {
  const L = {};
  for (const [p, v] of Object.entries(d.v)) (d.p?.[p] ?? [v]).forEach((n, i) => { L[`${p}#${i}`] = n; });
  const q = kvotient(d, seter);
  const s = Object.fromEntries(Object.entries(L).map(([l, v]) => [l, Math.floor(v / q)]));
  let igjen = seter - sum(s);
  for (const [l] of Object.entries(L).sort((a, b) => (b[1] % q) - (a[1] % q))) { if (igjen-- <= 0) break; s[l]++; }
  const ut = {};
  for (const [l, n] of Object.entries(s)) add(ut, { [l.split("#")[0]]: n });
  return ut;
}

/**
 * Fra 2006: én liste per parti og d'Hondt (cifra repartidora) mellom listene som når 50 prosent av kvotienten.
 * I kretser med to seter er kravet 30 prosent, og der brukes kvotient og største rest. Når ingen liste når kravet, deltar alle.
 */
export function krets(y, d, seter, rules = {}) {
  if (y === 2002 && !rules.ny) return gammel(d, seter);
  const q = kvotient(d, seter);
  const krav = (seter === 2 ? 0.3 : 0.5) * q;
  let v = Object.fromEntries(Object.entries(d.v).filter(([, n]) => n >= krav));
  if (!Object.keys(v).length) v = d.v;
  if (seter !== 2) return allocate(v, seter, "dhondt");
  const s = Object.fromEntries(Object.entries(v).map(([p, n]) => [p, Math.floor(n / q)]));
  let igjen = seter - sum(s);
  for (const [p] of Object.entries(v).sort((a, b) => (b[1] % q) - (a[1] % q))) { if (igjen <= 0) break; s[p]++; igjen--; }
  return igjen > 0 ? allocate(v, seter, "dhondt") : nonzero(s);
}

/**
 * Seter per parti.
 * rules.system: "actual" (reglene det året), "ny" (reglene fra 2006 brukt på alle årene, partienes lister slått sammen),
 * "district" (departementene med valgt metode og sperregrense), "national" (hele landet som én krets).
 */
export function simulate(e, byDistrict, rules) {
  const over = (v) => { const T = sum(v); const u = Object.fromEntries(Object.entries(v).filter(([, n]) => n >= rules.threshold * T)); return Object.keys(u).length ? u : v; };
  if (rules.system === "national") {
    const v = {};
    for (const d of Object.values(byDistrict)) add(v, d.v);
    return nonzero(allocate(over(v), e.seatsTotal, rules.method));
  }
  const ut = {};
  for (const d of Object.values(byDistrict)) {
    const n = sum(d.s);
    add(ut, rules.system === "district" ? allocate(over(d.v), n, rules.method) : krets(e.year, d, n, { ny: rules.system === "ny" }));
  }
  return nonzero(ut);
}
