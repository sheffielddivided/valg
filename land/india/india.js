// India-studien: valgene til Lok Sabha 1951–2024. Motoren ligger i assets/js/listevalg.js, valgkretsdelen i assets/js/flertall.js og tidslinjen i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { flertallskretser } from "../../assets/js/flertall.js";
import { simulate } from "./valgsystem.js";
import { PERIODER, VENDEPUNKT } from "./perioder.js";

const EKSTRA = {
  1952: "489 seter i 401 kretser. 86 kretser valgte to medlemmer og én valgte tre, for å sikre plass til kasteløse og stammefolk. Velgerne der hadde flere stemmer.",
  1957: "494 seter i 403 kretser, 91 av dem med to medlemmer. Velgerne der hadde to stemmer.",
  1962: "Første valg med bare enmannskretser.",
  1967: "Siste valg som ble holdt samtidig med valgene i delstatene.",
  1971: "Kongresspartiet var splittet. Tallene er for Indira Gandhis fløy. Den andre, INC(O), er ført under Janata.",
  1977: "Holdt under unntakstilstanden. Janata samlet fire opposisjonspartier.",
  1980: "Janata var splittet i to.",
  1984: "Med valgene i Assam og Punjab, som ble utsatt til 1985.",
  1989: "Første valg med stemmerett fra 18 år. Assam stemte ikke.",
  1991: "Med Punjab, som stemte i 1992. Jammu og Kashmir stemte ikke, og valget ble ikke gjennomført i tre kretser i Bihar og Uttar Pradesh.",
  1996: "Kongresspartiet fikk flest stemmer, men BJP flest seter.",
  1998: "Kongresspartiet fikk så vidt flest stemmer, men BJP flest seter.",
  1999: "For tredje gang på rad fikk Kongresspartiet flest stemmer og BJP flest seter.",
  2004: "Første valg med bare elektroniske stemmemaskiner.",
  2009: "Nye kretsgrenser etter folketellingen i 2001.",
  2014: "Første valg til Lok Sabha med NOTA, «ingen av kandidatene», på stemmemaskinen.",
  2024: "Nye kretsgrenser i Assam og i Jammu og Kashmir. I Surat ble BJPs kandidat valgt uten motkandidat.",
};

startListevalg({
  data: "data/india.json",
  simulate,
  start: "2024",
  dark: { BSP: "#7590dc", DMK: "#bd6a58", SHS: "#dc7a42", SWA: "#93a2b4" },
  main: ["BJP", "INC", "SP", "TMC", "JAN", "VEN", "DMK", "ADMK", "TDP", "SHS", "BSP", "OTH"],
  umbrella: ["JAN", "VEN"],
  pure: { system: "national", method: "sainte-lague", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [40, 70],
  mapTurnout: [35, 85],
  lostMax: 75,
  mapLocale: "en",
  mapLabel: "Kart over India med de 543 valgkretsene",
  mapObject: (y) => (y >= 2024 ? "k2024" : "k2009"),
  areaIsDistrict: true,
  visAndre: true,
  regionLabel: "en valgkrets",
  simKretser: ["delstat"],
  simReset: { method: "sainte-lague", threshold: 0 },
  dispro: { lost: "Andelen av stemmene som gikk til partier uten sete i det hele tatt. Uavhengige er regnet som ett parti." },
  disproAnnotations: [{ x: "1977", text: "Janata" }, { x: "2014", text: "BJP får flertall" }],
  rulesNote: (e) => `${e.label ?? e.year}: ${e.seatsTotal} seter ved flertallsvalg. ${EKSTRA[e.year] ?? ""}`,
  kretser: flertallskretser({
    marginHead: "Margin i prosentpoeng",
    maks: 60,
    margin: (d) => d.m,
    kpis: ({ kpi, fmt, sum, e }, rows) => {
      const m = rows.filter((r) => r.m != null).sort((a, b) => a.m - b.m);
      const under = m.filter((r) => r.d.v[r.w] / sum(r.d.v) <= 0.5).length;
      const taptAndel = (m.reduce((a, r) => a + sum(r.d.v) - r.d.v[r.w], 0) / m.reduce((a, r) => a + sum(r.d.v), 0)) * 100;
      return [
        kpi("Under fem poeng i margin", `${m.filter((r) => r.m < 5).length} av ${rows.length}`, "kretser der valget var jevnt"),
        kpi("Median margin", `${fmt.dec1((m[(m.length - 1) >> 1].m + m[m.length >> 1].m) / 2)} pp`, "halvparten av kretsene er jevnere"),
        kpi("Vunnet uten flertall", `${under} av ${rows.length}`, "vinneren fikk høyst halvparten"),
        kpi("Stemmer på andre enn vinneren", `${fmt.dec1(taptAndel)} %`, `av ${fmt.dec1(e.valid / 1e6)} millioner`),
      ];
    },
  }),
  hero: ({ A, fmt, kpi }) => {
    const a = A.get("2024");
    const p = (y, k) => fmt.dec1((A.get(y).e.votes[k] / A.get(y).total) * 100);
    return [
      kpi("Velgere som stemte i 2024", `${Math.round(a.e.voters / 1e6)} mill.`, `av ${Math.round(a.e.electorate / 1e6)} millioner registrerte`),
      kpi("Høyeste andel for ett parti", `${p("1984", "INC")} %`, "Kongresspartiet i 1984, med 414 av 541 seter"),
      kpi("BJP i 2024", `${p("2024", "BJP")} % → ${a.e.seats.BJP}`, `av ${a.S} seter, 32 færre enn et flertall`),
      kpi("V-Dems demokratiindeks", "0,75 → 0,38", "fra 1998 til 2025, på en skala fra 0 til 1"),
    ];
  },
});
startHistorie({ PERIODER, KUPP: VENDEPUNKT, president: false, markor: "Vendepunkt", fra: 1945, typenavn: { militær: "Kolonistyre", begrenset: "Delvis valgt styre eller unntakstilstand" } })
  .catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
