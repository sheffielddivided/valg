// Britiske valg: innlesing av valgkretsdata og simulering av alternative valgordninger.
import { highestAverages, divisor } from "../../assets/js/valgmetoder.js";

/** Gjør det kompakte radformatet om til objekter. */
export function parseElection(e) {
  const cons = e.rows.map((r) => {
    const votes = {};
    let valid = 0;
    e.parties.forEach((p, i) => { if (r[6 + i]) { votes[p] = r[6 + i]; valid += r[6 + i]; } });
    return { id: r[0], name: r[1], region: r[2], electorate: r[3], winner: e.parties[r[4]], unopposed: !!r[5], votes, valid };
  });
  return { ...e, cons };
}

export function sum(objs) {
  const t = {};
  for (const o of objs) for (const [k, n] of Object.entries(o)) t[k] = (t[k] || 0) + n;
  return t;
}

export function actualSeats(e) {
  const s = {};
  for (const c of e.cons) s[c.winner] = (s[c.winner] || 0) + 1;
  return s;
}

export const nationalVotes = (e) => sum(e.cons.map((c) => c.votes));

export function regionVotes(e) {
  const out = {};
  for (const c of e.cons) {
    out[c.region] = out[c.region] || { votes: {}, seats: {}, n: 0, electorate: 0 };
    const r = out[c.region];
    r.n += 1;
    r.electorate += c.electorate;
    r.seats[c.winner] = (r.seats[c.winner] || 0) + 1;
    for (const [k, v] of Object.entries(c.votes)) r.votes[k] = (r.votes[k] || 0) + v;
  }
  return out;
}

/** Listeplasser når noen mandater allerede er vunnet (kompensasjon, som i Skottland/Wales). */
function compensatory(votes, initial, extra, opts) {
  const won = { ...initial };
  const add = {};
  for (let s = 0; s < extra; s++) {
    let best = null;
    let bestQ = -1;
    for (const k of Object.keys(votes)) {
      if (!(votes[k] > 0)) continue;
      const q = votes[k] / divisor(won[k] || 0, opts);
      if (q > bestQ) { best = k; bestQ = q; }
    }
    if (!best) break;
    won[best] = (won[best] || 0) + 1;
    add[best] = (add[best] || 0) + 1;
  }
  return add;
}

/**
 * rules: { system: "fptp" | "national" | "regional" | "ams", method: "dhondt" | "sainte-lague",
 *          threshold (0–1, nasjonal andel), amsShare (andel listemandater, 0–0,6) }
 * Kandidater utenfor partiene («OTH») kan ikke vinne listemandater.
 */
export function simulate(e, rules) {
  const opts = { method: rules.method, firstDivisor: 1 };
  if (rules.system === "fptp") return { seats: actualSeats(e), total: e.cons.length };
  const nat = nationalVotes(e);
  const all = Object.values(nat).reduce((a, b) => a + b, 0);
  const eligible = (p) => p !== "OTH" && nat[p] / all >= (rules.threshold || 0);
  const filter = (votes) => Object.fromEntries(Object.entries(votes).filter(([p]) => eligible(p)));

  if (rules.system === "national") {
    const seats = highestAverages(filter(nat), e.cons.length, opts);
    return { seats: clean(seats), total: e.cons.length };
  }
  const regions = regionVotes(e);
  if (rules.system === "regional") {
    const parts = Object.values(regions).map((r) => highestAverages(filter(r.votes), r.n, opts));
    return { seats: clean(sum(parts)), total: e.cons.length };
  }
  // AMS: alle valgkretsene beholdes, og hver region får listemandater på toppen.
  const share = Math.min(0.6, Math.max(0.05, rules.amsShare ?? 0.33));
  let total = 0;
  const parts = [];
  for (const r of Object.values(regions)) {
    const extra = Math.round((r.n * share) / (1 - share));
    total += r.n + extra;
    const list = compensatory(filter(r.votes), r.seats, extra, opts);
    parts.push(r.seats, list);
  }
  return { seats: clean(sum(parts)), total };
}

function clean(o) {
  return Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0));
}
