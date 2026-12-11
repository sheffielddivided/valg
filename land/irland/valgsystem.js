// Irlands valgordning og tenkte alternativer. Brukes av siden og testen.
// En krets: { n: navn, m: seter, el, v: gyldige stemmer (null hvis ingen motkandidater), q: kvote, c: kandidater }.
// En kandidat: [navn, partigruppe, førstepreferanser | null, valgt 0/1, flagg (1 = kvinne, 2 = sittende), kode].
import { highestAverages } from "../../assets/js/valgmetoder.js";

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; };
const above = (votes, thr) => { const t = sum(votes); return Object.fromEntries(Object.entries(votes).filter(([, n]) => t && n / t >= thr)); };

/** Bestridt krets: minst én kandidat fikk stemmer. */
export const contested = (k) => k.v != null && k.c.some((c) => c[2]);

/** Droop-kvoten: gyldige stemmer / (seter + 1), rundet ned, pluss én. */
export const droop = (valid, seats) => Math.floor(valid / (seats + 1)) + 1;

/** De faktiske setene per partigruppe. */
export function actualSeats(cons) {
  const out = {};
  for (const k of Object.values(cons)) for (const c of k.c) if (c[3]) add(out, c[1], 1);
  return out;
}

/** Førstepreferanser per partigruppe i hele landet. */
export function firstPrefs(cons) {
  const out = {};
  for (const k of Object.values(cons)) for (const c of k.c) add(out, c[1], c[2] || 0);
  return out;
}

/**
 * Listenøkler: partiene samles, mens hver uavhengig kandidat og hvert småparti står for seg (som egne lister).
 * Returnerer [nøkkel, gruppe].
 */
const listKey = (c, i, prefix) => (c[1] === "IND" || c[1] === "OTH" ? [`${prefix}:${i}`, c[1]] : [c[1], c[1]]);

/** De M kandidatene med flest førstepreferanser i hver krets (ingen overføringer). */
export function topM(k) {
  if (!contested(k)) return k.c.filter((c) => c[3]);
  return [...k.c].filter((c) => c[2] != null && c[5] !== "CC").sort((a, b) => b[2] - a[2]).slice(0, k.m - k.c.filter((c) => c[5] === "CC").length)
    .concat(k.c.filter((c) => c[5] === "CC"));
}

/**
 * Seter med andre regler, per partigruppe.
 * rules.system: "stv" (faktisk), "topm" (de M med flest førstepreferanser), "district" (listevalg i hver krets),
 *               "national" (listevalg i hele landet). rules.method: "dhondt" | "sainte-lague". rules.threshold: 0–1.
 * Kretser uten motkandidater og formannen (Ceann Comhairle) beholder de faktiske setene.
 */
export function simulate(cons, rules) {
  const out = {};
  if (rules.system === "stv") return actualSeats(cons);
  const opt = { method: rules.method || "dhondt", firstDivisor: 1 };
  const nat = {};
  const groupOf = {};
  let natSeats = 0;
  for (const [id, k] of Object.entries(cons)) {
    const fixed = contested(k) ? k.c.filter((c) => c[5] === "CC") : k.c.filter((c) => c[3]);
    for (const c of fixed) add(out, c[1], 1);
    if (!contested(k)) continue;
    const free = k.m - fixed.length;
    if (rules.system === "topm") {
      for (const c of topM(k)) if (c[5] !== "CC") add(out, c[1], 1);
      continue;
    }
    const votes = {};
    k.c.forEach((c, i) => {
      if (!c[2]) return;
      const [key, g] = listKey(c, i, id);
      groupOf[key] = g;
      add(votes, key, c[2]);
      add(nat, key, c[2]);
    });
    if (rules.system === "district") {
      for (const [key, n] of Object.entries(highestAverages(above(votes, rules.threshold || 0), free, opt))) add(out, groupOf[key], n);
    } else natSeats += free;
  }
  if (rules.system === "national") {
    for (const [key, n] of Object.entries(highestAverages(above(nat, rules.threshold || 0), natSeats, opt))) add(out, groupOf[key], n);
  }
  return out;
}

/** Stemmene som listene i simuleringen (for Gallagher på samme nøkler). */
export function listVotes(cons) {
  const out = {};
  for (const [id, k] of Object.entries(cons)) k.c.forEach((c, i) => { if (c[2]) add(out, listKey(c, i, id)[0], c[2]); });
  return out;
}

/**
 * Overføringene som endret utfallet: valgte kandidater som ikke var blant de M med flest førstepreferanser.
 * Returnerer { changed: antall seter, contestedSeats, byGroup: { gruppe: faktiske − topp M } }.
 */
export function transferEffect(cons) {
  let changed = 0;
  let seats = 0;
  const byGroup = {};
  for (const k of Object.values(cons)) {
    if (!contested(k)) continue;
    const top = new Set(topM(k));
    seats += k.m;
    for (const c of k.c) {
      if (c[3] && !top.has(c)) { changed++; add(byGroup, c[1], 1); }
      if (!c[3] && top.has(c)) add(byGroup, c[1], -1);
    }
  }
  return { changed, contestedSeats: seats, byGroup };
}
