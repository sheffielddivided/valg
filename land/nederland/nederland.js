// Nederland-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { allocate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { POP: "#4d6aa8", PVV: "#4d6aa8", JA21: "#5a63a8", CD: "#1aa37f" };
const MAP_YEARS = [2010, 2012, 2021, 2023, 2025];
const MAIN = ["PVV", "VVD", "D66", "CDA", "GLPVDA", "PVDA", "GL", "SP", "BBB", "NSC", "SGP", "FVD"];
const state = { year: 2025, mapYear: 2025, dispro: "gallagher", strength: "votes", map: { metric: "winner", party: "PVV", sel: null } };
let D; let K; let topo; const A = new Map();

const fam = (k) => D.families[k] ?? { name: k, short: k, color: "#999" };
const party = (k) => D.parties[k] ?? { name: k, color: "#999", fam: "OTH" };
const fcolor = (k) => (isDark() && DARK[k]) || fam(k).color;
const pcolor = (k) => (isDark() && DARK[k]) || party(k).color;
const listColor = (l) => (l.party && l.party !== "OVR" ? pcolor(l.party) : fcolor(l.fam));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const forder = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const porder = (keys) => [...keys].sort((a, b) => D.partyOrder.indexOf(a) - D.partyOrder.indexOf(b));
const famSeats = (e, res) => { const o = {}; for (const l of e.lists) if (res[l.name]) o[l.fam] = (o[l.fam] || 0) + res[l.name]; return o; };

function gallagherLists(e, seatsOf) {
  const S = sum(Object.fromEntries(e.lists.map((l) => [l.name, seatsOf(l)])));
  return Math.sqrt(e.lists.reduce((a, l) => a + ((l.votes / e.valid - seatsOf(l) / S) * 100) ** 2, 0) / 2);
}
function analyze(e) {
  const inParl = e.lists.filter((l) => l.seats);
  const sorted = [...inParl].sort((a, b) => b.seats - a.seats);
  let c = 0;
  let minMaj = 0;
  for (const l of sorted) { c += l.seats; minMaj++; if (c > e.seatsTotal / 2) break; }
  const top = [...e.lists].sort((a, b) => b.votes - a.votes)[0];
  const lost = (1 - inParl.reduce((a, l) => a + l.votes, 0) / e.valid) * 100;
  return { e, gallagher: gallagherLists(e, (l) => l.seats), parties: inParl.length, minMaj, top, topShare: (top.votes / e.valid) * 100, lost, turnout: e.turnoutPct };
}

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, ys, on) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = ys.map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(+b.dataset.year); });
  };
  mk("main", years(), setYear);
  mk("map", MAP_YEARS, (y) => { state.mapYear = y; sync(); drawMap(); });
}
function sync() {
  for (const [name, val] of [["main", state.year], ["map", state.mapYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (MAP_YEARS.includes(y)) { state.mapYear = y; if (mp) drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a25 = A.get(2025);
  const a21 = A.get(2021);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1918–2025", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Danmark 1,5 · Sverige 1,9 · Tyskland 3,5"),
    kpi("Laveste vei inn", "0,67 %", "stemmetallet for ett av 150 seter"),
    kpi("Partier i kammeret", `${a21.parties}`, `etter valget i 2021; ${a25.parties} i 2025`),
    kpi("Største parti 2025", `${fmt.dec1(a25.topShare)} %`, `${escapeHtml(a25.top.name)}: ${a25.top.seats} seter`),
  ]);
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const rule = e.year === 1918 ? "største brøk" : e.year <= 1933 ? "d'Hondt med listeforbindelser og lavere terskel" : e.year >= 1977 && e.year <= 2012 ? "d'Hondt, med listeforbindelser" : "d'Hondt";
  document.getElementById("rules-note").textContent = `${e.year}: ${e.seatsTotal} seter fordelt på landsbasis · ${rule} · terskel: én kvote (${fmt.dec1(100 / e.seatsTotal)} %).`;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 1.5 ? "svært lav skjevhet" : "lav skjevhet"),
    kpi("Partier i kammeret", a.parties, `minst ${a.minMaj} trengs for flertall`),
    kpi(`Største liste`, `${fmt.dec1(a.topShare)} %`, `${escapeHtml(a.top.name).slice(0, 40)}: ${a.top.seats} seter`),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", `${fmt.dec1(a.lost)} % av stemmene ga ikke sete`),
  ]);
  const t5 = allocate(e.lists, e.valid, { seats: e.seatsTotal, method: "dhondt", threshold: 0.05 });
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color: fcolor, label: (k) => fam(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  const f5 = famSeats(e, t5);
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: f5, caption: "Med 5 % sperregrense" });
  const keys = forder(new Set([...Object.keys(e.seats), ...Object.keys(f5)])).filter((k) => (e.seats[k] || 0) + (f5[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatchHtml(fcolor(k))}${fam(k).short} ${e.seats[k] || 0} / ${f5[k] || 0}</span>`).join("") + `<span class="muted">(faktisk / 5 %: ${Object.keys(t5).filter((n) => t5[n]).length} partier)</span>`;
  const rows = e.lists.filter((l) => l.votes / e.valid >= 0.005);
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: Math.min(170, w * 0.32), r: 40, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(r.votes / e.valid, r.seats / e.seatsTotal)) * 100;
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 5) * 5]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  const short = (n) => (n.length > 26 ? `${n.slice(0, 25)}…` : n);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").style("font-size", "11.5px").text((r) => short(r.name));
  g.append("path").attr("d", (r) => roundedBar(x(0), 3, x((r.votes / e.valid) * 100) - x(0), 8)).attr("fill", listColor).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 12, x((r.seats / e.seatsTotal) * 100) - x(0), 8)).attr("fill", listColor);
  g.append("text").attr("x", w - m.r + 6).attr("y", rowH / 2 + 4).attr("class", "label tabular").text((r) => r.seats);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatchHtml(listColor(r))}${escapeHtml(r.name)}</div>${ttRow("Stemmer", `${fmt.int(r.votes)} (${fmt.pct((r.votes / e.valid) * 100)})`)}${ttRow("Seter", `${r.seats} (${fmt.pct((r.seats / e.seatsTotal) * 100)})`)}${ttRow("Partifamilie", fam(r.fam).short)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Familie</th><th>Stemmer</th><th>%</th><th>Seter</th><th>Med 5 %</th></tr></thead><tbody>
    ${e.lists.map((l) => `<tr><td>${swatchHtml(listColor(l))}${escapeHtml(l.name)}</td><td>${fam(l.fam).short}</td><td>${fmt.int(l.votes)}</td><td>${fmt.dec1((l.votes / e.valid) * 100)}</td><td><strong>${l.seats}</strong></td><td>${t5[l.name] || 0}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td></td><td>${fmt.int(e.valid)}</td><td>100</td><td>${e.seatsTotal}</td><td>${e.seatsTotal}</td></tr></tbody></table>`;
}

// ---------- over tid ----------
const ANN = [{ x: 1959, text: "150 seter" }, { x: 1971, text: "Uten stemmeplikt" }];
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter på listenivå. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 5] },
  parties: { t: "Partier i kammeret", d: "Antall lister som fikk minst ett sete, og (stiplet) hvor mange av de største som trengs for flertall.", get: (a) => a.parties, f: (v) => Math.round(v), dom: [0, 20], extra: (a) => a.minMaj },
  largest: { t: "Største parti", d: "Stemmeandelen til den største listen.", get: (a) => a.topShare, f: (v) => `${Math.round(v)} %`, dom: [0, 40] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de stemmeberettigede som stemte. Stemmeplikten (opkomstplicht) ble opphevet i 1970.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [60, 100] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const list = [...A.values()];
  const series = [{ name: c.t, color: cssVar("--accent"), values: list.map((a) => ({ x: a.e.year, y: c.get(a) ?? null })) }];
  if (c.extra) series.push({ name: "Partier for flertall", color: cssVar("--text-3"), dashed: true, values: list.map((a) => ({ x: a.e.year, y: c.extra(a) })) });
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom, annotations: ANN, series,
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / a.e.seatsTotal) * 100 : ((a.e.votes[k] || 0) / a.e.valid) * 100;
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 80 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => fcolor(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 6 : 3) === 0 || i === years().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 3).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => fam(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatchHtml(fcolor(k))}${fam(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatchHtml(fcolor(k))}${escapeHtml(fam(k).short)}</span>`).join("");
}

// ---------- kommunekart ----------
let mp = null;
const md = (code) => K[String(state.mapYear)][code];
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OVR").sort((a, b) => b[1] - a[1])[0]?.[0];
function mapFill(id) {
  const d = md(id.replace(/^GM/, ""));
  if (!d) return neutral();
  const tot = sum(d.v);
  if (state.map.metric === "winner") return pcolor(topParty(d.v));
  if (state.map.metric === "share") return d3.interpolateRgb(neutral(), pcolor(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / tot) * 100) / mp.scaleMax));
  if (!d.el) return neutral();
  return d3.interpolateViridis(Math.max(0, Math.min(1, ((d.vo / d.el) * 100 - 60) / 35)));
}
function buildMap() {
  const host = document.getElementById("nl-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 600;
  const all = topojson.feature(topo, topo.objects.g2025).features;
  const projection = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: all });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over kommuner");
  const g = svg.append("g");
  const zoom = d3.zoom().scaleExtent([1, 16]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, path, zoom, width, height, scaleMax: 30 };
  drawMap();
}
function drawMap() {
  if (!mp) return;
  const feats = topojson.feature(topo, topo.objects[`g${state.mapYear}`]).features;
  mp.features = feats;
  mp.paths = mp.g.selectAll("path.kommune").data(feats, (f) => f.id).join("path").attr("class", "kommune").attr("d", mp.path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  document.getElementById("kom-list").innerHTML = feats.map((f) => `<option value="${escapeHtml(f.properties.n)}"></option>`).join("");
  const turnoutBtn = document.querySelector('[data-seg="mapmetric"] button[data-v="turnout"]');
  turnoutBtn.disabled = state.mapYear < 2023;
  if (turnoutBtn.disabled && state.map.metric === "turnout") { state.map.metric = "winner"; document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner")); }
  renderMapChips();
  mapRecolor();
}
function mapRecolor() {
  if (!mp) return;
  const vals = Object.values(K[String(state.mapYear)]).map((d) => ((d.v[state.map.party] || 0) / sum(d.v)) * 100).sort(d3.ascending);
  mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
  mp.paths.attr("fill", (f) => mapFill(f.id)).classed("selected", (f) => f.id === state.map.sel);
  mp.paths.filter((f) => f.id === state.map.sel).raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const d = md(f.id.replace(/^GM/, ""));
  if (!d) return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)}</div>Ingen data`, ev);
  const tot = sum(d.v);
  const [a, b] = Object.entries(d.v).filter(([k]) => k !== "OVR").sort((p, q) => q[1] - p[1]);
  tip.show(`<div class="tt-title">${escapeHtml(d.n)} · ${state.mapYear}</div>${ttRow(`${swatchHtml(pcolor(a[0]))}${party(a[0]).name}`, fmt.pct((a[1] / tot) * 100))}${b ? ttRow(`${swatchHtml(pcolor(b[0]))}${party(b[0]).name}`, fmt.pct((b[1] / tot) * 100)) : ""}${state.map.metric === "share" ? ttRow(`${swatchHtml(pcolor(state.map.party))}${party(state.map.party).name}`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${d.el ? ttRow("Valgdeltakelse", fmt.pct((d.vo / d.el) * 100)) : ""}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  if (state.map.metric === "winner") {
    const counts = {};
    for (const d of Object.values(K[String(state.mapYear)])) { const t = topParty(d.v); counts[t] = (counts[t] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${porder(Object.keys(counts)).map((k) => `<span>${swatchHtml(pcolor(k))}${party(k).name} (${counts[k]})</span>`).join("")}</div>`;
  } else if (state.map.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${pcolor(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>60 %</span><span>78 %</span><span>95 %</span></div>`;
  }
}
function mapDetail() {
  const id = state.map.sel;
  const d = id && md(id.replace(/^GM/, ""));
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  if (!d) { name.textContent = "Velg en kommune"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const tot = sum(d.v);
  name.textContent = `${d.n} · ${state.mapYear}`;
  sub.textContent = `${fmt.int(tot)} stemmer${d.el ? ` · valgdeltakelse ${fmt.dec1((d.vo / d.el) * 100)} %` : ""}`;
  const e = A.get(state.mapYear).e;
  const natP = {};
  for (const l of e.lists) if (l.party) natP[l.party] = (natP[l.party] || 0) + l.votes;
  const keys = porder(Object.keys(d.v)).filter((k) => d.v[k] / tot >= 0.015 && k !== "OVR");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 110, r: 54 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(d.v[k] / tot, (natP[k] || 0) / e.valid)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => party(k).name.replace("Forum voor Democratie", "FvD").replace("Nieuw Sociaal Contract", "NSC").replace("Partij voor de Dieren", "PvdD").slice(0, 16));
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((d.v[k] / tot) * 100) - x(0), 10)).attr("fill", pcolor);
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(((natP[k] || 0) / e.valid) * 100) - x(0), 5)).attr("fill", pcolor).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((d.v[k] / tot) * 100)} %`);
  note.textContent = "Tykk stolpe: andelen i kommunen. Tynn stolpe: andelen i hele landet.";
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  const avail = new Set(Object.values(K[String(state.mapYear)]).flatMap((d) => Object.keys(d.v)));
  const keys = MAIN.filter((k) => avail.has(k));
  if (!keys.includes(state.map.party)) state.map.party = keys[0];
  host.innerHTML = keys.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatchHtml(pcolor(k))}${party(k).name}</button>`).join("");
}
async function initMap() {
  [topo, K] = await Promise.all([fetch("data/kommunekart.json").then((r) => r.json()), fetch("data/kommuner.json").then((r) => r.json())]);
  bindSeg("mapmetric", (v) => { state.map.metric = v; renderMapChips(); mapRecolor(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    const f = mp.features.find((x) => x.properties.n.toLowerCase() === q) || mp.features.find((x) => x.properties.n.toLowerCase().includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = f.id;
    mapRecolor();
    const [[x0, y0], [x1, y1]] = mp.path.bounds(f);
    const k = Math.min(8, 0.15 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = (e) => ({ seats: +sim.seats.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = +sim.thr.value === 0 ? "ett sete" : `${fmt.dec1(+sim.thr.value)} %`;
  const rules = simRules(e);
  const res = allocate(e.lists, e.valid, rules);
  const S = rules.seats;
  const np = Object.values(res).filter((n) => n).length;
  const g = gallagherLists(e, (l) => res[l.name] || 0);
  const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(g), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi("Partier i kammeret", np, `faktisk: ${a.parties}`),
    kpi("Største parti", `${res[top]} av ${S}`, `${escapeHtml(top).slice(0, 34)} · faktisk ${e.lists.find((l) => l.name === top)?.seats ?? 0} av ${e.seatsTotal}`),
  ]);
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${e.lists.filter((l) => l.seats || res[l.name]).map((l) => `<tr><td>${swatchHtml(listColor(l))}${escapeHtml(l.name)}</td><td>${fmt.dec1((l.votes / e.valid) * 100)}</td><td>${l.seats}</td><td><strong>${res[l.name] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  const list = [...A.values()];
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (v) => Math.round(v), yDomain: [0, 20],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: list.map((x) => ({ x: x.e.year, y: x.parties })) },
      { name: "Simulert", color: cssVar("--accent"), values: list.map((x) => ({ x: x.e.year, y: Object.values(allocate(x.e.lists, x.e.valid, simRules(x.e))).filter((n) => n).length })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "seats", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.seats, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.seats.value = "150"; sim.method.value = "dhondt"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderSim(); }
async function main() {
  D = await fetch("data/nederland.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("nl-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (mp) buildMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (mp) { renderMapChips(); mapRecolor(); } });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
