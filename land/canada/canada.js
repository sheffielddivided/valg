// Canada-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { CON: "#5b8fe0", REF: "#3fae96", OTH: "#7a7a7a" };
const MAIN = ["LIB", "CON", "NDP", "BQ", "GRN", "PPC"];
const state = { year: 2025, provYear: 2025, dispro: "gallagher", strength: "votes", wk: { year: "2025", metric: "winner", party: "LIB", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const provName = (p) => D.provNames[p] ?? p;

function analyze(e) {
  const votes = e.votes;
  const total = sum(votes);
  const forPure = { ...votes };
  delete forPure.OTH;
  delete forPure.IND;
  const pure = highestAverages(forPure, e.seatsTotal, { method: "sainte-lague", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  const topVotes = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
  return {
    e, votes, total, pure, top, topVotes,
    gallagher: gallagher(votes, e.seats),
    wasted: e.valid ? (e.wasted / e.valid) * 100 : null,
    turnout: e.eligible ? (e.voters / e.eligible) * 100 : null,
    majority: e.seats[top] * 2 > e.seatsTotal,
    wrong: topVotes !== top && !["OTH", "IND"].includes(topVotes),
  };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };

// ---------- årvelgere ----------
function buildPickers() {
  for (const [name, set] of [["main", setYear], ["prov", (y) => { state.provYear = y; sync(); renderProv(); }]]) {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = years().map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) set(+b.dataset.year); });
  }
  document.querySelector('[data-picker="wk"]').addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    state.wk.year = b.dataset.y;
    wkRecolor();
  });
}
function sync() {
  document.querySelectorAll('[data-picker="main"] button').forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === state.year));
  document.querySelectorAll('[data-picker="prov"] button').forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === state.provYear));
  document.querySelectorAll('[data-picker="wk"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.y === state.wk.year));
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.provYear = y;
  if (y === 2021 || y === 2025) state.wk.year = String(y);
  sync();
  renderYear();
  renderProv();
  wkRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()].filter((a) => a.e.year >= 1921);
  const maj = list.filter((a) => a.majority);
  const falseMaj = maj.filter((a) => pct(a, a.top) < 50).length;
  const wrong = [...A.values()].filter((a) => a.wrong && a.e.year > 1867).map((a) => a.e.year);
  const a93 = A.get(1993);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1921–2025", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Tyskland 3,5 · Spania 6,5 · Danmark 1,5"),
    kpi("Flertall uten flertall av stemmene", `${falseMaj} av ${maj.length}`, "flertallsregjeringer siden 1921"),
    kpi("Flest stemmer, men færre seter", wrong.length, `valg: ${wrong.join(", ")}`),
    kpi("Progressive Conservatives 1993", `${fmt.dec1(pct(a93, "CON"))} % → 2`, `Bloc Québécois: ${fmt.dec1(pct(a93, "BQ"))} % → ${a93.e.seats.BQ} seter`),
  ]);
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.year}: ${e.seatsTotal} seter i ${e.ridings} kretser · flertallsvalg (flest stemmer vinner)${e.acclaimed ? ` · ${e.acclaimed} valgt uten motkandidat` : ""}${e.ridings < e.seatsTotal ? " · noen tomannskretser" : ""}.`;
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "lav skjevhet" : a.gallagher < 12 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / e.seatsTotal) * 100)} %`, `${e.seats[largest]} seter · ${a.majority ? "flertall" : "mindretall"} (${Math.floor(e.seatsTotal / 2) + 1} trengs)`),
    kpi("Stemmer på tapere", a.wasted == null ? "–" : `${fmt.dec1(a.wasted)} %`, "gikk til kandidater som ikke ble valgt"),
    kpi("Valgdeltakelse", a.turnout == null ? "–" : `${fmt.dec1(a.turnout)} %`, a.wrong ? `${info(a.topVotes).short} fikk flest stemmer` : "av registrerte velgere"),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Proporsjonalt" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';

  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(e.seats)])).filter((k) => pct(a, k) >= 0.5 || e.seats[k])
    .map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 92, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / e.seatsTotal) * 100));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.s / e.seatsTotal) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  const isList = (k) => !["OTH", "IND"].includes(k);
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (!isList(r.k) ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer", `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / e.seatsTotal) * 100)})`)}
      ${isList(r.k) ? ttRow("Proporsjonalt", r.p) : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer</th><th>%</th><th>Seter</th><th>Seter %</th><th>Proporsjonalt</th></tr></thead><tbody>
    ${[...rows].sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1(pct(a, r.k))}</td><td><strong>${r.s}</strong></td><td>${fmt.dec1((r.s / e.seatsTotal) * 100)}</td><td>${isList(r.k) ? r.p : ""}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td>${fmt.int(a.total)}</td><td>100</td><td>${e.seatsTotal}</td><td>100</td><td></td></tr></tbody></table>`;
}

// ---------- over tid ----------
const ANN = [{ x: 1921, text: "Progressive" }, { x: 1993, text: "Reform og Bloc" }];
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 30] },
  wasted: { t: "Stemmer på tapere", d: "Andelen av stemmene som gikk til kandidater som ikke ble valgt. I et flertallsvalg er det ofte omtrent halvparten.", get: (a) => a.wasted, f: (v) => `${Math.round(v)} %`, dom: [30, 60] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de registrerte velgerne som stemte, i kretser der det var valg.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [50, 90] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom, annotations: ANN,
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderWinner() {
  const list = [...A.values()];
  const col = cssVar("--accent");
  lineChart(document.getElementById("winner-chart"), {
    xs: years(), tip, yFormat: (v) => `${Math.round(v)} %`, yDomain: [20, 80], refLine: 50,
    series: [
      { name: "Stemmer", color: col, dashed: true, opacity: 0.7, dots: false, values: list.map((a) => ({ x: a.e.year, y: pct(a, a.top) })) },
      { name: "Seter", color: col, width: 2.5, values: list.map((a) => ({ x: a.e.year, y: (a.e.seats[a.top] / a.e.seatsTotal) * 100 })) },
      { name: "Annet parti fikk flere stemmer", color: "#d1352b", width: 0, values: list.map((a) => ({ x: a.e.year, y: a.wrong && a.e.year > 1867 ? (a.e.seats[a.top] / a.e.seatsTotal) * 100 : null })) },
    ],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / a.e.seatsTotal) * 100 : pct(a, k);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 82 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.6);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 10 : 4) === 0 || i === years().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 3).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- provinser ----------
function renderProv() {
  const e = A.get(state.provYear).e;
  const host = document.getElementById("prov-grid");
  host.innerHTML = "";
  for (const prov of D.provinces) {
    const p = e.prov[prov];
    if (!p) continue;
    const valid = sum(p.votes);
    const seats = sum(p.seats);
    const keys = order(new Set([...Object.keys(p.votes), ...Object.keys(p.seats)])).filter((k) => k !== "OTH" && ((valid && (p.votes[k] || 0) / valid >= 0.03) || p.seats[k]));
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(provName(prov))}</h3><div class="sub">${seats} ${seats === 1 ? "sete" : "seter"}${valid ? "" : " · bare akklamasjoner"}</div>`;
    host.appendChild(card);
    const w = widthOf(card, 240) - 28;
    const rowH = 22;
    const m = { l: 84, r: 30 };
    const svg = d3.select(card).append("svg").attr("viewBox", `0 0 ${w} ${keys.length * rowH + 2}`);
    const x = d3.scaleLinear().domain([0, 100]).range([m.l, w - m.r]);
    const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    const vp = (k) => (valid ? ((p.votes[k] || 0) / valid) * 100 : 0);
    const sp = (k) => ((p.seats[k] || 0) / seats) * 100;
    g.append("text").attr("x", m.l - 6).attr("y", 14).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    g.append("path").attr("d", (k) => roundedBar(x(0), 3, x(vp(k)) - x(0), 7)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    g.append("path").attr("d", (k) => roundedBar(x(0), 11, x(sp(k)) - x(0), 7)).attr("fill", (k) => color(k));
    g.append("text").attr("x", w - m.r + 6).attr("y", 14).attr("class", "label tabular").style("font-size", "11px").text((k) => p.seats[k] || 0);
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${escapeHtml(provName(prov))}</div>${ttRow("Stemmer", fmt.pct(vp(k)))}${ttRow("Seter", `${p.seats[k] || 0} av ${seats} (${fmt.pct(sp(k))})`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- valgkretskart ----------
let wm = null;
const wd = (code) => K[state.wk.year][code];
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const top2 = (v) => Object.entries(v).sort((a, b) => b[1] - a[1]);
function wkFill(code) {
  const d = wd(code);
  if (!d) return neutral();
  const mt = state.wk.metric;
  const tot = sum(d.v);
  if (mt === "winner") return color(d.w);
  if (mt === "margin") {
    const [[, a], [, b] = [null, 0]] = top2(d.v);
    const mg = ((a - b) / tot) * 100;
    return d3.interpolateRgb(neutral(), color(d.w))(0.25 + 0.75 * Math.min(1, mg / 40));
  }
  if (mt === "share") return d3.interpolateRgb(neutral(), color(state.wk.party))(Math.min(1, (((d.v[state.wk.party] || 0) / tot) * 100) / wm.scaleMax));
  const a = K["2021"][code]?.w;
  const b = K["2025"][code]?.w;
  return a && b && a !== b ? color(b) : neutral();
}
function buildWkMap() {
  const host = document.getElementById("wk-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 600;
  const height = Math.round(rect.height) || 500;
  const features = topojson.feature(topo, topo.objects.kretser).features;
  const projection = d3.geoIdentity().reflectY(true).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over valgkretser");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => wkTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => select(f.id));
  const mesh = g.append("path").attr("class", "distrikt")
    .attr("d", path(topojson.mesh(topo, topo.objects.kretser, (a, b) => a !== b && a.properties.prov !== b.properties.prov)));
  const zoom = d3.zoom().scaleExtent([1, 300]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  wm = { svg, g, paths, mesh, path, zoom, features, width, height, scaleMax: 50 };
  wkRecolor();
}
function select(code) { state.wk.sel = code; wkRecolor(); }
function zoomAround(id, k) {
  const f = wm.features.find((q) => q.id === id);
  if (!f) return;
  const [cx, cy] = wm.path.centroid(f);
  wm.svg.transition().duration(700).call(wm.zoom.transform, d3.zoomIdentity.translate(wm.width / 2, wm.height / 2).scale(k).translate(-cx, -cy));
}
function zoomTo(ids) {
  const fs = wm.features.filter((f) => ids.includes(f.id));
  if (!fs.length) return;
  const [[x0, y0], [x1, y1]] = wm.path.bounds({ type: "FeatureCollection", features: fs });
  const k = Math.min(300, 0.6 / Math.max((x1 - x0) / wm.width, (y1 - y0) / wm.height));
  wm.svg.transition().duration(600).call(wm.zoom.transform, d3.zoomIdentity.translate(wm.width / 2, wm.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}
function wkRecolor() {
  if (!wm) return;
  sync();
  const vals = Object.values(K[state.wk.year]).map((d) => ((d.v[state.wk.party] || 0) / sum(d.v)) * 100).sort(d3.ascending);
  wm.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.98) || 10) / 10) * 10);
  wm.paths.attr("fill", (f) => wkFill(f.id)).classed("selected", (f) => f.id === state.wk.sel);
  wm.paths.filter((f) => f.id === state.wk.sel).raise();
  wm.mesh.raise();
  wkLegend();
  wkDetail();
}
function wkTip(ev, code) {
  const d = wd(code);
  if (!d) return;
  const tot = sum(d.v);
  const [[a, va], [b, vb] = ["", 0]] = top2(d.v);
  tip.show(`<div class="tt-title">${escapeHtml(K.names[code]?.navn ?? code)}</div>
    ${ttRow(`${swatch(a)}${info(a).short}`, fmt.pct((va / tot) * 100))}${b ? ttRow(`${swatch(b)}${info(b).short}`, fmt.pct((vb / tot) * 100)) : ""}
    ${state.wk.year === "2025" && K["2021"][code] && K["2021"][code].w !== d.w ? `<div style="margin-top:4px">Skiftet fra ${escapeHtml(info(K["2021"][code].w).short)}</div>` : ""}`, ev);
}
function wkLegend() {
  const lg = document.getElementById("wk-legend");
  const data = Object.values(K[state.wk.year]);
  const mt = state.wk.metric;
  if (mt === "winner" || mt === "margin") {
    const counts = {};
    for (const d of data) counts[d.w] = (counts[d.w] || 0) + 1;
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>${mt === "margin" ? '<p class="small muted" style="margin:4px 0 0">Sterkere farge betyr større margin til nummer to (full farge ved 40 prosentpoeng).</p>' : ""}`;
  } else if (mt === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.wk.party)})"></div><div class="grad-labels"><span>0 %</span><span>${wm.scaleMax} % eller mer</span></div>`;
  } else {
    const counts = {};
    let n = 0;
    for (const [c, d] of Object.entries(K["2025"])) { const a = K["2021"][c]?.w; if (a && a !== d.w) { const key = `${a}>${d.w}`; counts[key] = (counts[key] || 0) + 1; n++; } }
    lg.innerHTML = `<div class="legend-row">${Object.entries(counts).sort((p, q) => q[1] - p[1]).map(([k, v]) => { const [a, b] = k.split(">"); return `<span>${swatch(b)}${info(a).short} → ${info(b).short} (${v})</span>`; }).join("")}</div><p class="small muted" style="margin:4px 0 0">${n} kretser fikk et annet vinnerparti i 2025 enn i 2021 (omregnet). Fargen viser vinneren i 2025.</p>`;
  }
}
function wkDetail() {
  const code = state.wk.sel;
  const name = document.getElementById("wk-name");
  const sub = document.getElementById("wk-sub");
  const el = document.getElementById("wk-bars");
  const cands = document.getElementById("wk-cands");
  const note = document.getElementById("wk-note");
  const d = code && wd(code);
  if (!d) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk etter et navn."; el.innerHTML = ""; cands.innerHTML = ""; note.textContent = ""; return; }
  const n = K.names[code];
  name.textContent = `${n?.navn ?? code} · ${state.wk.year}`;
  const tot = sum(d.v);
  sub.textContent = `${provName(n?.prov)}${d.el ? ` · ${fmt.int(d.el)} registrerte velgere · deltakelse ${fmt.dec1((d.bal / d.el) * 100)} %` : " · omregnet fra 2021-kretsene"}`;
  const keys = order(Object.keys(d.v)).filter((k) => d.v[k] / tot >= 0.01);
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: 92, r: 54 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => d.v[k] / tot) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", (k) => (k === d.w ? "label-strong" : "label")).attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 5, x((d.v[k] / tot) * 100) - x(0), 13)).attr("fill", (k) => color(k));
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((d.v[k] / tot) * 100)} %`);
  cands.innerHTML = d.c ? `<ul class="cand-list">${d.c.map(([k, v, nm]) => `<li><span>${swatch(k)}${escapeHtml(nm)} <span class="muted">${info(k).short}</span></span><span>${fmt.int(v)}</span></li>`).join("")}</ul>` : "";
  const [[a, va], [b, vb] = ["", 0]] = top2(d.v);
  const other = state.wk.year === "2025" ? K["2021"][code] : K["2025"][code];
  note.innerHTML = `${escapeHtml(info(a).short)} vant med ${fmt.dec1(((va - vb) / tot) * 100)} prosentpoengs margin${b ? ` foran ${escapeHtml(info(b).short)}` : ""}. ${(va / tot) < 0.5 ? `Vinneren fikk ${fmt.dec1((va / tot) * 100)} %; flertallet av velgerne stemte på andre.` : ""}${other && other.w !== d.w ? ` <strong>${state.wk.year === "2025" ? "I 2021 vant" : "I 2025 vant"} ${escapeHtml(info(other.w).short)}.</strong>` : ""}`;
}
function renderWkChips() {
  const host = document.getElementById("wk-chips");
  host.hidden = state.wk.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.wk.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initWk() {
  topo = await fetch("data/kretskart.json").then((r) => r.json());
  document.getElementById("wk-list").innerHTML = Object.values(K.names).map((n) => `<option value="${escapeHtml(n.navn)}"></option>`).join("");
  renderWkChips();
  bindSeg("wkmetric", (v) => { state.wk.metric = v; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.wk.party = b.dataset.k; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q) return;
    const hit = Object.entries(K.names).find(([, n]) => n.navn.toLowerCase() === q) || Object.entries(K.names).find(([, n]) => n.navn.toLowerCase().includes(q));
    if (hit) { ev.target.value = ""; select(hit[0]); zoomTo([hit[0]]); }
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !wm) return;
    const z = b.dataset.zoom;
    if (z === "in") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 2);
    else if (z === "out") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 0.5);
    else if (z === "reset") wm.svg.transition().duration(500).call(wm.zoom.transform, d3.zoomIdentity);
    else zoomAround(z, 60);
  });
  buildWkMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, listShare: +sim.list.value / 100 });
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  sim.listOut.textContent = `${sim.list.value} %`;
  sim.listWrap.hidden = sim.system.value !== "mmp";
  const res = simulate(e, simRules());
  const total = sum(res);
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const maj = Math.floor(total / 2) + 1;
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(largest).short})`, `${res[largest]} av ${total}`, `${fmt.dec1((res[largest] / total) * 100)} % · faktisk ${e.seats[largest] || 0} av ${e.seatsTotal}`),
    kpi("Flertall alene?", res[largest] >= maj ? "Ja" : "Nei", res[largest] >= maj ? `${res[largest] - maj + 1} over grensen på ${maj}` : `${maj - res[largest]} seter fra flertall (${maj})`),
  ]);
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Faktisk %</th><th>Simulert %</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td>${fmt.dec1(((e.seats[k] || 0) / e.seatsTotal) * 100)}</td><td>${fmt.dec1(((res[k] || 0) / total) * 100)}</td></tr>`).join("")}</tbody></table>`;
  const modern = [...A.values()].filter((x) => x.e.year >= 1921);
  lineChart(document.getElementById("sim-all-chart"), {
    xs: modern.map((x) => x.e.year), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: modern.map((x) => ({ x: x.e.year, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: modern.map((x) => ({ x: x.e.year, y: gallagher(x.votes, simulate(x.e, simRules())) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "list", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.listOut = document.getElementById("sim-list-out");
  sim.listWrap = document.getElementById("sim-list-wrap");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr, sim.list]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "province"; sim.method.value = "sainte-lague"; sim.thr.value = 0; sim.list.value = 33; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderWinner(); renderStrength(); renderProv(); renderSim();
}
async function main() {
  [D, K] = await Promise.all([fetch("data/canada.json").then((r) => r.json()), fetch("data/kretser.json").then((r) => r.json())]);
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initWk().catch((err) => { console.error(err); document.getElementById("wk-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (wm) buildWkMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderWkChips(); renderAll(); if (wm) wkRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
