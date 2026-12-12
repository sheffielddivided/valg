// Taiwan: Den lovgivende yuan 1995–2024. Felles motor i assets/js/blandet.js.
import { studie } from "../../assets/js/blandet.js";

const REGIONER = {
  TPE: "Taipei", TPQ: "New Taipei (Taipei fylke)", TAO: "Taoyuan", TXG: "Taichung", TNN: "Tainan", KHH: "Kaohsiung",
  KEE: "Keelung", HSZ: "Hsinchu by", HSQ: "Hsinchu fylke", MIA: "Miaoli", CHA: "Changhua", NAN: "Nantou", YUN: "Yunlin",
  CYI: "Chiayi by", CYQ: "Chiayi fylke", PIF: "Pingtung", ILA: "Yilan", HUA: "Hualien", TTT: "Taitung", PEN: "Penghu",
  KIN: "Kinmen", LIE: "Lienchiang (Matsu)",
};

const share = (o, ks) => { const t = Object.values(o).reduce((a, b) => a + b, 0); return t ? (ks.reduce((s, k) => s + (o[k] || 0), 0) / t) * 100 : null; };
const wasted = (kk) => { let w = 0; let t = 0; for (const k of kk) for (const c of k.c) { t += c[2]; if (!c[3]) w += c[2]; } return t ? (w / t) * 100 : null; };

studie({
  data: "data/taiwan.json",
  kart: "data/kart.json",
  tiers: { d: "Kretser", a: "Urfolk", l: "Liste", o: "Utland" },
  duel: ["DPP", "KMT"],
  voteShort: "Partistemmer",
  voteLabel: "Partistemmer",
  voteGen: "partistemmene",
  method: "hare",
  threshold: 5,
  regions: REGIONER,
  regionWord: "fylket eller byen",
  regionWordIndef: "et fylke",
  mapLabel: "Kart over Taiwans fylker og byer",
  zoom: { main: [120.0, 21.85, 122.05, 25.35], nord: [121.0, 24.6, 122.0, 25.3] },
  annotations: [{ x: "2008", text: "Reformen" }],
  rulesNote: (e) => (e.year === 1995
    ? "164 seter: 122 i 27 flermannskretser og 6 for urfolk, der hver velger hadde én stemme (SNTV). 30 landslisteseter og 6 seter for taiwanere i utlandet ble fordelt på partienes andel av kretsstemmene, blant partier med minst 5 prosent. Partistemmer betyr her kretsstemmene."
    : e.year < 2008
      ? `225 seter: 168 i ${e.tiers.d.k ?? 29} flermannskretser og 8 for urfolk, der hver velger hadde én stemme (SNTV). 41 landslisteseter og 8 seter for taiwanere i utlandet ble fordelt på partienes andel av kretsstemmene, blant partier med minst 5 prosent. Partistemmer betyr her kretsstemmene.`
      : "113 seter: 73 i enmannskretser og 6 for urfolk (to landsdekkende kretser med tre seter hver, én stemme per velger). 34 seter fordeles med største brøk (Hare) på listestemmene, blant partier med minst 5 prosent, uavhengig av kretsresultatet (parallelt system). Partistemmer betyr her listestemmene."),
  heroKpis: ({ A, list, fmt, kpi, info }) => {
    const sntv = list().filter((a) => a.e.year < 2008);
    const mmm = list().filter((a) => a.e.year >= 2008);
    const mean = (xs, f) => xs.reduce((s, a) => s + f(a), 0) / xs.length;
    const l = A.get("2024");
    const k8 = A.get("2008");
    return [
      kpi("Gallagher, SNTV 1995–2004", fmt.dec1(mean(sntv, (a) => a.gallagher)), "snitt for fire valg"),
      kpi("Gallagher, 2008–2024", fmt.dec1(mean(mmm, (a) => a.gallagher)), "snitt for fem valg med enmannskretser"),
      kpi("KMT i 2008", `${fmt.dec1((k8.e.seats.KMT / k8.S) * 100)} %`, `av setene med ${fmt.dec1((k8.e.votes.KMT / k8.total) * 100)} % av listestemmene`),
      kpi(`${info("TPP").short} i 2024`, `${l.e.seats.TPP} seter`, `alle fra listen · ${fmt.dec1((l.e.votes.TPP / l.total) * 100)} % av listestemmene`),
    ];
  },
  svar: ({ A, list, fmt, kretser }) => {
    const k8 = A.get("2008");
    const d16 = A.get("2016");
    const w04 = wasted(kretser("2004"));
    const w24 = wasted(kretser("2024").filter((k) => k.m === 1));
    const sntv = list().filter((a) => a.e.year < 2008);
    const mean = (xs, f) => xs.reduce((s, a) => s + f(a), 0) / xs.length;
    return `
      <div><h3>Hva endret seg i 2008?</h3><p>Taiwan gikk fra flermannskretser med én stemme per velger (SNTV) til et parallelt system: 73 enmannskretser og 34 listeseter som fordeles uavhengig av kretsene. Tinget ble halvert fra 225 til 113 seter. Skjevheten økte: Gallagher-indeksen var i snitt ${fmt.dec1(mean(sntv, (a) => a.gallagher))} før reformen og ${fmt.dec1(k8.gallagher)} ved det første valget etter.</p></div>
      <div><h3>Hvem tjente på det?</h3><p>Først KMT: i 2008 fikk partiet ${k8.e.seats.KMT} av ${k8.S} seter (${fmt.dec1((k8.e.seats.KMT / k8.S) * 100)} prosent) med ${fmt.dec1((k8.e.votes.KMT / k8.total) * 100)} prosent av listestemmene, og vant ${k8.e.tiers.d.seats.KMT} av 73 kretser. Systemet virker begge veier: i 2016 vant DPP ${d16.e.tiers.d.seats.DPP} kretser og fikk ${d16.e.seats.DPP} seter med ${fmt.dec1((d16.e.votes.DPP / d16.total) * 100)} prosent av listestemmene.</p></div>
      <div><h3>Bortkastede stemmer</h3><p>Med SNTV kunne et parti tape seter ved å stille for mange eller for få kandidater. I 2004 gikk ${fmt.dec1(w04)} prosent av kretsstemmene til kandidater som ikke ble valgt. I enmannskretsene i 2024 var andelen ${fmt.dec1(w24)} prosent.</p></div>
      <div><h3>Tredjepartiene</h3><p>Småpartiene lever på listen. Taiwans folkeparti (TPP) fikk alle sine åtte seter i 2024 fra listestemmene og ingen kretser. Uten listen ville nesten alle setene gått til KMT og DPP.</p></div>`;
  },
  regionNote: (id) => (id === "TPQ" || id === "TXG" || id === "TNN" || id === "KHH" ? "Fylket og byen ble slått sammen i 2010 (Taipei fylke ble New Taipei). Før det er de regnet sammen her." : ""),
  special: (ctx) => {
    const { D, list, ids, lineChart, cssVar, tip, toElection, fmt, kretser, color } = ctx;
    const blue = color("KMT");
    const green = color("DPP");
    lineChart(document.getElementById("camp-chart"), {
      xs: ids(), tip, height: 300, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 80], refLine: 50, onClick: toElection,
      annotations: [{ x: "2008", text: "Reformen" }],
      series: [
        { name: "Blå leir, stemmer", color: blue, dashed: true, values: list().map((a) => ({ x: a.e.id, y: share(a.e.votes, D.blue) })) },
        { name: "Blå leir, seter", color: blue, values: list().map((a) => ({ x: a.e.id, y: share(a.e.seats, D.blue) })) },
        { name: "Grønn leir, stemmer", color: green, dashed: true, values: list().map((a) => ({ x: a.e.id, y: share(a.e.votes, D.green) })) },
        { name: "Grønn leir, seter", color: green, values: list().map((a) => ({ x: a.e.id, y: share(a.e.seats, D.green) })) },
      ],
    });
    document.getElementById("camp-legend").innerHTML = [["Blå leir", blue], ["Grønn leir", green]].map(([n, c]) => `<span><i class="key" style="background:${c}"></i>${n}: seter</span><span><i class="key" style="background:repeating-linear-gradient(90deg,${c} 0 5px,transparent 5px 9px)"></i>${n}: stemmer</span>`).join("");
    lineChart(document.getElementById("waste-chart"), {
      xs: ids(), tip, height: 300, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 60], onClick: toElection,
      annotations: [{ x: "2008", text: "Reformen" }],
      series: [{ name: "Stemmer til kandidater som tapte", color: cssVar("--accent"), values: ids().map((id) => ({ x: id, y: wasted(kretser(id)) })) }],
    });
  },
});
