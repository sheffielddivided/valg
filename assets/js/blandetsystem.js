// Regler for blandede valgsystemer (Taiwan, Japan, Sør-Korea): enmannskretser og partilister side om side.
// Ren ES-modul uten avhengigheter, brukt både i nettleseren og i Node-testene.
import { highestAverages } from "./valgmetoder.js";

export const NO_LIST = new Set(["IND", "OTH"]);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

/** Største brøk med Hare-kvote. */
export function hare(votes, seats) {
  const keys = Object.keys(votes).filter((k) => votes[k] > 0);
  const tot = keys.reduce((a, k) => a + votes[k], 0);
  if (!tot || !seats) return Object.fromEntries(keys.map((k) => [k, 0]));
  const q = Object.fromEntries(keys.map((k) => [k, (votes[k] * seats) / tot]));
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor(q[k])]));
  let rest = seats - sum(out);
  for (const k of [...keys].sort((a, b) => (q[b] - Math.floor(q[b])) - (q[a] - Math.floor(q[a])) || votes[b] - votes[a])) {
    if (rest-- <= 0) break;
    out[k] += 1;
  }
  return out;
}

/** Fordel `seats` på partistemmene. method: "hare" | "dhondt" | "sainte-lague"; threshold som andel (0,05 = 5 %). */
export function proportional(votes, seats, { method = "hare", threshold = 0 } = {}) {
  const tot = sum(votes) || 1;
  const ok = Object.fromEntries(Object.entries(votes).filter(([k, v]) => !NO_LIST.has(k) && v / tot >= threshold && v > 0));
  const res = method === "hare" ? hare(ok, seats) : highestAverages(ok, seats, { method });
  return Object.fromEntries(Object.entries(res).filter(([, v]) => v > 0));
}

/** Effektivt antall partier (Laakso–Taagepera). «Andre» og uavhengige teller som én gruppe hver. */
export function enp(o) {
  const t = sum(o);
  if (!t) return null;
  return 1 / Object.values(o).reduce((a, v) => a + (v / t) ** 2, 0);
}

/** Setene partiene vant uten partilisten: enmannskretser og andre kretsvalgte seter (alle deler unntatt l og o). */
export function nonListSeats(e) {
  const out = {};
  for (const [t, d] of Object.entries(e.tiers)) {
    if (t === "l" || t === "o") continue;
    for (const [k, v] of Object.entries(d.seats)) out[k] = (out[k] || 0) + v;
  }
  return out;
}

/** Vinnerne i enmannskretsene (ved SNTV: de faktiske kretsvinnerne). */
export function districtWins(kretser) {
  const out = {};
  for (const k of kretser) for (const c of k.c) if (c[3]) out[c[1]] = (out[c[1]] || 0) + 1;
  return out;
}

/**
 * Simulator med samme stemmer og andre regler.
 *   actual  de faktiske setene
 *   pr      alle setene fordelt på partistemmene i hele landet
 *   mmp     kompenserende: partistemmene avgjør hvor mange seter hvert parti skal ha, og kretssetene trekkes fra.
 *           Et parti som vinner flere kretser enn det har krav på, beholder dem (overheng), og forsamlingen blir større.
 *   smd     bare enmannskretsene (setene fra partilistene og andre deler faller bort)
 */
export function simulate(e, kretser, rules) {
  const { system = "actual", method = "hare", threshold = 0 } = rules;
  if (system === "actual") return { seats: { ...e.seats }, total: sum(e.seats) };
  if (system === "smd") {
    const seats = e.tiers.d ? { ...e.tiers.d.seats } : districtWins(kretser);
    return { seats, total: sum(seats) };
  }
  if (system === "pr") {
    const seats = proportional(e.votes, e.seatsTotal, { method, threshold });
    return { seats, total: sum(seats) };
  }
  // mmp
  const direct = nonListSeats(e);
  const indep = Object.entries(direct).filter(([k]) => NO_LIST.has(k)).reduce((a, [, v]) => a + v, 0);
  const krav = proportional(e.votes, e.seatsTotal - indep, { method, threshold });
  const seats = {};
  for (const k of new Set([...Object.keys(krav), ...Object.keys(direct)])) {
    const v = NO_LIST.has(k) ? direct[k] || 0 : Math.max(krav[k] || 0, direct[k] || 0);
    if (v) seats[k] = v;
  }
  return { seats, total: sum(seats) };
}

/**
 * Sør-Koreas «halvt kompenserende» listefordeling (valgloven § 189, valgene i 2020 og 2024).
 *   listVotes  listestemmer per parti (navn eller kode)
 *   smdSeats   kretsseter per parti; uavhengige og partier uten liste ligger her med egne nøkler
 *   total      hele forsamlingen (300), linked: utjevningssetene (30 i 2020, 46 i 2024), parallel: øvrige listeseter (17 i 2020, 0 i 2024)
 * Partier med minst 3 % av listestemmene eller 5 kretsseter deltar. Hvert parti får halvparten av differansen mellom
 * sin forholdsmessige andel av (total − kretsseter vunnet av andre) og kretssetene sine. Summen skaleres til `linked`
 * med største brøk; ubrukte utjevningsseter og de parallelle setene fordeles etter listestemmene.
 */
export function semiCompensatory(listVotes, smdSeats, { total = 300, linked = 46, parallel = 0, threshold = 0.03, minSeats = 5 } = {}) {
  const tot = sum(listVotes);
  const keys = new Set([...Object.keys(listVotes), ...Object.keys(smdSeats)]);
  const ok = [...keys].filter((k) => (listVotes[k] || 0) / tot >= threshold || (smdSeats[k] || 0) >= minSeats);
  const okVotes = Object.fromEntries(ok.map((k) => [k, listVotes[k] || 0]));
  const okTot = sum(okVotes);
  const others = Object.entries(smdSeats).filter(([k]) => !ok.includes(k)).reduce((a, [, v]) => a + v, 0);
  const base = total - others;
  const raw = {};
  for (const k of ok) {
    const v = ((base * okVotes[k]) / okTot - (smdSeats[k] || 0)) / 2;
    raw[k] = v < 1 ? 0 : Math.round(v);
  }
  let seats;
  const s = sum(raw);
  if (s > linked) seats = hare(raw, linked);
  else {
    const rest = hare(okVotes, linked - s);
    seats = Object.fromEntries(ok.map((k) => [k, raw[k] + (rest[k] || 0)]));
  }
  if (parallel) { const p = hare(okVotes, parallel); for (const k of ok) seats[k] = (seats[k] || 0) + (p[k] || 0); }
  return Object.fromEntries(Object.entries(seats).filter(([, v]) => v > 0));
}
