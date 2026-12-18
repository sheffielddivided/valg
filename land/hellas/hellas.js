// Hellas-studien: valgene til parlamentet (Vouli) 1974–2023. Motoren ligger i assets/js/listevalg.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { simulate } from "./valgsystem.js";

const rulesNote = (e) => {
  const y = e.year;
  const id = e.id;
  if (y <= 1981) return `${y}: forsterket forholdsvalg. 288 seter i 56 valgkretser og 12 på landslisten (Epikrateias). Kvote i kretsene; i andre fordeling av restmandatene var bare partier med minst 17 prosent i hele landet med.`;
  if (y === 1985) return "1985: forsterket forholdsvalg uten sperregrense, men fordelingen av restmandatene favoriserte fortsatt det største partiet.";
  if (y <= 1990) return `${e.label ?? y}: nesten rent forholdsvalg. Kvote (stemmer / (seter + 1)) i de 56 kretsene, restmandatene i 13 regioner, uten sperregrense.`;
  if (y <= 2004) return `${y}: forsterket forholdsvalg med sperregrense på 3 prosent. 288 seter i 56 valgkretser og 12 på landslisten.`;
  if (y <= 2009) return `${y}: 260 seter fordelt forholdsmessig (Hare, største brøk) mellom partier over 3 prosent, og 40 bonusseter til det største partiet.`;
  if (id === "2023a") return "Mai 2023: alle 300 setene fordelt forholdsmessig (Hare, største brøk) mellom partier over 3 prosent, uten bonus (loven fra 2016).";
  if (id === "2023b") return "Juni 2023: glidende bonus til det største partiet: 20 seter ved 25 prosent, ett sete til per halve prosentpoeng, høyst 50 ved 40 prosent. Resten fordelt forholdsmessig over 3 prosent.";
  return `${e.label ?? y}: 250 seter fordelt forholdsmessig (Hare, største brøk) mellom partier over 3 prosent, og 50 bonusseter til det største partiet.`;
};

startListevalg({
  data: "data/hellas.json",
  simulate,
  start: "2023b",
  dark: { XA: "#9aa0a6", LAOS: "#5b7fb5", ND: "#4a86d6", EP: "#8f80b8" },
  main: ["ND", "SYN", "PASOK", "KKE", "EK", "XA", "EL", "ANEL", "LAOS", "POTAMI", "SPART", "NIKI", "PE", "MERA", "DIKKI", "POLAN", "EP"],
  pure: { system: "national", method: "hare", threshold: 0.03 },
  pureLabel: "Uten bonus",
  pureShort: "uten bonus",
  turnoutDomain: [50, 90],
  mapTurnout: [50, 80],
  mapShares: true,
  mapLocale: "nb",
  mapLabel: "Kart over Hellas med valgkretsene",
  regionLabel: "en valgkrets",
  simReset: { method: "hare", threshold: 3 },
  disproAnnotations: [{ x: "2007", text: "Bonusseter" }, { x: "2023a", text: "Uten bonus" }],
  rulesNote,
  distNote: (e, rows) => {
    const c = rows.length;
    const s = rows.reduce((a, r) => a + r.n, 0);
    return `${e.label ?? e.year}: tall for ${c} av ${e.year >= 2019 ? 59 : 56} valgkretser med ${s} av de 288 kretssetene. De andre mangler i kildene eller har seter til partier utenfor de fem største. Blant dem er flere store kretser i Athen-området.`;
  },
  nationalTierNote: () => "",
  hero: ({ A, fmt, kpi }) => {
    const list = [...A.values()];
    const g = (id) => A.get(id);
    return [
      kpi("Nea Dimokratia 2019", `${fmt.dec1((g("2019").e.votes.ND / g("2019").total) * 100)} % → 158`, "seter av 300 med 50 bonusseter · uten bonus 130"),
      kpi("Mai og juni 2023", "146 → 158", "ND-seter med samme oppslutning, 40,8 og 40,6 %, uten og med bonus"),
      kpi("Gallagher-indeks, snitt 1974–2023", fmt.dec1(d3.mean(list, (a) => a.gallagher)), `fra ${fmt.dec1(d3.min(list, (a) => a.gallagher))} (nov. 1989) til ${fmt.dec1(d3.max(list, (a) => a.gallagher))} (1974)`),
      kpi("Valgdeltakelse juni 2023", `${fmt.dec1(g("2023b").e.turnout)} %`, `den laveste i perioden · ${fmt.dec1(g("1981").e.turnout)} % i 1981`),
    ];
  },
});
