// Brasil-studien: valgene til Deputertkammeret 1998–2026. Motoren ligger i assets/js/listevalg.js, regimehistorien og presidentvalgene i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { simulate } from "./valgsystem.js";
import { PERIODER, KUPP, VILKAAR } from "./perioder.js";

const REGLER = (y) => (y <= 2014 ? "Bare lister som nådde kvoten, fikk seter. Koalisjoner var tillatt." : y === 2018 ? "Alle lister deltok i restfordelingen, men kandidaten måtte ha 10 prosent av kvoten. Siste valg med koalisjoner." : "Koalisjoner var forbudt, føderasjoner tillatt. I restfordelingen måtte listen ha 80 prosent av kvoten og kandidaten 20.");

startListevalg({
  data: "data/brasil.json",
  simulate,
  start: "2026",
  dark: { PL: "#6f8fd0", PCDOB: "#cf6156", REP: "#c3a3e6", PT: "#e25a52" },
  main: ["PT", "PSB", "PDT", "MDB", "PSDB", "PSD", "PP", "REP", "DEM", "PSL", "PL"],
  umbrella: [],
  cardLeft: 102,
  nameLeft: 138,
  pure: { system: "national", method: "hare", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [70, 90],
  mapTurnout: [70, 90],
  mapLocale: "pt",
  mapLabel: "Kart over Brasil med delstatene",
  regionLabel: "en delstat",
  fixedSystems: ["alone", "roll"],
  simReset: { method: "dhondt", threshold: 0 },
  disproAnnotations: [{ x: "2018", text: "Bolsonaro" }, { x: "2022", text: "Uten koalisjoner" }],
  rulesNote: (e) => `${e.year}: 513 seter i 27 delstater. Kvote og deretter største gjennomsnitt i hver delstat. ${REGLER(e.year)}`,
  distNote: (e, rows) => `${e.year}: ${rows.filter((r) => r.n === 8).length} av ${rows.length} delstater valgte åtte deputerte, det minste antallet. São Paulo valgte ${Math.max(...rows.map((r) => r.n))}.`,
  nationalTierNote: () => "",
  hero: ({ A, D, fmt, kpi }) => {
    const a = A.get("2026");
    const per = (k) => { const d = D.byDistrict["2026"][k]; return d.el / Object.values(d.s).reduce((x, y) => x + y, 0); };
    const partier = (y) => A.get(y).e.lists.filter((l) => l[4]).length;
    return [
      kpi("Uten direkte presidentvalg", "29 år", "fra 1960 til 1989"),
      kpi("V-Dems demokratiindeks", "0,18 → 0,81", "fra 1970 til 1990, på en skala fra 0 til 1"),
      kpi("Partier med sete", `${partier("2018")} → ${partier("2026")}`, "2018 og 2026"),
      kpi("Velgere per sete", `${fmt.int(per("SP") / 1000)}k mot ${fmt.int(per("RR") / 1000)}k`, `São Paulo og Roraima, 2026 · ${a.S} seter i alt`),
    ];
  },
});
startHistorie({
  PERIODER, KUPP, VILKAAR,
  fra: 1889,
  valg: "2026",
  blank: { fra: 1943, maks: 46, baand: { fra: "1964-04-01", til: "1985-03-15", tekst: "Militærdiktaturet", kort: "Diktatur" } },
  områder: "delstatene",
  etikett: 118,
  typenavn: { militær: "Makten tatt ved kupp" },
  kupphode: { avsatt: "Avsatt statsoverhode", valg: "Til neste direkte presidentvalg" },
  utenKart: () => "Kildene har bare tall for hele landet før 1989.",
}).catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
