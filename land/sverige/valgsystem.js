// Den svenske valgordningen (1973–2026) og kontrafaktiske varianter.
import { highestAverages, apportion, divisor } from "../../assets/js/valgmetoder.js";

export const PARTIES_IN_ALLOCATION = (p) => p !== "ÖVRIGA";

export function sum(objs) {
  const t = {};
  for (const o of objs) for (const [k, n] of Object.entries(o)) t[k] = (t[k] || 0) + n;
  return t;
}

export const nationalVotes = (e) => sum(e.districts.map((d) => e.votes[d]));

/** Reglene som gjaldt ved valget. */
export function historicRules(e) {
  return {
    system: "svensk",
    method: "sainte-lague",
    firstDivisor: e.rules.firstDivisor,
    threshold: e.rules.threshold,
    districtThreshold: e.rules.districtThreshold,
    fixed: e.rules.fixed,
    levelling: e.rules.levelling,
    // Utjämningsmandaten plasseres med det modifiserte delingstallet til og med 1988 og med
    // rene oddetall (1, 3, 5 …) fra 1991. Det gir eksakt samsvar med SCBs fordeling per valkrets.
    levellingFirstDivisor: e.year >= 1991 ? 1 : e.rules.firstDivisor,
    apportionment: "velgere",
  };
}

/**
 * rules.system: "svensk" (faste valkretsmandater + utjämningsmandat), "nasjonal" (hele landet
 * én krets) eller "kretser" (bare valkretsmandater, ingen utjevning).
 * Returnerer { national, byDistrict, fixedSeats, levelling }.
 */
export function simulate(e, rules) {
  const opts = { method: rules.method, firstDivisor: rules.method === "dhondt" ? 1 : rules.firstDivisor };
  const nat = nationalVotes(e);
  const all = Object.values(nat).reduce((a, b) => a + b, 0);
  const total = rules.fixed + rules.levelling;
  const passes = (p) => PARTIES_IN_ALLOCATION(p) && nat[p] / all >= rules.threshold;

  if (rules.system === "nasjonal") {
    const v = Object.fromEntries(Object.entries(nat).filter(([p]) => passes(p)));
    return { national: clean(highestAverages(v, total, opts)), byDistrict: null };
  }

  // 1. Faste mandater per valkrets etter antall stemmeberettigede (ren Sainte-Laguë).
  const fixedN = rules.system === "kretser" ? total : rules.fixed;
  const seatsPer = apportion(Object.fromEntries(e.districts.map((d) => [d, e.eligible[d]])), fixedN);

  // 2. Valkretsmandater: partier over sperregrensen nasjonalt, eller med minst 12 % i kretsen.
  const byDistrict = {};
  for (const d of e.districts) {
    const dv = e.votes[d];
    const dTot = Object.values(dv).reduce((a, b) => a + b, 0);
    const ok = Object.fromEntries(Object.entries(dv).filter(([p, n]) =>
      PARTIES_IN_ALLOCATION(p) && (passes(p) || n / dTot >= (rules.districtThreshold ?? 1))));
    byDistrict[d] = highestAverages(ok, seatsPer[d], opts);
  }
  const fixedSeats = sum(Object.values(byDistrict));
  if (rules.system === "kretser" || rules.levelling === 0) {
    return { national: clean(fixedSeats), byDistrict: cleanAll(byDistrict), fixedSeats: seatsPer, levelling: {} };
  }

  // 3. Nasjonal fordeling av alle mandater; partier med flere faste mandater enn de har krav
  //    på (overheng) beholder dem og tas ut av beregningen.
  let pool = Object.keys(nat).filter(passes);
  let toShare = total - Object.entries(fixedSeats).filter(([p]) => !pool.includes(p)).reduce((a, [, n]) => a + n, 0);
  let alloc;
  for (;;) {
    alloc = highestAverages(Object.fromEntries(pool.map((p) => [p, nat[p]])), toShare, opts);
    const over = pool.filter((p) => (fixedSeats[p] || 0) > alloc[p]);
    if (!over.length) break;
    for (const p of over) toShare -= fixedSeats[p];
    pool = pool.filter((p) => !over.includes(p));
  }
  const levelling = {};
  for (const p of pool) if (alloc[p] > (fixedSeats[p] || 0)) levelling[p] = alloc[p] - (fixedSeats[p] || 0);

  // 4. Utjämningsmandaten plasseres i valkretsen der partiet har høyest jämförelsetal.
  for (const [p, n] of Object.entries(levelling)) {
    for (let i = 0; i < n; i++) {
      let best = null;
      let bestQ = -1;
      for (const d of e.districts) {
        const v = e.votes[d][p] || 0;
        if (!v) continue;
        const q = v / divisor(byDistrict[d][p] || 0, { ...opts, firstDivisor: rules.levellingFirstDivisor ?? opts.firstDivisor });
        if (q > bestQ) { best = d; bestQ = q; }
      }
      byDistrict[best][p] = (byDistrict[best][p] || 0) + 1;
    }
  }
  return { national: clean(sum(Object.values(byDistrict))), byDistrict: cleanAll(byDistrict), fixedSeats: seatsPer, levelling };
}

function clean(o) {
  return Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0));
}
function cleanAll(o) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, clean(v)]));
}
