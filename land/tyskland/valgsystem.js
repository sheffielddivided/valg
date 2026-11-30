// Bundestagsvalg: fordeling etter reglene fra 2025 og kontrafaktiske varianter.
import { highestAverages } from "../../assets/js/valgmetoder.js";

/**
 * Regler fra valgreformen 2023 (brukt første gang 2025): 630 mandater fordeles på landsbasis
 * med Sainte-Laguë/Schepers mellom partier med minst 5 % av annenstemmene eller minst tre
 * kretsmandater (Grundmandatsklausel). SSW er unntatt sperregrensen som mindretallsparti.
 * Det gis ingen overheng: kretsvinnere som ikke er dekket av annenstemmene, får ikke mandat.
 *
 * rules: { seats, threshold (0–1), basicMandates (antall kretsseire som erstatter sperregrensen,
 *          0 = av), minorityExempt, method }
 */
export function simulate(e, rules) {
  const v = e.votes2;
  const total = e.valid2;
  const ok = Object.fromEntries(Object.entries(v).filter(([k, n]) => {
    if (k === "andre") return false;
    if (rules.minorityExempt && k === "SSW") return true;
    if (n / total >= rules.threshold) return true;
    return rules.basicMandates > 0 && (e.seatsWk[k] || 0) >= rules.basicMandates;
  }));
  const seats = highestAverages(ok, rules.seats, { method: rules.method || "sainte-lague", firstDivisor: 1 });
  return Object.fromEntries(Object.entries(seats).filter(([, n]) => n > 0));
}

export const RULES_2025 = { seats: 630, threshold: 0.05, basicMandates: 3, minorityExempt: true, method: "sainte-lague" };
