// Tsjekkia-studien: valgene til nasjonalrådet og underhuset 1990–2025. Motoren ligger i assets/js/listevalg.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { simulate } from "./valgsystem.js";

const rulesNote = (e) => {
  const y = e.year;
  if (y === 1990) return "1990: 200 seter i 8 valgkretser · Hagenbach-Bischoff-kvote i kretsene og restmandater på landsbasis · sperregrense 5 %.";
  if (y <= 1998) return `${y}: 200 seter i 8 valgkretser · Hagenbach-Bischoff-kvote i kretsene og restmandater på landsbasis · sperregrense 5 %, ${y === 1992 ? "7–10" : "7–11"} % for koalisjoner.`;
  if (y <= 2017) return `${y}: 200 seter i 14 valgkretser med d'Hondt · sperregrense 5 %, 10–20 % for koalisjoner.`;
  return `${y}: 200 seter i 14 valgkretser · Imperiali-kvote i kretsene og restmandater på landsbasis · sperregrense 5 %, 8 og 11 % for koalisjoner.`;
};

startListevalg({
  data: "data/tsjekkia.json",
  simulate,
  start: 2025,
  dark: { PIR: "#d0d0d0", PIRSTAN: "#b5b5b5", ODS: "#4a7fd6", SPR: "#8a6f6f", SPD: "#a0714a", PRIS: "#6a8bb8", MOT: "#8796a5" },
  main: ["ANO", "ODS", "CSSD", "KSCM", "PIR", "STAN", "SPD", "KDU", "TOP", "PIRSTAN", "MOT"],
  pure: { system: "national", method: "sainte-lague", threshold: 0 },
  pureLabel: "Forholdsmessig",
  pureShort: "forholdsmessig",
  turnoutDomain: [50, 100],
  mapTurnout: [45, 80],
  mapLocale: "cs",
  mapLabel: "Kart over Tsjekkia med distriktene",
  regionLabel: "et distrikt",
  disproAnnotations: [{ x: 2002, text: "d'Hondt, 14 kretser" }, { x: 2021, text: "Ny lov" }],
  rulesNote,
  nationalTierNote: (e) => `I ${e.year} ble ${Object.values(e.nat).reduce((a, b) => a + b, 0)} av setene fordelt i andre skrutinium på landsbasis. Her vises bare setene fra første skrutinium.`,
  hero: ({ A, fmt, kpi }) => {
    const list = [...A.values()];
    return [
      kpi("Gallagher-indeks, snitt 1990–2025", fmt.dec1(d3.mean(list, (a) => a.gallagher)), `fra ${fmt.dec1(d3.min(list, (a) => a.gallagher))} (2025) til ${fmt.dec1(d3.max(list, (a) => a.gallagher))} (1990)`),
      kpi("Stemmer uten sete 2021", `${fmt.dec1(A.get(2021).lost)} %`, `1990: ${fmt.dec1(A.get(1990).lost)} % · 2025: ${fmt.dec1(A.get(2025).lost)} %`),
      kpi("ANO 2017", "78 av 200", "med 29,6 % av stemmene og d'Hondt i 14 kretser"),
      kpi("Valgdeltakelse 2025", `${fmt.dec1(A.get(2025).e.turnout)} %`, "den høyeste siden 1998 · 96,8 % i 1990"),
    ];
  },
});
