// Polen-studien: Sejm-valgene 1991–2023. Motoren ligger i assets/js/listevalg.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { simulate } from "./valgsystem.js";

const RULES = {
  1991: "1991: 391 seter i 37 valgkretser med Hare-Niemeyer og 69 fra landslister med modifisert Sainte-Laguë · ingen sperregrense i kretsene.",
  1993: "1993: 391 seter i 52 valgkretser med d'Hondt og 69 fra landslister (lister over 7 %) · sperregrense 5 % for partier og 8 % for koalisjoner.",
  1997: "1997: 391 seter i 52 valgkretser med d'Hondt og 69 fra landslister (lister over 7 %) · sperregrense 5 % for partier og 8 % for koalisjoner.",
  2001: "2001: 460 seter i 41 valgkretser med modifisert Sainte-Laguë (første divisor 1,4) · sperregrense 5 % og 8 % for koalisjoner.",
};

startListevalg({
  data: "data/polen.json",
  simulate,
  start: 2023,
  dark: { PIS: "#5b74c9", KON: "#4f78b8", KUK: "#d0d0d0", AWS: "#8f63bd", PC: "#6c8bd0" },
  main: ["PIS", "KO", "SLD", "PSL", "TD", "KON", "SO", "N", "KUK", "LPR"],
  pure: { system: "national", method: "sainte-lague", threshold: 0 },
  pureLabel: "Forholdsmessig",
  pureShort: "forholdsmessig",
  turnoutDomain: [30, 80],
  mapTurnout: [35, 85],
  mapLocale: "pl",
  mapLabel: "Kart over Polen med powiatene",
  regionLabel: "en powiat",
  disproAnnotations: [{ x: 1993, text: "Sperregrense" }, { x: 2005, text: "d'Hondt, 41 kretser" }],
  rulesNote: (e) => RULES[e.year] ?? `${e.year}: 460 seter i 41 valgkretser med d'Hondt · sperregrense 5 % for partier og 8 % for koalisjoner, ingen for nasjonale minoriteter.`,
  nationalTierNote: (e) => `I ${e.year} kom ${Object.values(e.nat).reduce((a, b) => a + b, 0)} av setene fra landslistene. Her vises bare kretsmandatene.`,
  hero: ({ A, fmt, kpi }) => {
    const list = [...A.values()];
    return [
      kpi("Gallagher-indeks, snitt 1991–2023", fmt.dec1(d3.mean(list, (a) => a.gallagher)), `fra ${fmt.dec1(d3.min(list, (a) => a.gallagher))} (2007) til ${fmt.dec1(d3.max(list, (a) => a.gallagher))} (1993)`),
      kpi("Stemmer uten sete 1993", `${fmt.dec1(A.get(1993).lost)} %`, `2015: ${fmt.dec1(A.get(2015).lost)} % · 2019: ${fmt.dec1(A.get(2019).lost)} %`),
      kpi("Rent flertall", "235 av 460", "PiS i 2015 og 2019, med 37,6 og 43,6 % av stemmene"),
      kpi("Valgdeltakelse 2023", `${fmt.dec1(A.get(2023).e.turnout)} %`, "den høyeste siden 1989 · 40,6 % i 2005"),
    ];
  },
});
