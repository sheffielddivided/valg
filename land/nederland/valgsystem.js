// Tweede Kamer: fordeling av setene på listene.
import { highestAverages } from "../../assets/js/valgmetoder.js";
import { largestRemainderSeats } from "./hare.js";

/**
 * Dagens regler (forenklet): alle 150 setene fordeles på landsbasis. Bare lister med minst én full
 * kvote (gyldige stemmer / antall seter, 0,67 %) deltar. Fulle seter etter kvoten og restsetene med
 * største gjennomsnitt gir samme resultat som d'Hondt blant listene over kvoten.
 * Listeforbindelser (lijstverbindingen, avskaffet 2017) er ikke med.
 *
 * lists: [{name, votes}], rules: { seats, method: "dhondt"|"sainte-lague"|"hare", threshold (andel, 0 = én kvote) }
 */
export function allocate(lists, valid, rules) {
  const seats = rules.seats ?? 150;
  const minShare = rules.threshold > 0 ? rules.threshold : 1 / seats;
  const ok = Object.fromEntries(lists.filter((l) => l.votes / valid >= minShare).map((l) => [l.name, l.votes]));
  if (rules.method === "hare") return largestRemainderSeats(ok, seats);
  return highestAverages(ok, seats, { method: rules.method || "dhondt", firstDivisor: 1 });
}
