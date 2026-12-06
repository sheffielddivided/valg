// Knesset: fordeling av de 120 setene på listene. Hele landet er én valgkrets.
import { highestAverages } from "../../assets/js/valgmetoder.js";
import { largestRemainderSeats } from "../nederland/hare.js";

/**
 * Lister med minst `threshold` prosent av de gyldige stemmene deltar. Bader-Ofer-metoden (fra 1973)
 * gir samme resultat som d'Hondt; 1951–1969 ble største brøk (Hare) brukt, 1949 d'Hondt.
 * Restmandatavtaler (heskem odafim), der to lister regnes som én i fordelingen av de siste setene,
 * er ikke med. De forklarer de fleste avvikene på ett eller to seter.
 *
 * lists: [{id, stemmer}], rules: { seats = 120, threshold (prosent), method: "dhondt"|"sainte-lague"|"hare" }
 */
export function allocate(lists, rules = {}) {
  const seats = rules.seats ?? 120;
  const valid = lists.reduce((a, l) => a + l.stemmer, 0);
  const min = Math.max((rules.threshold ?? 0) / 100, 0);
  const ok = Object.fromEntries(lists.filter((l) => l.stemmer > 0 && l.stemmer / valid >= min).map((l) => [l.id, l.stemmer]));
  if (rules.method === "hare") return largestRemainderSeats(ok, seats);
  return highestAverages(ok, seats, { method: rules.method || "dhondt", firstDivisor: 1 });
}

/** Reglene som gjaldt ved valget. */
export const historicRules = (e) => ({ seats: 120, threshold: e.regler.sperregrense, method: e.regler.metode });

/** Andel av de gyldige stemmene som gikk til lister uten sete (i prosent). */
export function wasted(e) {
  return (e.lister.filter((l) => !l.seter).reduce((a, l) => a + l.stemmer, 0) / e.gyldige) * 100;
}

/** Stemmer og seter per partifamilie. */
export function byFamily(e, seats = null) {
  const out = {};
  for (const l of e.lister) {
    const f = (out[l.familie] ??= { stemmer: 0, seter: 0 });
    f.stemmer += l.stemmer;
    f.seter += seats ? seats[l.id] || 0 : l.seter;
  }
  return out;
}
