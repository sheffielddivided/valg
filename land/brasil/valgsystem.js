// Brasils valgordning for Deputertkammeret 1998–2026, og tenkte alternativer.
// Kretsene: {v: stemmer per partinummer, s: seter, el: manntall, k: {parti: felles liste}, p: {parti: personstemmene til de sterkeste kandidatene}}.
import { allocate, add, sum, nonzero } from "../../assets/js/listesystem.js";

/** Kvoten (quociente eleitoral): gyldige stemmer delt på seter, der brøker over en halv rundes opp. */
export const kvote = (d, seter) => { const q = sum(d.v) / seter; return q - Math.floor(q) > 0.5 ? Math.ceil(q) : Math.floor(q); };

/** Listene i delstaten: partier i samme koalisjon eller føderasjon regnes sammen. */
export function lister(d, felles = true) {
  const ut = {};
  for (const [p, v] of Object.entries(d.v)) {
    const l = felles && d.k?.[p] ? `k${d.k[p]}` : `p${p}`;
    const q = (ut[l] ??= { v: 0, partier: [], kand: [] });
    q.v += v;
    q.partier.push(p);
    for (const n of d.p?.[p] ?? []) q.kand.push([n, p]);
  }
  for (const q of Object.values(ut)) q.kand.sort((a, b) => b[0] - a[0]);
  return ut;
}

/** Åpne lister: setene går til kandidatene med flest personstemmer, uansett hvilket parti i koalisjonen de tilhører. */
function tilPartier(q, n, v) {
  const ut = {};
  for (const [, p] of q.kand.slice(0, n)) ut[p] = (ut[p] || 0) + 1;
  const rest = n - sum(ut);
  if (rest > 0) add(ut, q.partier.length === 1 ? { [q.partier[0]]: rest } : allocate(Object.fromEntries(q.partier.map((p) => [p, v[p]])), rest, "dhondt"));
  return ut;
}

/**
 * Reglene slik de var det året, i én delstat. Først ett sete per hele kvote, så høyeste gjennomsnitt (d'Hondt).
 * Til 2014 deltok bare lister som hadde nådd kvoten. I 2018 deltok alle, men kandidaten måtte ha 10 prosent av kvoten.
 * Fra 2022 kreves 80 prosent av kvoten for listen og 20 prosent for kandidaten i restfordelingen, og de siste setene er åpne for alle.
 */
export function delstat(y, d, seter, felles = true) {
  const L = lister(d, felles);
  const ids = Object.keys(L);
  const q = kvote(d, seter);
  const over = (l, andel) => L[l].kand.filter(([n]) => n >= andel * q).length;
  const s = Object.fromEntries(ids.map((l) => [l, Math.floor(L[l].v / q)]));
  if (y >= 2018) for (const l of ids) s[l] = Math.min(s[l], over(l, 0.1));
  let igjen = seter - sum(s);
  const fordel = (kan) => {
    while (igjen > 0) {
      const mulige = ids.filter((l) => kan(l));
      if (!mulige.length) return;
      const l = mulige.reduce((a, b) => (L[b].v / (s[b] + 1) > L[a].v / (s[a] + 1) ? b : a));
      s[l]++;
      igjen--;
    }
  };
  if (y <= 2014) fordel((l) => L[l].v >= q);
  else if (y === 2018) fordel((l) => s[l] < over(l, 0.1));
  else fordel((l) => L[l].v >= 0.8 * q && s[l] < over(l, 0.2));
  fordel(() => true);
  const ut = {};
  for (const l of ids) add(ut, tilPartier(L[l], s[l], d.v));
  return ut;
}

/** Setene fordelt på delstatene etter manntallet (Hare), uten grensene på 8 og 70. Minst ett til hver. */
export function etterManntall(byDistrict, seter) {
  const ids = Object.keys(byDistrict);
  const ekstra = allocate(Object.fromEntries(ids.map((c) => [c, byDistrict[c].el])), seter - ids.length, "hare");
  return Object.fromEntries(ids.map((c) => [c, 1 + (ekstra[c] || 0)]));
}

/**
 * Seter per parti.
 * rules.system: "actual" (reglene det året), "alone" (de samme reglene, men uten koalisjoner og føderasjoner), "roll" (årets regler, setene etter manntall),
 * "district" (delstatene med valgt metode og sperregrense, felles lister beholdes), "national" (hele landet som én krets, partiene hver for seg).
 */
export function simulate(e, byDistrict, rules) {
  if (rules.system === "national") {
    const v = {};
    for (const d of Object.values(byDistrict)) add(v, d.v);
    const T = sum(v);
    return nonzero(allocate(Object.fromEntries(Object.entries(v).filter(([, n]) => n >= rules.threshold * T)), e.seatsTotal, rules.method));
  }
  const seter = rules.system === "roll" ? etterManntall(byDistrict, e.seatsTotal) : null;
  const ut = {};
  for (const [c, d] of Object.entries(byDistrict)) {
    const n = seter ? seter[c] : sum(d.s);
    if (rules.system !== "district") { add(ut, delstat(e.year, d, n, rules.system !== "alone")); continue; }
    const L = lister(d);
    const T = sum(d.v);
    let v = Object.fromEntries(Object.entries(L).filter(([, q]) => q.v >= rules.threshold * T).map(([l, q]) => [l, q.v]));
    // Når ingen liste når grensen, gjelder den ikke (kan bare skje med høye grenser i simulatoren).
    if (!Object.keys(v).length) v = Object.fromEntries(Object.entries(L).map(([l, q]) => [l, q.v]));
    for (const [l, m] of Object.entries(allocate(v, n, rules.method))) add(ut, tilPartier(L[l], m, d.v));
  }
  return nonzero(ut);
}
