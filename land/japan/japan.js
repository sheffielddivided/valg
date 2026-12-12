// Japan: Underhuset (衆議院) 2009–2026. Felles motor i assets/js/blandet.js.
import { studie } from "../../assets/js/blandet.js";
import { highestAverages } from "../../assets/js/valgmetoder.js";

// Regjeringsblokken: LDP og Komeito fram til 2024; Komeito brøt ut i 2025, og LDP styrte med støtte fra Ishin ved valget i 2026.
const REGJERING = (y) => (+y >= 2026 ? ["LDP", "ISH"] : ["LDP", "KOM"]);
const ZOOM = { kanto: [138.6, 34.8, 141.0, 36.6], kansai: [134.6, 33.9, 136.4, 35.4], main: [129.3, 30.8, 146.0, 45.6] };

// Listesetene per blokk med d'Hondt på listestemmene, uten hensyn til om listene hadde nok kandidater.
function blokker(e, D) {
  const rows = [];
  const tapt = {};
  for (const [b, v] of Object.entries(e.blockVotes)) {
    const act = e.blockSeats[b] || {};
    const n = Object.values(act).reduce((a, x) => a + x, 0);
    const dh = highestAverages(v, n, { method: "dhondt" });
    const byCode = (o) => { const r = {}; for (const [k, x] of Object.entries(o)) { const c = D.partyOf[k] || "OTH"; r[c] = (r[c] || 0) + x; } return r; };
    const a = byCode(act);
    const d = byCode(dh);
    for (const c of new Set([...Object.keys(a), ...Object.keys(d)])) tapt[c] = (tapt[c] || 0) + (a[c] || 0) - (d[c] || 0);
    rows.push({ b, n, a, d });
  }
  return { rows, tapt };
}

studie({
  data: "data/japan.json",
  kart: "data/kart.json",
  tiers: { d: "Kretser", l: "Liste" },
  duel: (y) => (y === "2026" ? ["LDP", "CRA"] : ["LDP", "CDP"]),
  voteShort: "Listestemmer",
  voteLabel: "Listestemmer",
  voteGen: "listestemmene",
  method: "dhondt",
  threshold: 0,
  regions: null,
  regionWord: "prefekturen",
  regionWordIndef: "en prefektur",
  mapLabel: "Kart over Japans prefekturer",
  zoom: ZOOM,
  annotations: [{ x: "2012", text: "LDP tilbake" }],
  rulesNote: (e) => `${e.seatsTotal} seter: ${e.tiers.d.n} i enmannskretser og ${e.tiers.l.n} fra partilister i 11 regionale blokker, fordelt med d'Hondt uten sperregrense. Listesetene fordeles uavhengig av kretsene (parallelt system). En kandidat kan stå både i en krets og på listen; den som taper kretsen, kan bli valgt fra listen etter hvor nær vinneren hen kom. ${e.year === 2026 ? "Sentrumsreformalliansen var en felles liste for Det konstitusjonelle demokratiske partiet (CDP) og Komeito. " : ""}`,
  heroKpis: ({ A, list, fmt, kpi }) => {
    const l = A.get("2026");
    const t = A.get("2024");
    const mean = (xs, f) => xs.reduce((s, a) => s + f(a), 0) / xs.length;
    return [
      kpi("Gallagher-indeks, snitt", fmt.dec1(mean(list(), (a) => a.gallagher)), "sju valg 2009–2026"),
      kpi("LDP i 2026", `${l.e.seats.LDP} av 465`, `${fmt.dec1((l.e.seats.LDP / 465) * 100)} % av setene med ${fmt.dec1((l.e.votes.LDP / l.total) * 100)} % av listestemmene`),
      kpi("LDP-kretser i 2026", `${l.e.tiers.d.seats.LDP} av 289`, `${fmt.dec1(l.dVote("LDP"))} % av kretsstemmene`),
      kpi("LDP i 2024", `${t.e.seats.LDP} seter`, "under flertallsgrensen på 233"),
    ];
  },
  svar: ({ A, fmt, D }) => {
    const l = A.get("2026");
    const t = A.get("2024");
    const n = A.get("2009");
    const b = blokker(l.e, D);
    return `
      <div><h3>Hvordan velges Underhuset?</h3><p>289 medlemmer velges i enmannskretser og 176 fra partilister i elleve regionale blokker. Hver velger har to stemmer. Listesetene fordeles uavhengig av kretsresultatet, så det partiet som vinner kretsene, beholder fordelen. Systemet ble innført i 1994 og erstattet flermannskretser der hver velger bare hadde én stemme.</p></div>
      <div><h3>Store svingninger</h3><p>Små endringer i stemmene gir store utslag i setene. I 2009 vant Demokratene ${n.e.seats.CDP} seter, og LDP falt til ${n.e.seats.LDP}. I 2024 mistet LDP flertallet med ${t.e.seats.LDP} seter, og i 2026 fikk partiet ${l.e.seats.LDP}, ${fmt.dec1((l.e.seats.LDP / 465) * 100)} prosent av setene, med ${fmt.dec1((l.e.votes.LDP / l.total) * 100)} prosent av listestemmene.</p></div>
      <div><h3>For få kandidater</h3><p>Et parti får ikke flere listeseter enn det har kandidater igjen på listen. I 2026 vant LDP så mange kretser at listene ble tomme i flere blokker, og ${-b.tapt.LDP} seter gikk til andre partier. Det demokratiske folkepartiet mistet på samme måte tre seter i 2024.</p></div>
      <div><h3>Kretsene avgjør</h3><p>LDP fikk ${fmt.dec1(l.dVote("LDP"))} prosent av kretsstemmene i 2026, men vant ${l.e.tiers.d.seats.LDP} av 289 kretser (${fmt.dec1(l.dShare("LDP"))} prosent). Gallagher-indeksen ved valget var ${fmt.dec1(l.gallagher)}.</p></div>`;
  },
  regionNote: (id, y, { D }) => { const b = Object.entries(D.blockPrefectures).find(([, ps]) => ps.includes(id)); return b ? `Hører til listeblokken ${b[0]}.` : ""; },
  init: (ctx) => {
    const sel = document.getElementById("block-year");
    sel.innerHTML = [...ctx.ids()].reverse().map((id) => `<option value="${id}">${id}</option>`).join("");
    sel.addEventListener("input", () => renderBlocks(ctx, sel.value));
  },
  onYear: (ctx, y) => { const sel = document.getElementById("block-year"); if (sel) { sel.value = y; renderBlocks(ctx, y); } },
  special: (ctx) => {
    const { list, ids, lineChart, tip, toElection, fmt, color, D, swatch, info, order } = ctx;
    const share = (o, ks) => { const t = Object.values(o).reduce((a, b) => a + b, 0); return (ks.reduce((s, k) => s + (o[k] || 0), 0) / t) * 100; };
    lineChart(document.getElementById("gov-chart"), {
      xs: ids(), tip, height: 300, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 80], refLine: 50, onClick: toElection,
      series: [
        { name: "Regjeringsblokken, seter", color: color("LDP"), values: list().map((a) => ({ x: a.e.id, y: share(a.e.seats, REGJERING(a.e.id)) })) },
        { name: "Regjeringsblokken, listestemmer", color: color("LDP"), dashed: true, values: list().map((a) => ({ x: a.e.id, y: share(a.e.votes, REGJERING(a.e.id)) })) },
        { name: "Demokratene, seter", color: color("CDP"), values: list().map((a) => ({ x: a.e.id, y: share(a.e.seats, a.e.id === "2026" ? ["CRA"] : ["CDP"]) })) },
        { name: "Demokratene, listestemmer", color: color("CDP"), dashed: true, values: list().map((a) => ({ x: a.e.id, y: share(a.e.votes, a.e.id === "2026" ? ["CRA"] : ["CDP"]) })) },
      ],
    });
    document.getElementById("gov-legend").innerHTML = [["Regjeringsblokken", color("LDP")], ["Demokratene (2026: alliansen)", color("CDP")]].map(([n, c]) => `<span><i class="key" style="background:${c}"></i>${n}: seter</span><span><i class="key" style="background:repeating-linear-gradient(90deg,${c} 0 5px,transparent 5px 9px)"></i>${n}: listestemmer</span>`).join("");
    const rows = list().map((a) => ({ y: a.e.id, t: blokker(a.e, D).tapt }));
    document.getElementById("lost-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Mistet seter fordi listen var tom</th><th>Fikk setene i stedet</th></tr></thead><tbody>${rows.map((r) => {
      const minus = order(Object.keys(r.t).filter((k) => r.t[k] < 0)).map((k) => `<span class="nw">${swatch(k)}${info(k).short} ${r.t[k]}</span>`).join(" ");
      const plus = order(Object.keys(r.t).filter((k) => r.t[k] > 0)).map((k) => `<span class="nw">${swatch(k)}${info(k).short} +${r.t[k]}</span>`).join(" ");
      return `<tr><td>${r.y}</td><td>${minus || '<span class="muted">ingen</span>'}</td><td>${plus}</td></tr>`;
    }).join("")}</tbody></table>`;
    renderBlocks(ctx, document.getElementById("block-year").value || ids().at(-1));
  },
});

function renderBlocks(ctx, y) {
  const { D, E, order, swatch, info } = ctx;
  const e = E(y);
  if (!e) return;
  const { rows } = blokker(e, D);
  const keys = order(new Set(rows.flatMap((r) => [...Object.keys(r.a), ...Object.keys(r.d)])));
  document.getElementById("block-table").innerHTML = `<table class="data"><thead><tr><th>Blokk</th><th class="num">Seter</th>${keys.map((k) => `<th class="num nw">${swatch(k)}${info(k).short}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><td>${r.b}</td><td class="num">${r.n}</td>${keys.map((k) => { const a = r.a[k] || 0; const d = r.d[k] || 0; return `<td class="num">${a || ""}${a !== d ? ` <span class="small muted">(${d})</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
}
