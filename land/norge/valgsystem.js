// Simulering av det norske stortingsvalgsystemet (1945–2025) og kontrafaktiske varianter.
import { highestAverages, apportion, divisor } from "../../assets/js/valgmetoder.js";

/**
 * Nøkkel en liste skal fordeles under. Partier i samme familie (f.eks. Bondepartiet/Sp,
 * felleslister med navngitt hovedparti) slås sammen. Smålister i «andre» holdes adskilt,
 * og SSBs samlepost «Andre lister» (92) deltar ikke i fordelingen.
 */
export function listKey(code, parties) {
  if (code === "92") return null;
  const fam = parties[code]?.family ?? "andre";
  return fam === "andre" ? `x${code}` : fam;
}

/** Stemmer per distrikt gruppert på listenøkkel. */
export function groupedVotes(election, parties) {
  const out = {};
  for (const d of election.districts) {
    const g = {};
    for (const [code, n] of Object.entries(election.votes[d])) {
      const k = listKey(code, parties);
      if (k) g[k] = (g[k] || 0) + n;
    }
    out[d] = g;
  }
  return out;
}

/** Faktiske mandater per distrikt gruppert på listenøkkel. */
export function groupedResult(election, parties) {
  const out = {};
  for (const d of election.districts) {
    const g = {};
    for (const [code, n] of Object.entries(election.result[d])) {
      const k = listKey(code, parties) ?? "x92";
      g[k] = (g[k] || 0) + n;
    }
    out[d] = g;
  }
  return out;
}

export function sumByKey(perDistrict) {
  const t = {};
  for (const g of Object.values(perDistrict)) for (const [k, n] of Object.entries(g)) t[k] = (t[k] || 0) + n;
  return t;
}

/** Totalt antall godkjente stemmer per distrikt (inkl. samleposten «Andre lister»). */
function districtTotals(election) {
  return Object.fromEntries(election.districts.map((d) => [d, Object.values(election.votes[d]).reduce((a, b) => a + b, 0)]));
}

/** Reglene som faktisk gjaldt ved valget. */
export function historicRules(election) {
  return {
    method: election.rules.method,
    firstDivisor: election.rules.firstDivisor,
    threshold: election.rules.threshold,
    levelling: election.rules.levelling,
    levellingCap: election.rules.levellingPerDistrictCap ?? Infinity,
    // Fra 2005 plasseres utjevningsmandatene med ren Sainte-Laguë-divisor (1, 3, 5 …);
    // for 1989–2001 gir 1,4 best samsvar med faktisk plassering.
    levellingFirstDivisor: election.year >= 2005 ? 1 : 1.4,
    apportionment: "historisk",
    national: false,
  };
}

/**
 * Simuler et valg.
 * rules: { method, firstDivisor, threshold (0–1), levelling (antall utjevningsmandater),
 *          levellingCap, apportionment: "historisk" | "velgere", national: bool }
 * Returnerer { districtSeats, levellingSeats, byDistrict, national, baseSeats }.
 */
export function simulate(election, parties, rules) {
  const votesD = groupedVotes(election, parties);
  const totalsD = districtTotals(election);
  const nationalVotes = sumByKey(votesD);
  const allValid = Object.values(totalsD).reduce((a, b) => a + b, 0);
  const total = election.seats;
  const opts = { method: rules.method, firstDivisor: rules.firstDivisor };

  if (rules.national) {
    // Hele landet som én valgkrets: sperregrensen gjelder alle mandater.
    const eligible = Object.fromEntries(Object.entries(nationalVotes).filter(([, n]) => n / allValid >= rules.threshold));
    const seats = highestAverages(eligible, total, opts);
    return { national: clean(seats), byDistrict: null, levellingSeats: {}, baseSeats: null };
  }

  // 1. Hvor mange distriktsmandater har hvert distrikt?
  const L = Math.max(0, Math.min(rules.levelling, total - election.districts.length));
  let base;
  if (rules.apportionment === "historisk" && L === election.rules.levelling) {
    base = { ...election.baseSeats };
  } else {
    const weights = rules.apportionment === "velgere"
      ? Object.fromEntries(election.districts.map((d) => [d, election.eligible[d] || 0]))
      : { ...election.totalSeats };
    base = apportion(weights, total - L, 1);
  }

  // 2. Distriktsmandater.
  const byDistrict = {};
  for (const d of election.districts) byDistrict[d] = highestAverages(votesD[d], base[d], opts);
  const districtSeats = sumByKey(byDistrict);

  // 3. Utjevningsmandater (norsk modell).
  const levellingSeats = {};
  if (L > 0) {
    let pool = Object.keys(nationalVotes).filter((k) => nationalVotes[k] / allValid >= rules.threshold);
    // Mandater vunnet av partier som ikke deltar i utjevningen trekkes fra.
    let seatsToShare = total - Object.entries(districtSeats)
      .filter(([k]) => !pool.includes(k)).reduce((a, [, n]) => a + n, 0);
    let alloc;
    for (;;) {
      alloc = highestAverages(Object.fromEntries(pool.map((k) => [k, nationalVotes[k]])), seatsToShare, opts);
      const over = pool.filter((k) => (districtSeats[k] || 0) > alloc[k]);
      if (!over.length) break;
      for (const k of over) seatsToShare -= districtSeats[k] || 0;
      pool = pool.filter((k) => !over.includes(k));
    }
    for (const k of pool) {
      const n = alloc[k] - (districtSeats[k] || 0);
      if (n > 0) levellingSeats[k] = n;
    }
    // Plassering i distrikter: høyeste kvotient (stemmer / neste divisor) / (stemmer per distriktsmandat).
    const need = { ...levellingSeats };
    const levelOpts = { method: opts.method, firstDivisor: rules.levellingFirstDivisor ?? 1 };
    const used = Object.fromEntries(election.districts.map((d) => [d, 0]));
    const cap = rules.levellingCap ?? Math.ceil(L / election.districts.length);
    const levByDistrict = Object.fromEntries(election.districts.map((d) => [d, {}]));
    let remaining = Object.values(need).reduce((a, b) => a + b, 0);
    while (remaining > 0) {
      let best = null;
      for (const d of election.districts) {
        if (used[d] >= cap) continue;
        const perSeat = totalsD[d] / base[d];
        for (const k of Object.keys(need)) {
          if (need[k] <= 0 || !votesD[d][k]) continue;
          const has = (byDistrict[d][k] || 0) + (levByDistrict[d][k] || 0);
          const q = votesD[d][k] / divisor(has, levelOpts) / perSeat;
          if (!best || q > best.q) best = { d, k, q };
        }
      }
      if (!best) break; // ingen plass igjen (kan skje i ekstreme kontrafaktiske oppsett)
      levByDistrict[best.d][best.k] = (levByDistrict[best.d][best.k] || 0) + 1;
      used[best.d] += 1;
      need[best.k] -= 1;
      remaining -= 1;
    }
    for (const d of election.districts) {
      for (const [k, n] of Object.entries(levByDistrict[d])) byDistrict[d][k] = (byDistrict[d][k] || 0) + n;
    }
  }

  for (const d of election.districts) byDistrict[d] = clean(byDistrict[d]);
  return { national: clean(sumByKey(byDistrict)), byDistrict, levellingSeats, baseSeats: base };
}

function clean(o) {
  return Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0));
}

/** Faktisk nasjonal mandatfordeling gruppert på listenøkkel (fra SSBs landstall / valgresultat.no). */
export function nationalResult(election, parties) {
  const g = {};
  for (const [code, n] of Object.entries(election.nationalResult)) {
    const k = listKey(code, parties) ?? "x92";
    g[k] = (g[k] || 0) + n;
  }
  return g;
}
