// Sør-Korea: Nasjonalforsamlingen 1988–2024. Felles motor i assets/js/blandet.js.
import { studie } from "../../assets/js/blandet.js";
import { semiCompensatory } from "../../assets/js/blandetsystem.js";

const YEONGNAM = ["26", "27", "31", "47", "48"];
const HONAM = ["29", "45", "46"];
const SAT = { 2020: { "미래한국당": "미래통합당", "더불어시민당": "더불어민주당" }, 2024: { "국민의미래": "국민의힘", "더불어민주연합": "더불어민주당" } };
const REGLER = { 2020: { linked: 30, parallel: 17 }, 2024: { linked: 46, parallel: 0 } };
const NAVN = { "미래한국당": "Fremtidens Korea-partiet", "더불어시민당": "Borgerplattformen", "국민의미래": "Folkets fremtid", "더불어민주연합": "Den demokratiske alliansen", "미래통합당": "Det forente fremtidspartiet", "국민의힘": "Folkemaktpartiet", "더불어민주당": "Det demokratiske partiet", "정의당": "Justispartiet", "국민의당": "Folkepartiet", "열린민주당": "Det åpne demokratiske partiet", "조국혁신당": "Partiet for gjenoppbygging av Korea", "개혁신당": "Reformpartiet" };
const KODE = { "정의당": "JUS", "국민의당": "PP", "열린민주당": "ODP", "조국혁신당": "RKP", "개혁신당": "REF" };

// Kretsstemmer og -seter til et parti i et sett av provinser.
function regionShare(kk, sts, party) {
  let v = 0; let t = 0; let s = 0; let n = 0;
  for (const k of kk) {
    if (!sts.includes(k.st)) continue;
    n++;
    for (const c of k.c) { t += c[2]; if (c[1] === party) { v += c[2]; s += c[3]; } }
  }
  return { v: t ? (v / t) * 100 : null, s: n ? (s / n) * 100 : null };
}

// Listesetene med og uten satellittpartier. Med: partiene slik de stilte (navn). Uten: satellittene slått sammen med morpartiene.
function satellitter(e, kk) {
  const smdNavn = {};
  for (const k of kk) for (const c of k.c) if (c[3]) { const n = c[1] === "IND" ? `IND:${k.n}` : c[4]; smdNavn[n] = (smdNavn[n] || 0) + 1; }
  const r = { total: 300, ...REGLER[e.year] };
  const faktisk = semiCompensatory(e.listParties, smdNavn, r);
  const slått = { ...e.listParties };
  for (const [sat, mor] of Object.entries(SAT[e.year])) { slått[mor] = (slått[mor] || 0) + (slått[sat] || 0); delete slått[sat]; }
  const uten = semiCompensatory(slått, smdNavn, r);
  return { faktisk, uten, smdNavn };
}

studie({
  data: "data/sor-korea.json",
  kart: "data/kart.json",
  tiers: { d: "Kretser", l: "Liste" },
  duel: ["DP", "PPP"],
  voteShort: "Partistemmer",
  voteLabel: "Partistemmer",
  voteGen: "partistemmene",
  method: "hare",
  threshold: 3,
  regions: { 11: "Seoul", 26: "Busan", 27: "Daegu", 28: "Incheon", 29: "Gwangju", 30: "Daejeon", 31: "Ulsan", 50: "Sejong", 41: "Gyeonggi", 42: "Gangwon", 43: "Nord-Chungcheong", 44: "Sør-Chungcheong", 45: "Nord-Jeolla", 46: "Sør-Jeolla", 47: "Nord-Gyeongsang", 48: "Sør-Gyeongsang", 49: "Jeju" },
  regionWord: "provinsen",
  regionWordIndef: "en provins",
  mapLabel: "Kart over Sør-Koreas provinser og storbyer",
  zoom: { seoul: [126.55, 37.2, 127.3, 37.75] },
  annotations: [{ x: "2004", text: "To stemmer" }, { x: "2020", text: "Satellitter" }],
  candName: (n) => n,
  rulesNote: (e) => {
    const d = e.tiers.d.n; const l = e.tiers.l.n;
    if (e.year < 2004) return `${e.seatsTotal} seter: ${d} i enmannskretser og ${l} nasjonale seter. Velgerne hadde én stemme. De nasjonale setene ble fordelt etter partienes kretsresultat${e.year === 1988 ? ": partiet med flest kretsseter fikk halvparten, resten ble fordelt etter kretssetene" : e.year === 1992 ? ", etter andelen av kretssetene" : ", etter andelen av kretsstemmene"} blant partier med minst fem kretsseter${e.year >= 1996 ? " eller 5 prosent av stemmene" : ""}. Partistemmer betyr her kretsstemmene.`;
    if (e.year < 2020) return `${e.seatsTotal} seter: ${d} i enmannskretser og ${l} listeseter fordelt med største brøk på listestemmene, blant partier med minst 3 prosent eller fem kretsseter. Listesetene fordeles uavhengig av kretsene (parallelt system). Partistemmer betyr her listestemmene.`;
    return `300 seter: ${d} i enmannskretser og ${l} listeseter. ${e.year === 2020 ? "30 av listesetene" : "Alle listesetene"} er halvt kompenserende: et parti får halvparten av differansen mellom det listestemmene tilsier og kretssetene det har vunnet${e.year === 2020 ? ", og de 17 øvrige fordeles parallelt" : ""}. De to store partiene omgikk ordningen med satellittpartier som stilte liste i deres sted. Her er satellittene regnet sammen med morpartiene.`;
  },
  heroKpis: ({ A, list, fmt, kpi }) => {
    const l = A.get("2024");
    const mean = (xs, f) => xs.reduce((s, a) => s + f(a), 0) / xs.length;
    const sat = l.e.satellites || {};
    const satSeats = Object.values(sat).reduce((s, x) => s + x.seats, 0);
    return [
      kpi("Gallagher-indeks, snitt", fmt.dec1(mean(list(), (a) => a.gallagher)), "ti valg 1988–2024"),
      kpi("Demokratene i 2024", `${l.e.seats.DP} seter`, `${fmt.dec1((l.e.seats.DP / 300) * 100)} % av setene med ${fmt.dec1((l.e.votes.DP / l.total) * 100)} % av listestemmene`),
      kpi("Satellittenes seter i 2024", `${satSeats} av 46`, "listesetene som gikk til de to satellittpartiene"),
      kpi("Valgdeltakelse 2024", `${fmt.dec1(l.e.turnout)} %`, `lavest: ${fmt.dec1(Math.min(...list().map((a) => a.e.turnout)))} % i 2008`),
    ];
  },
  svar: ({ A, fmt, kretser }) => {
    const l = A.get("2024");
    const s = satellitter(l.e, kretser("2024"));
    const dpU = (s.uten["더불어민주당"] || 0) + (l.e.tiers.d.seats.DP || 0);
    const ppU = (s.uten["국민의힘"] || 0) + (l.e.tiers.d.seats.PPP || 0);
    const y = regionShare(kretser("2024"), YEONGNAM, "PPP");
    const h = regionShare(kretser("2024"), HONAM, "DP");
    const k16 = A.get("2016");
    return `
      <div><h3>Hvordan velges forsamlingen?</h3><p>De fleste setene, 254 i 2024, velges i enmannskretser der den med flest stemmer vinner. Resten, 46 seter, fordeles på partilistene. Siden 2004 har velgerne hatt to stemmer, én til kretsen og én til et parti. Fram til 2020 ble listesetene fordelt uavhengig av kretsene, slik at systemet favoriserte de store partiene.</p></div>
      <div><h3>Reformen som ble omgått</h3><p>I 2019 vedtok forsamlingen at listesetene delvis skulle kompensere for skjevheten i kretsene. Begge de store partiene svarte med å stille satellittpartier som bare stilte liste. Uten satellittene ville formelen i 2024 gitt Demokratene omtrent ${dpU} og Folkemaktpartiet ${ppU} seter, mot ${l.e.seats.DP} og ${l.e.seats.PPP} i virkeligheten.</p></div>
      <div><h3>Øst mot vest</h3><p>Velgerne er sterkt regionalt delt. I 2024 fikk Folkemaktpartiet ${fmt.dec1(y.v)} prosent av kretsstemmene og ${fmt.dec1(y.s)} prosent av kretsene i Yeongnam (sørøst), mens Demokratene fikk ${fmt.dec1(h.v)} prosent av stemmene og ${fmt.dec1(h.s)} prosent av kretsene i Honam (sørvest).</p></div>
      <div><h3>Tredjepartiene</h3><p>Småpartiene får sjelden kretsseter. Unntaket er regionale partier som Kim Jong-pils ULD i Chungcheong og Folkepartiet i 2016, som vant ${k16.e.tiers.d.seats.PP} kretser, nesten alle i Honam, og ${k16.e.tiers.l.seats.PP} listeseter.</p></div>`;
  },
  special: (ctx) => {
    const { ids, lineChart, tip, toElection, fmt, kretser, color, escapeHtml, swatch, E } = ctx;
    const ser = (sts, party, key) => ids().map((id) => ({ x: id, y: regionShare(kretser(id), sts, party)[key] }));
    lineChart(document.getElementById("region-chart"), {
      xs: ids(), tip, height: 300, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 100], refLine: 50, onClick: toElection,
      series: [
        { name: "Konservative i Yeongnam, stemmer", color: color("PPP"), dashed: true, values: ser(YEONGNAM, "PPP", "v") },
        { name: "Konservative i Yeongnam, kretser", color: color("PPP"), values: ser(YEONGNAM, "PPP", "s") },
        { name: "Demokratene i Honam, stemmer", color: color("DP"), dashed: true, values: ser(HONAM, "DP", "v") },
        { name: "Demokratene i Honam, kretser", color: color("DP"), values: ser(HONAM, "DP", "s") },
      ],
    });
    document.getElementById("region-legend").innerHTML = [["Konservative i Yeongnam", color("PPP")], ["Demokratene i Honam", color("DP")]].map(([n, c]) => `<span><i class="key" style="background:${c}"></i>${n}: kretser</span><span><i class="key" style="background:repeating-linear-gradient(90deg,${c} 0 5px,transparent 5px 9px)"></i>${n}: stemmer</span>`).join("");
    const rows = [];
    for (const y of ["2020", "2024"]) {
      const e = E(y);
      const s = satellitter(e, kretser(y));
      const navn = [...new Set([...Object.values(SAT[y]), ...Object.keys(e.listParties)])].filter((n) => Object.values(SAT[y]).includes(n) || (e.listElected[n] || 0) || (s.uten[n] || 0) || (s.faktisk[n] || 0));
      for (const n of navn) rows.push({ y, n, v: ((e.listParties[n] || 0) / Object.values(e.listParties).reduce((a, b) => a + b, 0)) * 100, d: s.smdNavn[n] || 0, a: e.listElected[n] || 0, f: s.faktisk[n] || 0, u: s.uten[n] ?? (Object.keys(SAT[y]).includes(n) ? "–" : 0) });
    }
    const code = (y, n) => { if (KODE[n]) return KODE[n]; for (const [sat, mor] of Object.entries(SAT[y])) if (n === sat || n === mor) return sat.includes("더불어") ? "DP" : "PPP"; return null; };
    document.getElementById("sat-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Liste</th><th class="num">Listestemmer %</th><th class="num">Kretsseter</th><th class="num">Listeseter</th><th class="num">Formelen</th><th class="num">Uten satellitter</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.y}</td><td>${code(r.y, r.n) ? swatch(code(r.y, r.n)) : ""}${escapeHtml(NAVN[r.n] || r.n)}${Object.keys(SAT[r.y]).includes(r.n) ? ' <span class="muted small">satellitt</span>' : ""} ${NAVN[r.n] ? ` <span class="muted small">${escapeHtml(r.n)}</span>` : ""}</td><td class="num">${fmt.dec1(r.v)}</td><td class="num">${r.d}</td><td class="num"><strong>${r.a}</strong></td><td class="num">${r.f}</td><td class="num">${r.u}</td></tr>`).join("")}</tbody></table>`;
  },
});
