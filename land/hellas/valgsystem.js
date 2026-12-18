// Hellas' valgordninger 1974–2023 på landsnivå, og tenkte alternativer.
// Listene: [nøkkel, navn, gruppe, stemmer, seter].
// Før 2007 ble setene fordelt i flere trinn i valgkretsene og større regioner. Det kan ikke gjenskapes fra landstallene,
// så de faktiske setene brukes for de valgene. Fra 2007 er fordelingen nasjonal og gjenskapes eksakt.
import { allocate, sum, nonzero } from "../../assets/js/listesystem.js";

export function rulesFor(id) {
  const y = parseInt(id, 10);
  if (y < 2007) return { fixed: true };
  if (y <= 2009) return { threshold: 0.03, bonus: () => 40 };
  if (id === "2023a") return { threshold: 0.03, bonus: () => 0 };
  if (id === "2023b") return { threshold: 0.03, bonus: slidingBonus };
  return { threshold: 0.03, bonus: () => 50 };
}

/** Bonusen fra 2023: 20 seter ved 25 %, ett sete mer per halve prosentpoeng, høyst 50 ved 40 %. */
export function slidingBonus(share) {
  if (share < 0.25) return 0;
  return Math.min(50, 20 + Math.floor(Math.round((share - 0.25) * 10000) / 50));
}

export const BONUS = {
  none: { label: "Ingen bonus", f: () => 0 },
  b40: { label: "40 seter (2007–2009)", f: () => 40 },
  b50: { label: "50 seter (2012–2019)", f: () => 50 },
  sliding: { label: "20–50 seter etter oppslutning (2023)", f: slidingBonus },
};

const listVotes = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[3]]));

/**
 * rules.system: "actual" (reglene det året), "national" (ingen bonus) eller en nøkkel i BONUS (bonusen pluss resten
 * fordelt forholdsmessig). Metode og sperregrense gjelder hele landet, slik som i Hellas fra 2007.
 */
export function simulate(e, byDistrict, rules) {
  const total = e.seatsTotal;
  const votes = listVotes(e);
  const tot = sum(votes);
  if (rules.system === "actual") {
    const r = rulesFor(e.id);
    if (r.fixed) return Object.fromEntries(e.lists.filter((l) => l[4]).map((l) => [l[0], l[4]]));
    return withBonus(votes, tot, total, r.threshold, r.bonus, "hare");
  }
  return withBonus(votes, tot, total, rules.threshold, (BONUS[rules.system] ?? BONUS.none).f, rules.method);
}

function withBonus(votes, tot, total, threshold, bonusOf, method) {
  const ok = Object.fromEntries(Object.entries(votes).filter(([, v]) => v / tot >= threshold));
  const first = Object.keys(ok).sort((a, b) => ok[b] - ok[a])[0];
  const bonus = first ? bonusOf(votes[first] / tot) : 0;
  const out = allocate(ok, total - bonus, method);
  if (bonus) out[first] = (out[first] || 0) + bonus;
  return nonzero(out);
}
