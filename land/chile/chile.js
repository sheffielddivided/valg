// Chile-studien: valgene til Deputertkammeret 1989–2025. Motoren ligger i assets/js/listevalg.js, regimehistorien og presidentvalgene i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { simulate } from "./valgsystem.js";
import { PERIODER, KUPP, VILKAAR, militaeraar } from "./perioder.js";

const EKSTRA = {
  1989: "Første valg etter diktaturet, holdt mens Pinochet ennå var president.",
  1997: "Nesten hver femte velger stemte blankt eller ugyldig.",
  2009: "Kommunistpartiet kom inn for første gang siden 1973, etter en avtale med Concertación.",
  2013: "Siste valg med tomannskretser og det første med frivillig stemmegivning.",
  2017: "Første valg med de nye kretsene.",
  2021: "Holdt samtidig med arbeidet i grunnlovsforsamlingen.",
  2025: "Stemmeplikten var tilbake, og deltakelsen steg med nesten 40 prosentpoeng.",
};
const PARTIER = ["PC", "Frente Amplio-partiene", "PS", "PPD", "Radikale", "PDC", "PDG", "RN", "Evópoli", "UDI", "Republikanerne", "PNL", "Andre og uavhengige"];

function partitabell(D) {
  const aar = Object.keys(D.partiseter);
  document.getElementById("parti-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th>${aar.map((y) => `<th>${y}</th>`).join("")}</tr></thead><tbody>${PARTIER.map((p) => `<tr><td>${p}</td>${aar.map((y) => `<td>${D.partiseter[y][p] ?? "–"}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

startListevalg({
  data: "data/chile.json",
  simulate,
  mapObject: (y) => (y < 2017 ? "k60" : "k28"),
  start: "2025",
  dark: { REP: "#8088c9", VEN: "#d06a6b" },
  main: ["VEN", "FA", "KONS", "GR", "PDG", "HOY", "REP"],
  umbrella: ["VEN", "GR"],
  cardLeft: 102,
  nameLeft: 138,
  pure: { system: "national", method: "hare", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [40, 100],
  mapTurnout: [70, 95],
  mapLocale: "es",
  mapLabel: "Kart over Chile med valgkretsene, delt i nord, midten og sør",
  regionLabel: "en krets",
  fixedSystems: ["reform"],
  simReset: { method: "dhondt", threshold: 0 },
  disproAnnotations: [{ x: "2017", text: "Ny valgordning" }],
  rulesNote: (e) => `${e.year}: ${e.year < 2017 ? "120 seter i 60 kretser med to seter hver. Største liste fikk begge bare med minst dobbelt så mange stemmer som nummer to." : "155 seter i 28 kretser med tre til åtte seter. d'Hondt i hver krets, uten sperregrense."} ${EKSTRA[e.year] ?? ""}`,
  distNote: (e, rows) => {
    if (e.year >= 2017) { const n = rows.filter((r) => r.n <= 5).length; return `${e.year}: ${n} av ${rows.length} kretser valgte tre til fem deputerte.`; }
    return `${e.year}: alle kretsene valgte to deputerte.`;
  },
  nationalTierNote: () => "",
  hero: ({ A, D, fmt, kpi }) => {
    partitabell(D);
    const a = A.get("2025");
    const per = (k) => { const d = D.byDistrict["2025"][k]; return d.el / Object.values(d.s).reduce((x, y) => x + y, 0); };
    return [
      kpi("Militærstyre 1924–1990", `${fmt.dec1(militaeraar())} år`, "16,5 av dem under Pinochet"),
      kpi("V-Dems demokratiindeks", "0,07 → 0,72", "fra 1974 til 1990, på en skala fra 0 til 1"),
      kpi("Unidad por Chile 2025", `${fmt.dec1((a.e.votes.KONS / a.total) * 100)} % → ${a.e.seats.KONS}`, `av ${a.S} seter · ${fmt.dec1((a.e.seats.KONS / a.S) * 100)} % av setene`),
      kpi("Velgere per sete", `${fmt.int(per("b8") / 1000)}k mot ${fmt.int(per("b27") / 1000)}k`, "krets 8 i Santiago og Aysén, 2025"),
    ];
  },
});
startHistorie({
  PERIODER, KUPP, VILKAAR,
  fra: 1910,
  valg: "2025",
  blank: { fra: 1924, maks: 22, baand: { fra: "1973-09-11", til: "1989-12-14", tekst: "Ingen valg med partier", kort: "Diktatur" } },
  områder: "provinsene eller regionene",
  etikett: 128,
  utenKart: () => "Kildene har bare tall for hele landet for dette valget.",
}).catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
