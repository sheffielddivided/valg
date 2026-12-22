// Colombia-studien: valgene til Representantenes hus 2002–2026. Motoren ligger i assets/js/listevalg.js, regimehistorien og presidentvalgene i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { simulate } from "./valgsystem.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "./perioder.js";

const EKSTRA = {
  2002: "Kvote og største rest mellom enkeltlister. Partiene stilte mange lister i samme krets.",
  2006: "Første valg med én liste per parti, d'Hondt og sperregrense i kretsene.",
  2014: "Uribes nye parti Centro Democrático stilte for første gang.",
  2018: "Første valg etter fredsavtalen med FARC. Partier kunne for første gang stille felles lister.",
  2022: "Venstresiden stilte samlet som Pacto Histórico i det meste av landet.",
  2026: "Pacto Histórico stilte som ett parti. Mange andre stilte i koalisjoner som varierte mellom kretsene.",
};

startListevalg({
  data: "data/colombia.json",
  simulate,
  start: "2026",
  dark: { VEN: "#c06cc1", CD: "#a9c3e8", PC: "#3d72d0" },
  main: ["VEN", "VERDE", "PLC", "CR", "U", "PC", "CD"],
  umbrella: ["VEN", "KRI", "VERDE", "PIN"],
  cardLeft: 102,
  nameLeft: 138,
  pure: { system: "national", method: "hare", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [35, 60],
  mapTurnout: [30, 65],
  mapLocale: "es",
  mapLabel: "Kart over Colombia med departementene",
  regionLabel: "et departement",
  fixedSystems: ["ny"],
  simReset: { method: "dhondt", threshold: 0 },
  disproAnnotations: [{ x: "2006", text: "Reformen" }, { x: "2018", text: "Fredsavtalen" }],
  rulesNote: (e) => `${e.year}: ${e.seatsTotal} territoriale seter i ${e.year === 2002 ? 33 : 34} kretser. ${EKSTRA[e.year] ?? "d'Hondt mellom lister med minst halvparten av kvotienten i kretsen."}`,
  distNote: (e, rows) => `${e.year}: ${rows.filter((r) => r.n === 2).length} av ${rows.length} kretser valgte to representanter. Bogotá valgte ${Math.max(...rows.map((r) => r.n))}.`,
  nationalTierNote: () => "",
  hero: ({ A, fmt, kpi }) => {
    const a = A.get("2026");
    const partier = (y) => A.get(y).e.lists.filter((l) => l[4]).length;
    return [
      kpi("Militærstyre", `${fmt.dec1(militaeraar())} år`, "1953–1958"),
      kpi("V-Dems demokratiindeks", "0,10 → 0,68", "fra 1954 til 2025, på en skala fra 0 til 1"),
      kpi("Venstresiden 2026", `${fmt.dec1((a.e.votes.VEN / a.total) * 100)} % → ${a.e.seats.VEN}`, `av ${a.S} territoriale seter`),
      kpi("Partier med sete", `${partier("2002")} → ${partier("2010")}`, "før og etter reformen, 2002 og 2010"),
    ];
  },
});
startHistorie({
  PERIODER, KUPP, VILKAAR,
  fra: 1910,
  valg: "2026",
  blank: { fra: 1916, maks: 28, baand: { fra: "1958-08-07", til: "1974-08-07", tekst: "Den nasjonale fronten", kort: "Fronten" } },
  områder: "departementene",
  etikett: 118,
  mangler: (e) => ({ tip: ["1974", "1978", "1982", "1990"].includes(e.id) ? "Kilden har ikke tall herfra. Bogotá er regnet med i Cundinamarca." : "Kilden har ikke tall herfra", tegn: "ingen egne tall" }),
  utenKart: () => "Kildene har bare tall for hele landet før 1970.",
}).catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
