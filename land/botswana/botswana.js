// Botswana-studien: valgene til nasjonalforsamlingen 1965–2024. Motoren ligger i assets/js/listevalg.js, valgkretsdelen i assets/js/flertall.js og tidslinjen i assets/js/regimehistorie.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { flertallskretser } from "../../assets/js/flertall.js";
import { simulate } from "./valgsystem.js";
import { MED_KART, PERIODER, VENDEPUNKT } from "./perioder.js";

const EKSTRA = {
  1965: "Første valg med allmenn stemmerett.",
  1969: "Første valg etter selvstendigheten.",
  1974: "Nye kretsgrenser. Den laveste deltakelsen i noe valg.",
  1984: "Nye kretsgrenser. Gaborone ble delt i to kretser.",
  1994: "Nye kretsgrenser. Fem av de seks nye kretsene var i byene.",
  1999: "Første valg med valgkommisjonen og stemmerett fra 18 år.",
  2004: "Nye kretsgrenser, 17 flere seter.",
  2014: "Nye kretsgrenser. Tre opposisjonspartier stilte sammen som UDC, men ikke BCP.",
  2019: "BCP var med i UDC. Partiet til Ian Khama, BPF, stilte for første gang.",
  2024: "Nye kretsgrenser, fire flere seter. BCP stilte igjen for seg selv.",
};
/** Kretsinndelingen hvert valg brukte. Kartet har ett objekt per inndeling. */
const KART = [1965, 1974, 1984, 1994, 2004, 2014, 2024];

startListevalg({
  data: "data/botswana.json",
  simulate,
  start: "2024",
  dark: { BPP: "#9aa1a8", BPF: "#9d78b4", BDP: "#dc4a53" },
  main: ["BDP", "BNF", "UDC", "BCP", "BPF", "BPP", "BIP"],
  pure: { system: "national", method: "sainte-lague", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [25, 90],
  mapTurnout: [20, 95],
  lostMax: 70,
  mapLocale: "en",
  mapLabel: "Kart over Botswana med valgkretsene",
  mapObject: (y) => `k${KART.filter((k) => k <= y).at(-1)}`,
  mapYears: MED_KART,
  areaIsDistrict: true,
  visAndre: true,
  regionLabel: "en valgkrets",
  fixedSystems: ["samlet"],
  simReset: { method: "sainte-lague", threshold: 0 },
  dispro: { lost: "Andelen av stemmene som gikk til andre enn vinneren i kretsen." },
  disproAnnotations: [{ x: "1999", text: "BNF splittet" }, { x: "2014", text: "UDC dannet" }],
  rulesNote: (e) => `${e.year}: ${e.seatsTotal} enmannskretser. ${e.walkover ? `${e.walkover === 1 ? "Én kandidat fra BDP" : `${["", "", "To", "Tre", "Fire"][e.walkover]} kandidater fra BDP`} ble valgt uten motkandidat. ` : ""}${EKSTRA[e.year] ?? ""}`,
  kretser: flertallskretser({
    marginHead: "Margin i prosentpoeng",
    kpis: ({ kpi, fmt, e, sum }, rows) => {
      const m = rows.filter((r) => r.m != null).sort((a, b) => a.m - b.m);
      const under = m.filter((r) => r.d.v[r.w] / sum(r.d.v) <= 0.5).length;
      return [
        kpi("Under fem poeng i margin", `${m.filter((r) => r.m < 5).length} av ${rows.length}`, "kretser der valget var jevnt"),
        kpi("Median margin", `${fmt.dec1((m[(m.length - 1) >> 1].m + m[m.length >> 1].m) / 2)} pp`, "halvparten av kretsene er jevnere"),
        kpi("Vunnet uten flertall", `${under} av ${rows.length}`, "vinneren fikk høyst halvparten"),
        kpi("Uten motkandidat", `${e.walkover}`, e.walkover ? "ingen stemte i disse kretsene" : "alle setene var omstridt"),
      ];
    },
  }),
  hero: ({ A, fmt, kpi }) => {
    const a = A.get("2024");
    const s = (y, k) => A.get(y).e.seats[k] || 0;
    return [
      kpi("Valg vunnet av BDP på rad", "12", "1965–2019"),
      kpi("BDPs seter 2019 og 2024", `${s("2019", "BDP")} → ${s("2024", "BDP")}`, `med ${fmt.dec1((a.e.votes.BDP / a.total) * 100)} % av stemmene i 2024`),
      kpi("UDC i 2024", `${fmt.dec1((a.e.votes.UDC / a.total) * 100)} % → ${a.e.seats.UDC}`, `av ${a.S} seter`),
      kpi("V-Dems demokratiindeks", "0,03 → 0,67", "fra 1956 til 2025, på en skala fra 0 til 1"),
    ];
  },
});
startHistorie({ PERIODER, KUPP: VENDEPUNKT, president: false, markor: "Vendepunkt", fra: 1950, typenavn: { militær: "Kolonistyre", begrenset: "Delvis valgt styre" } })
  .catch((err) => { console.error(err); document.getElementById("regime-chart").innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; });
