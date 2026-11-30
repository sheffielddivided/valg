// Italia-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { DX: "#5b6fb0", FI: "#4f8ee6", COM: "#e0444c" };
const COAL_COLORS = { PRO: "#e8505b", ULIVO: "#f08a24", UNIONE: "#f08a24", CSX: "#f08a24", POLO: "#1f61b8", CDL: "#1f61b8", CDX: "#1f61b8", PATTO: "#9bbbe0",
  LEGA: "#1e8a3a", RC: "#b5121b", UDC: "#9bbbe0", M5S: "#f2c200", MONTI: "#2fb5c8", LEU: "#b5121b", TERZO: "#2fb5c8", _: "#a6a6a6" };
const MAIN = ["COM", "PD", "CEN", "M5S", "FI", "LEGA", "DX"];
const ANN = [{ x: 1994, text: "Mattarellum" }, { x: 2006, text: "Porcellum" }, { x: 2018, text: "Rosatellum" }];
const state = { year: 2022, coalYear: 2022, mapYear: 2022, dispro: "gallagher", strength: "votes", map: { metric: "winner", level: "regioni", party: "DX", sel: null } };
let D; let PV; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const regName = (r) => r.split("/")[0];

function analyze(e) {
  const votes = e.votes;
  const total = sum(votes);
  const forPure = { ...votes };
  delete forPure.OTH;
  const pure = highestAverages(forPure, e.seatsTotal, { method: "sainte-lague", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  let coal = null;
  if (e.coalitions) {
    const c = e.coalitions;
    const cv = sum(c.votes);
    const w = Object.keys(c.names).sort((a, b) => (c.seats[b] || 0) - (c.seats[a] || 0))[0];
    coal = { w, vs: ((c.votes[w] || 0) / cv) * 100, ss: ((c.seats[w] || 0) / e.seatsTotal) * 100 };
  }
  return {
    e, votes, total, pure, top, coal, gallagher: gallagher(votes, e.seats),
    bonus: (e.seats[top] / e.seatsTotal) * 100 - ((votes[top] || 0) / total) * 100,
    turnout: e.eligible ? (e.voters / e.eligible) * 100 : null,
  };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, ys, on) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = ys.map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(+b.dataset.year); });
  };
  mk("main", years(), setYear);
  mk("coal", years().filter((y) => y >= 1994), (y) => { state.coalYear = y; sync(); renderCoal(); });
  mk("map", years(), (y) => { state.mapYear = y; if (![2013, 2018, 2022].includes(y)) state.map.level = "regioni"; syncLevel(); sync(); mapRecolor(); });
}
function sync() {
  for (const [name, val] of [["main", state.year], ["coal", state.coalYear], ["map", state.mapYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.getElementById("coal-year").textContent = state.coalYear;
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (y >= 1994) state.coalYear = y;
  state.mapYear = y;
  if (![2013, 2018, 2022].includes(y)) state.map.level = "regioni";
  syncLevel();
  sync();
  renderYear();
  renderCoal();
  mapRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const first = list.filter((a) => a.e.year <= 1992);
  const second = list.filter((a) => a.e.year >= 1994);
  const a13 = A.get(2013);
  const a22 = A.get(2022);
  kpiHost("hero-kpis", [
    kpi("Gallagher 1948–1992 / 1994–2022", `${fmt.dec1(d3.mean(first, (a) => a.gallagher))} / ${fmt.dec1(d3.mean(second, (a) => a.gallagher))}`, "før og etter valgreformene"),
    kpi("Flertallsbonus 2013", `${fmt.dec1(a13.coal.vs)} % → ${a13.e.coalitions.seats.CSX}`, "Italia Bene Comune: stemmer og seter (inkl. utlandet)"),
    kpi("Sentrum-høyre 2022", `${fmt.dec1(a22.coal.vs)} → ${fmt.dec1(a22.coal.ss)} %`, `${a22.e.coalitions.seats.CDX} av 400 seter`),
    kpi("Valgdeltakelse", `${Math.round(A.get(1958).turnout)} → ${Math.round(a22.turnout)} %`, "1958 og 2022"),
  ]);
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.year}: ${e.seatsTotal} seter · ${e.system}.`;
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 4 ? "lav skjevhet" : a.gallagher < 8 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største familie (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / e.seatsTotal) * 100)} %`, `${e.seats[largest]} seter`),
    a.coal ? kpi(`Vinnerkoalisjon`, `${fmt.dec1(a.coal.vs)} → ${fmt.dec1(a.coal.ss)} %`, escapeHtml(e.coalitions.names[a.coal.w])) : kpi("Største liste", escapeHtml(e.lists[0][0]).slice(0, 26), `${fmt.dec1((e.lists[0][1] / a.total) * 100)} % av listestemmene`),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", "av de stemmeberettigede"),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Proporsjonalt" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';
  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(e.seats)])).filter((k) => pct(a, k) >= 0.3 || e.seats[k]).map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 86, r: 52, t: 6, b: 22 };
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
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "OTH" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Listestemmer", `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / e.seatsTotal) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("list-table").innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Stemmer</th><th>%</th></tr></thead><tbody>${e.lists.map(([n, v, f]) => `<tr><td>${swatch(f)}${escapeHtml(n)}</td><td>${fmt.int(v)}</td><td>${fmt.dec1((v / a.total) * 100)}</td></tr>`).join("")}</tbody></table>`;
  document.getElementById("party-table").innerHTML = `<table class="data"><thead><tr><th>Parti (ParlGov)</th><th>Seter</th></tr></thead><tbody>${[...e.pgParties].sort((p, q) => q[3] - p[3]).map(([s, n, , st]) => `<tr><td>${escapeHtml(s)} <span class="muted">${escapeHtml(n)}</span></td><td>${st}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom listestemmer og seter. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 20] },
  bonus: { t: "Bonus til største partifamilie", d: "Prosentpoeng flere seter enn stemmer for partifamilien med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v))} pp`, dom: [-5, 25] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de stemmeberettigede som stemte (i Italia, uten utenlandskretsen).", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [55, 100] },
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
  const m = { l: 40, r: w > 560 ? 84 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 4 : 2) === 0 || i === years().length - 1)));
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
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "listestemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- koalisjoner ----------
function renderCoal() {
  const a = A.get(state.coalYear);
  const e = a.e;
  const c = e.coalitions;
  document.getElementById("coal-sys").textContent = e.system;
  const cv = sum(c.votes);
  const keys = [...Object.keys(c.names), ...(c.votes._ || c.seats._ ? ["_"] : [])];
  const rows = keys.map((k) => ({ k, name: k === "_" ? "Andre lister" : c.names[k], v: ((c.votes[k] || 0) / cv) * 100, s: ((c.seats[k] || 0) / e.seatsTotal) * 100, n: c.seats[k] || 0 }));
  const el = document.getElementById("coal-bars");
  const w = widthOf(el);
  const rowH = 46;
  const m = { l: 8, r: 70 };
  const svg = svgIn(el, w, rows.length * rowH + 24);
  const x = d3.scaleLinear().domain([0, 70]).range([m.l, w - m.r]);
  svg.append("line").attr("x1", x(50)).attr("x2", x(50)).attr("y1", 0).attr("y2", rows.length * rowH).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  svg.append("text").attr("class", "label").style("font-size", "10px").attr("x", x(50) + 4).attr("y", rows.length * rowH + 14).text("50 %");
  const g = svg.selectAll("g.r").data(rows).join("g").attr("class", "r").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  const col = (k) => (isDark() && k === "CDX" ? "#4f8ee6" : COAL_COLORS[k] || "#999");
  g.append("text").attr("class", "label").attr("x", m.l).attr("y", 12).text((r) => r.name);
  g.append("path").attr("d", (r) => roundedBar(x(0), 18, x(Math.min(70, r.v)) - x(0), 10)).attr("fill", (r) => col(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 30, x(Math.min(70, r.s)) - x(0), 10)).attr("fill", (r) => col(r.k));
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 6).attr("y", 34).text((r) => `${r.n} seter`);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(r.name)} · ${e.year}</div>${ttRow("Listestemmer", fmt.pct(r.v))}${ttRow("Seter", `${r.n} (${fmt.pct(r.s)})`)}${ttRow("Forskjell", `${fmt.signed(Math.round(r.s - r.v))} pp`)}`, ev))
    .on("pointerleave", () => tip.hide());
  const list = [...A.values()].filter((x) => x.coal);
  lineChart(document.getElementById("coal-chart"), {
    xs: list.map((x) => x.e.year), tip, yFormat: (v) => `${Math.round(v)} %`, yDomain: [20, 70], refLine: 50,
    onClick: (y) => { state.coalYear = y; sync(); renderCoal(); },
    series: [
      { name: "Stemmer", color: cssVar("--accent"), dashed: true, opacity: 0.7, dots: false, values: list.map((x) => ({ x: x.e.year, y: x.coal.vs })) },
      { name: "Seter", color: cssVar("--accent"), width: 2.5, values: list.map((x) => ({ x: x.e.year, y: x.coal.ss })) },
    ],
  });
}

// ---------- kart ----------
let mp = null;
const unitData = (id) => {
  if (state.map.level === "province") {
    const P = PV[String(state.mapYear)] || {};
    if (P[id]) return P[id];
    const f = mp.features.province.find((q) => q.id === id);
    return f ? A.get(state.mapYear).e.regions[f.properties.reg] : null; // Sardinia og Valle d'Aosta: regiontall
  }
  return A.get(state.mapYear).e.regions[id];
};
const topFam = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
function mapFill(id) {
  const d = unitData(id);
  if (!d || !d.valid) return neutral();
  if (state.map.metric === "winner") return color(topFam(d.votes));
  if (state.map.metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.votes[state.map.party] || 0) / d.valid) * 100) / mp.scaleMax));
  const t = d.eligible ? (d.voters / d.eligible) * 100 : null;
  return t == null ? neutral() : d3.interpolateViridis(Math.max(0, Math.min(1, (t - 50) / 50)));
}
function buildMap() {
  const host = document.getElementById("it-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 600;
  const features = { regioni: topojson.feature(topo, topo.objects.regioni).features, province: topojson.feature(topo, topo.objects.province).features };
  const projection = d3.geoConicConformal().rotate([-12.5, 0]).parallels([38, 46]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: features.regioni });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Italia");
  const g = svg.append("g");
  const layer = g.append("g");
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.regioni, (a, b) => a !== b)));
  const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, layer, mesh, path, features, width, height, scaleMax: 40 };
  drawUnits();
}
function drawUnits() {
  mp.level = state.map.level;
  const feats = mp.features[state.map.level];
  mp.paths = mp.layer.selectAll("path.kommune").data(feats, (f) => f.id).join("path").attr("class", "kommune").attr("d", mp.path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  mp.mesh.raise();
  mapRecolor();
}
function unitName(f) { return state.map.level === "province" ? f.properties.navn : regName(f.id); }
function mapRecolor() {
  if (!mp) return;
  if (mp.level !== state.map.level) { mp.level = state.map.level; drawUnits(); return; }
  const vals = mp.features[state.map.level].map((f) => unitData(f.id)).filter((d) => d && d.valid).map((d) => ((d.votes[state.map.party] || 0) / d.valid) * 100).sort(d3.ascending);
  mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.95) || 10) / 10) * 10);
  mp.paths.attr("fill", (f) => mapFill(f.id)).classed("selected", (f) => f.id === state.map.sel);
  mp.paths.filter((f) => f.id === state.map.sel).raise();
  mp.mesh.raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const d = unitData(f.id);
  if (!d || !d.valid) return tip.show(`<div class="tt-title">${escapeHtml(unitName(f))}</div>Ingen data`, ev);
  const t = topFam(d.votes);
  tip.show(`<div class="tt-title">${escapeHtml(unitName(f))} · ${state.mapYear}</div>${ttRow(`${swatch(t)}${info(t).short}`, fmt.pct((d.votes[t] / d.valid) * 100))}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((d.votes[state.map.party] || 0) / d.valid) * 100)) : ""}${d.eligible ? ttRow("Valgdeltakelse", fmt.pct((d.voters / d.eligible) * 100)) : ""}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  const feats = mp.features[state.map.level];
  if (state.map.metric === "winner") {
    const counts = {};
    for (const f of feats) { const d = unitData(f.id); if (d && d.valid) { const t = topFam(d.votes); counts[t] = (counts[t] || 0) + 1; } }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else if (state.map.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>50 %</span><span>75 %</span><span>100 %</span></div>`;
  }
  if (state.map.level === "province") lg.innerHTML += '<p class="small muted" style="margin:4px 0 0">Sardinia og Valle d\'Aosta vises med regiontallene.</p>';
}
function mapDetail() {
  const id = state.map.sel;
  const f = id && mp.features[state.map.level].find((q) => q.id === id);
  const d = f && unitData(id);
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  if (!d || !d.valid) { name.textContent = state.map.level === "province" ? "Velg en provins" : "Velg en region"; sub.textContent = "Klikk i kartet."; el.innerHTML = ""; note.textContent = ""; return; }
  name.textContent = `${unitName(f)} · ${state.mapYear}`;
  sub.textContent = `${fmt.int(d.valid)} listestemmer${d.eligible ? ` · valgdeltakelse ${fmt.dec1((d.voters / d.eligible) * 100)} %` : ""}`;
  const nat = A.get(state.mapYear);
  const keys = order(Object.keys(d.votes)).filter((k) => d.votes[k] / d.valid >= 0.01);
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 86, r: 54 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(d.votes[k] / d.valid, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((d.votes[k] / d.valid) * 100) - x(0), 11)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 17, x(pct(nat, k)) - x(0), 6)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 17).text((k) => `${fmt.dec1((d.votes[k] / d.valid) * 100)} %`);
  note.textContent = "Tykk stolpe: andelen her. Tynn stolpe: andelen i hele landet.";
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
function syncLevel() {
  const ok = [2013, 2018, 2022].includes(state.mapYear);
  document.querySelectorAll('[data-seg="maplevel"] button').forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.v === state.map.level);
    if (b.dataset.v === "province") b.disabled = !ok;
  });
}
async function initMap() {
  [topo, PV] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/provinser.json").then((r) => r.json())]);
  renderMapChips();
  bindSeg("mapmetric", (v) => { state.map.metric = v; renderMapChips(); mapRecolor(); });
  bindSeg("maplevel", (v) => { state.map.level = v; state.map.sel = null; syncLevel(); mapRecolor(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  syncLevel();
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  const res = simulate(e, simRules());
  const total = sum(res);
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const maj = Math.floor(total / 2) + 1;
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største familie (${info(largest).short})`, `${res[largest]} seter`, `${fmt.dec1((res[largest] / total) * 100)} % · faktisk ${e.seats[largest] || 0}`),
    kpi("Flertall alene?", res[largest] >= maj ? "Ja" : "Nei", res[largest] >= maj ? `${res[largest] - maj + 1} over grensen på ${maj}` : `${maj - res[largest]} fra flertall (${maj})`),
  ]);
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Partifamilie</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null], annotations: ANN,
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((x) => ({ x: x.e.year, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: [...A.values()].map((x) => ({ x: x.e.year, y: gallagher(x.votes, simulate(x.e, simRules())) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "national"; sim.method.value = "hare"; sim.thr.value = 3; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderCoal(); renderSim(); }
async function main() {
  D = await fetch("data/italia.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("it-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (mp) { mp.level = null; buildMap(); } } }, 150);
  });
  document.addEventListener("themechange", () => { renderMapChips(); renderAll(); mapRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
