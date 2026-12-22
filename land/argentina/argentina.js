// Argentina-studien: valgene til Deputertkammeret 1983–2025. Motoren ligger i assets/js/listevalg.js, regimehistorien og presidentvalgene i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { simulate } from "./valgsystem.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "./perioder.js";

const EKSTRA = {
  1983: "Hele kammeret ble valgt på nytt etter diktaturet.",
  1987: "Ildlandet, som da var territorium, hadde ikke valg dette året.",
  1993: "I Buenos Aires-provinsen stemmer ikke setene i kilden med stemmetallene; se metoden.",
  2001: "Nesten hver fjerde velger stemte blankt eller ugyldig, to måneder før regjeringen falt.",
  2011: "Første valg med obligatoriske primærvalg (PASO). Bare lister med minst 1,5 prosent der kom videre.",
  2013: "Første valg med stemmerett for 16- og 17-åringer.",
  2019: "Første valg der listene måtte veksle mellom kvinner og menn.",
  2025: "Primærvalgene var satt til side, og felles stemmeseddel ble brukt nasjonalt for første gang.",
};

startListevalg({
  data: "data/argentina.json",
  simulate,
  start: "2025",
  dark: { PJD: "#4f86c0", VEN: "#d4574d", LLA: "#9a76cf", ALI: "#b65b86" },
  main: ["PJ", "UCR", "PRO", "LLA", "SEN", "PJD", "PROV", "ALI", "HOY", "VEN"],
  umbrella: ["VEN", "SEN", "PJD", "PROV", "HOY"],
  noMajority: true,
  cardLeft: 102,
  nameLeft: 138,
  pure: { system: "national", method: "hare", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [60, 90],
  mapTurnout: [60, 90],
  mapLocale: "es",
  mapLabel: "Kart over Argentina med provinsene",
  regionLabel: "en provins",
  simReset: { method: "dhondt", threshold: 3 },
  disproAnnotations: [{ x: "2001", text: "Krisen" }, { x: "2011", text: "Primærvalg" }, { x: "2025", text: "Milei" }],
  rulesNote: (e) => `${e.year}: ${e.seatsTotal} av ${e.year < 1991 ? 254 : 257} seter på valg i ${e.year === 1987 ? 23 : 24} valgkretser. d'Hondt i hver krets, bare lister med stemmer fra minst 3 prosent av manntallet i kretsen. ${EKSTRA[e.year] ?? ""}`,
  distNote: (e, rows) => {
    const n = rows.map((r) => r.n).sort((a, b) => a - b);
    return `${e.year}: ${rows.filter((r) => r.n <= 3).length} av ${rows.length} kretser valgte to eller tre deputerte. Buenos Aires-provinsen valgte ${n.at(-1)}.`;
  },
  nationalTierNote: () => "",
  hero: ({ A, D, fmt, kpi, sum }) => {
    const a = A.get("2025");
    const per = (p) => D.byDistrict["2025"][p].el / (sum(D.byDistrict["2025"][p].s) + sum(D.byDistrict["2023"][p].s));
    return [
      kpi("Militærkupp 1930–1976", "6", `om lag ${fmt.int(militaeraar())} år med militærstyre`),
      kpi("V-Dems demokratiindeks", "0,07 → 0,83", "fra 1978 til 1984, på en skala fra 0 til 1"),
      kpi("La Libertad Avanza 2025", `${fmt.dec1((a.e.votes.LLA / a.total) * 100)} % → ${a.e.seats.LLA}`, `av ${a.S} seter på valg · ${fmt.dec1((a.e.seats.LLA / a.S) * 100)} % av setene`),
      kpi("Velgere per sete", `${fmt.int(per("06") / 1000)}k mot ${fmt.int(per("94") / 1000)}k`, "Buenos Aires-provinsen og Ildlandet, 2025"),
    ];
  },
});
startHistorie({
  PERIODER, KUPP, VILKAAR,
  fra: 1910,
  valg: "2023",
  blank: { fra: 1914, maks: 28, baand: { fra: "1955-09-23", til: "1973-03-11", tekst: "Peronismen forbudt", kort: "Perón forbudt" } },
  // To dissidentperonister vant provinser i 2003 og trenger hver sin farge.
  kfarge: (e, c) => (e.id === "2003" && c.k === "rodriguez-saa" ? "#2f8f8b" : null),
  mangler: (e) => (e.date < "1951" ? { tip: "Nasjonalterritorium uten stemmerett i nasjonale valg", tegn: "uten stemmerett" } : { tip: "Stemte sammen med Buenos Aires by", tegn: "stemte med hovedstaden" }),
}).catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
