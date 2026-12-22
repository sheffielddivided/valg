// Mauritius-studien: valgene til nasjonalforsamlingen 1967–2024. Motoren ligger i assets/js/listevalg.js, valgkretsdelen i assets/js/flertall.js, tidslinjen i assets/js/regimehistorie.js og «beste taper» i bestetaper.js.
import { startListevalg } from "../../assets/js/listevalg.js";
import { startHistorie } from "../../assets/js/regimehistorie.js";
import { flertallskretser } from "../../assets/js/flertall.js";
import { simulate } from "./valgsystem.js";
import { startBesteTaper, MORK } from "./bestetaper.js";
import { PERIODER, VENDEPUNKT } from "./perioder.js";

const EKSTRA = {
  1967: "Valget handlet om selvstendighet.",
  1976: "Det første valget etter selvstendigheten, fire år på overtid.",
  1982: "MMM og Parti Socialiste Mauricien vant alle kretsene på hovedøya.",
  1983: "MSM, Arbeiderpartiet og PMSD stilte sammen mot MMM.",
  1995: "Arbeiderpartiet og MMM vant alle kretsene på hovedøya.",
  2010: "MSM stilte sammen med Arbeiderpartiet og er regnet med der. Protokollen fra krets 5 mangler.",
  2000: "Protokollen fra krets 16 mangler.",
  2014: "Arbeiderpartiet og MMM stilte sammen og er regnet som PTr. Kandidatene kunne la være å oppgi samfunnsgruppe.",
  2019: "Tre blokker stilte i alle kretsene på hovedøya.",
  2024: "Arbeiderpartiet og MMM stilte sammen og er regnet som PTr.",
};

startListevalg({
  data: "data/mauritius.json",
  simulate,
  start: "2024",
  dark: MORK,
  main: ["PTR", "MSM", "MMM", "PMSD", "OPR", "MR"],
  pure: { system: "national", method: "sainte-lague", threshold: 0 },
  pureLabel: "Landet som én krets",
  pureShort: "én krets",
  turnoutDomain: [60, 100],
  mapTurnout: [60, 100],
  lostMax: 60,
  mapLocale: "fr",
  mapLabel: "Kart over Mauritius med valgkretsene",
  areaIsDistrict: true,
  visAndre: true,
  natHead: "beste tapere",
  regionLabel: "en valgkrets",
  fixedSystems: ["uten"],
  simReset: { method: "sainte-lague", threshold: 0 },
  dispro: { lost: "Andelen av stemmene som gikk til lister uten sete i kretsen. Seter til beste tapere er ikke regnet med." },
  disproAnnotations: [{ x: "1982", text: "60–0" }, { x: "1995", text: "60–0" }, { x: "2024", text: "60–0" }],
  rulesNote: (e) => { const b = Object.values(e.nat).reduce((a, n) => a + n, 0); return `${e.year}: 62 seter fra kretsene og ${b} til beste tapere. ${EKSTRA[e.year] ?? ""}`; },
  kretser: flertallskretser({
    marginHead: "Margin i prosentpoeng",
    margin: (d) => d.m,
    maks: 60,
    ingenDeltakelse: true,
    sedler: (d) => d.b,
    kpis: ({ kpi, fmt, e }, rows) => {
      const m = rows.filter((r) => r.m != null).sort((a, b) => a.m - b.m);
      const alt = rows.filter((r) => Object.keys(r.d.s).length === 1).length;
      const s = rows.filter((r) => r.d.b && r.n === 3).sort((a, b) => a.d.b - b.d.b);
      return [
        kpi("Én liste tok alle setene", `${alt} av ${rows.length}`, "kretser"),
        kpi("Under fem poeng i margin", `${m.filter((r) => r.m < 5).length} av ${m.length}`, "mellom siste valgte og første ikke valgte"),
        kpi("Median margin", `${fmt.dec1((m[(m.length - 1) >> 1].m + m[m.length >> 1].m) / 2)} pp`, "halvparten av kretsene er jevnere"),
        kpi("Største og minste krets", `${fmt.dec1(s.at(-1).d.b / s[0].d.b)} : 1`, "gyldige sedler, begge med tre seter"),
      ];
    },
  }),
  hero: ({ A, fmt, kpi }) => {
    const p = (y, k) => fmt.dec1((A.get(y).e.votes[k] / A.get(y).total) * 100);
    return [
      kpi("60 av 60 seter", "3 ganger", "1982, 1995 og 2024, på hovedøya"),
      kpi("Vinneren i 2019", `${p("2019", "MSM")} % → ${A.get("2019").e.seats.MSM}`, "av 70 seter"),
      kpi("Vinneren i 2024", `${p("2024", "PTR")} % → ${A.get("2024").e.seats.PTR}`, `av ${A.get("2024").S} seter`),
      kpi("V-Dems demokratiindeks", "0,47 → 0,74", "fra 2023 til 2025, på en skala fra 0 til 1"),
    ];
  },
});
const feil = (id) => (err) => { console.error(err); document.getElementById(id).innerHTML = '<p class="muted">Klarte ikke å laste dataene.</p>'; };
startHistorie({ PERIODER, KUPP: VENDEPUNKT, president: false, markor: "Vendepunkt", fra: 1945, typenavn: { militær: "Kolonistyre", begrenset: "Uten like vilkår" } }).catch(feil("regime-chart"));
startBesteTaper().catch(feil("samfunn-chart"));
