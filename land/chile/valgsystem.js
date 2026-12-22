// Chiles valgordning for Deputertkammeret 1989–2025, og tenkte alternativer.
// Listene: [nøkkel, navn, gruppe, stemmer, seter]. En liste er en pakt, et parti utenfor paktene eller én uavhengig kandidat.
// Kretsene: {v: stemmer, s: seter}, a1–a60 til 2013 og b1–b28 fra 2017.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

/** Reformen i 2015 slo de 60 tomannskretsene hele sammen til 28 større. Her: ny krets → gamle kretser. */
export const NYE = {
  b1: [1], b2: [2], b3: [3, 4], b4: [5, 6], b5: [7, 8, 9], b6: [10, 11, 12], b7: [13, 14, 15], b8: [16, 20], b9: [17, 18, 19], b10: [21, 22, 25], b11: [23, 24], b12: [26, 29], b13: [27, 28], b14: [30, 31],
  b15: [32, 33], b16: [34, 35], b17: [36, 37, 38], b18: [39, 40], b19: [41, 42], b20: [43, 44, 45], b21: [46, 47], b22: [48, 49], b23: [50, 51, 52], b24: [53, 54], b25: [55, 56], b26: [57, 58], b27: [59], b28: [60],
};
/** Setene i de nye kretsene, 155 til sammen. */
export const SETER = { b1: 3, b2: 3, b3: 5, b4: 5, b5: 7, b6: 8, b7: 8, b8: 8, b9: 7, b10: 8, b11: 6, b12: 7, b13: 5, b14: 6, b15: 5, b16: 4, b17: 7, b18: 4, b19: 5, b20: 8, b21: 5, b22: 4, b23: 7, b24: 5, b25: 4, b26: 5, b27: 3, b28: 3 };

/** Binominalregelen: største liste får begge setene bare med minst dobbelt så mange stemmer som nummer to. Det er det samme som d'Hondt med to seter. */
export function binominal(v) {
  const [a, b] = Object.entries(v).sort((p, q) => q[1] - p[1]);
  return !b || a[1] > 2 * b[1] ? { [a[0]]: 2 } : { [a[0]]: 1, [b[0]]: 1 };
}

/** Fordelingen i én krets. En uavhengig kandidat (nøkkel u-…) er alene på listen og kan bare ta ett sete; resten går til de andre. */
export function fordel(v, n, metode) {
  const s = allocate(v, n, metode);
  const enslige = Object.keys(s).filter((k) => k.startsWith("u-") && s[k] > 1);
  if (!enslige.length) return s;
  const resten = Object.fromEntries(Object.entries(v).filter(([k]) => !enslige.includes(k)));
  return { ...fordel(resten, n - enslige.length, metode), ...Object.fromEntries(enslige.map((k) => [k, 1])) };
}

/** Stemmene fra de 60 gamle kretsene lagt sammen til de 28 nye, med kammerets størrelse det året (120) fordelt i samme forhold som i 2017. */
export function reform(byDistrict, seter) {
  const n = allocate(SETER, seter, "sainte-lague");
  return Object.fromEntries(Object.entries(NYE).map(([b, gamle]) => {
    const v = {};
    for (const a of gamle) add(v, byDistrict[`a${a}`].v);
    return [b, { v, n: n[b] }];
  }));
}

/**
 * Seter per liste.
 * rules.system: "actual" (d'Hondt i kretsene det året), "reform" (valgene til 2013 med de 28 kretsene fra reformen, ellers som i valget),
 * "district" (kretsene med valgt metode og sperregrense), "national" (hele landet som én krets).
 */
export function simulate(e, byDistrict, rules) {
  if (rules.system === "national") {
    const v = {};
    for (const d of Object.values(byDistrict)) add(v, d.v);
    const T = sum(v);
    return nonzero(allocate(Object.fromEntries(Object.entries(v).filter(([, n]) => n >= rules.threshold * T)), e.seatsTotal, rules.method));
  }
  const fast = rules.system !== "district";
  const kretser = rules.system === "reform" && e.year < 2017 ? Object.values(reform(byDistrict, e.seatsTotal)) : Object.values(byDistrict).map((d) => ({ v: d.v, n: sum(d.s) }));
  const ut = {};
  for (const { v: alle, n } of kretser) {
    const T = sum(alle);
    let v = fast ? alle : Object.fromEntries(Object.entries(alle).filter(([, x]) => x >= rules.threshold * T));
    // Når ingen liste når grensen, gjelder den ikke (kan bare skje med høye grenser i simulatoren).
    if (!Object.keys(v).length) v = alle;
    add(ut, fordel(v, n, fast ? "dhondt" : rules.method));
  }
  return nonzero(ut);
}
