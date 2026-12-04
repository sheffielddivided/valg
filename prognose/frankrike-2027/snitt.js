// Målingssnitt for presidentvalget: vektet etter alder, utvalg og institutt.

const DAG = 86400000;
const dager = (a, b) => (Date.parse(b) - Date.parse(a)) / DAG;

/** Hypotesen med flest kandidater (ved likhet den første): det fulle kandidatfeltet slik instituttet ser det. */
export function hovedHypotese(poll) {
  return poll.hyp.reduce((best, h) => (Object.keys(h).length > Object.keys(best).length ? h : best), poll.hyp[0]);
}

/**
 * Vekten til hver måling på datoen `dato`: halveres hver `halvering` dager, øker med kvadratroten av utvalget
 * (tak på 3000), og deles på antall målinger fra samme institutt i vinduet, så hyppige institutter ikke dominerer.
 * Bare målinger med sluttdato på eller før `dato` og ikke eldre enn `vindu` dager brukes.
 */
export function vekter(polls, dato, { halvering = 14, vindu = 60 } = {}) {
  const inne = polls.filter((p) => p.slutt <= dato && dager(p.slutt, dato) <= vindu);
  const perFirma = {};
  for (const p of inne) perFirma[p.firma] = (perFirma[p.firma] || 0) + 1;
  return inne.map((p) => ({ p, w: (0.5 ** (dager(p.slutt, dato) / halvering) * Math.sqrt(Math.min(p.n || 1000, 3000) / 1000)) / perFirma[p.firma] }));
}

/** Snitt for første runde på datoen: { navn: { snitt, antall, min, max } }, regnet på hovedhypotesene. */
export function snitt(polls, dato, opt = {}) {
  const sum = {};
  for (const { p, w } of vekter(polls, dato, opt)) {
    for (const [k, v] of Object.entries(hovedHypotese(p))) {
      const s = (sum[k] ||= { v: 0, w: 0, antall: 0, min: Infinity, max: -Infinity });
      s.v += v * w;
      s.w += w;
      s.antall += 1;
      s.min = Math.min(s.min, v);
      s.max = Math.max(s.max, v);
    }
  }
  return Object.fromEntries(Object.entries(sum).map(([k, s]) => [k, { snitt: s.v / s.w, antall: s.antall, min: s.min, max: s.max }]));
}

/** Datoer hver `steg` dag fra `fra` til `til` (ISO). */
export function datoer(fra, til, steg = 7) {
  const out = [];
  for (let t = Date.parse(til); t >= Date.parse(fra); t -= steg * DAG) out.unshift(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** Snittet over tid for hver kandidat: { navn: [{ dato, snitt }] }. Punkter uten målinger i vinduet utelates. */
export function serie(polls, ds, opt = {}) {
  const out = {};
  for (const d of ds) for (const [k, s] of Object.entries(snitt(polls, d, opt))) (out[k] ||= []).push({ dato: d, snitt: s.snitt });
  return out;
}

/** Snitt for et oppgjør i andre runde: andelen til a av stemmene til a og b. Bare målinger av det paret (i begge rekkefølger). */
export function andreRunde(polls, a, b, dato, opt = { halvering: 21, vindu: 120 }) {
  const par = polls.filter((p) => (p.par[0] === a && p.par[1] === b) || (p.par[0] === b && p.par[1] === a));
  let v = 0; let w = 0;
  const ws = vekter(par, dato, opt);
  for (const { p, w: ww } of ws) {
    const va = p.par[0] === a ? p.a : p.b;
    const vb = p.par[0] === a ? p.b : p.a;
    v += ((va / (va + vb)) * 100) * ww;
    w += ww;
  }
  return w ? { a: v / w, antall: ws.length, siste: par.filter((p) => p.slutt <= dato)[0] ?? null } : null;
}

/** Polymarket-kursene skalert så de summerer til `total` (1 for vinneren, 2 for de to som går videre). */
export function normaliser(kurser, total = 1) {
  const s = kurser.reduce((a, r) => a + r.p, 0);
  return Object.fromEntries(kurser.map((r) => [r.navn, (r.p / s) * total]));
}
