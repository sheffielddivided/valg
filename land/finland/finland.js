// Finland-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { PS: "#4a6aa8", KOK: "#2b8fc0" };
const MAP_YEARS = [2015, 2019, 2023];
const DIST_YEARS = ["2003", "2007", "2011", "2015", "2019", "2023"];
const MAIN = ["KOK", "PS", "SDP", "KESK", "VIHR", "VAS", "RKP", "KD"];
const state = { year: 2023, distYear: "2023", mapYear: 2023, dispro: "gallagher", strength: "votes", map: { metric: "winner", party: "KESK", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const dname = (c) => D.districtsFi[c] ?? c;
const lostShare = (d) => (sum(Object.fromEntries(Object.entries(d.votes).filter(([k]) => !d.seats[k]))) / sum(d.votes)) * 100;

function analyze(e) {
  const votes = e.votes;
  const forPure = { ...votes };
  delete forPure.OTH;
  const pure = highestAverages(forPure, 200, { method: "dhondt", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  return { e, votes, total: sum(votes), pure, top, gallagher: gallagher(votes, e.seats), bonus: (e.seats[top] / 200) * 100 - (votes[top] / sum(votes)) * 100, turnout: e.turnout };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, ys, on) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = ys.map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(b.dataset.year); });
  };
  mk("main", years(), (y) => setYear(+y));
  mk("dist", DIST_YEARS, (y) => { state.distYear = y; sync(); renderDistricts(); });
  mk("map", MAP_YEARS, (y) => { state.mapYear = +y; sync(); drawMap(); });
}
function sync() {
  for (const [name, val] of [["main", String(state.year)], ["dist", state.distYear], ["map", String(state.mapYear)]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.getElementById("dist-year").textContent = state.distYear;
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (DIST_YEARS.includes(String(y))) { state.distYear = String(y); renderDistricts(); }
  if (MAP_YEARS.includes(y)) { state.mapYear = y; drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const d23 = D.byDistrict["2023"];
  const lap = d23["13"];
  const all = { votes: {}, lost: 0 };
  let tot = 0;
  for (const d of Object.values(d23)) { tot += sum(d.votes); all.lost += sum(Object.fromEntries(Object.entries(d.votes).filter(([k]) => !d.seats[k]))); }
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1919–2023", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Danmark 1,5 · Sverige 1,9 · Nederland 1,4"),
    kpi("Seter per valgkrets", "1–37", "Åland 1, Lappi 6, Uusimaa 37 (2023)"),
    kpi("Stemmer uten uttelling 2023", `${fmt.dec1((all.lost / tot) * 100)} %`, `${fmt.dec1(lostShare(lap))} % i Lappi`),
    kpi("Valgdeltakelse", `${Math.round(A.get(1962).turnout)} → ${Math.round(A.get(2023).turnout)} %`, "1962 og 2023"),
  ]);
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.year}: 200 seter · d'Hondt i valgkretser, valgforbund tillatt · ingen sperregrense eller utjevningsmandater.`;
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 2.5 ? "lav skjevhet" : "moderat skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / 200) * 100)} %`, `${e.seats[largest]} seter · landsdekkende: ${a.pure[largest] || 0}`),
    kpi("Partier i Eduskunta", Object.values(e.seats).filter((n) => n).length, "partifamilier med seter"),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", "finske statsborgere i Finland"),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Hele landet" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / hele landet)</span>';
  const rows = order(Object.keys(a.votes)).filter((k) => pct(a, k) >= 0.3 || e.seats[k]).map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 76, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / 200) * 100));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.s / 200) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "OTH" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / 200) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Hele landet (d'Hondt)", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti (ParlGov)</th><th>Stemmer %</th><th>Seter</th></tr></thead><tbody>${e.parties.map(([s, n, v, st]) => `<tr><td>${escapeHtml(s)} <span class="muted">${escapeHtml(n)}</span></td><td>${fmt.dec1(v)}</td><td>${st}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter nasjonalt. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 8] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn stemmer for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [-2, 8] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de stemmeberettigede finske statsborgerne bosatt i Finland som stemte.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [50, 90] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom,
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) ?? null })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / 200) * 100 : pct(a, k);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 70 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 6 : 3) === 0 || i === years().length - 1)));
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

// ---------- valgkretser ----------
function renderDistricts() {
  const bd = D.byDistrict[state.distYear];
  const rows = Object.entries(bd).map(([c, d]) => ({ c, n: sum(d.seats), lost: lostShare(d), d })).filter((r) => r.n > 1);
  const el = document.getElementById("dist-scatter");
  const w = widthOf(el);
  const h = Math.min(340, w * 0.6);
  const m = { l: 44, r: 16, t: 12, b: 36 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, 40]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 22]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(8));
  svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Seter i valgkretsen");
  const curve = d3.range(3, 40.5, 0.5).map((n) => [n, 75 / (n + 1)]);
  svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => y(Math.min(22, d[1])))(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.n)},${y(Math.min(22, r.lost))})`);
  g.append("circle").attr("r", 6).attr("fill", cssVar("--accent"));
  g.append("text").attr("class", "label").style("font-size", "10.5px").attr("x", 9).attr("y", 4).text((r) => dname(r.c));
  g.on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(dname(r.c))} · ${state.distYear}</div>${ttRow("Seter", r.n)}${ttRow("Stemmer uten uttelling", fmt.pct(r.lost))}${ttRow("Omtrentlig terskel", fmt.pct(75 / (r.n + 1)))}`, ev)).on("pointerleave", () => tip.hide());
  // kort per krets
  const host = document.getElementById("dist-grid");
  host.innerHTML = "";
  for (const [c, d] of Object.entries(bd).sort((p, q) => sum(q[1].seats) - sum(p[1].seats))) {
    const n = sum(d.seats);
    const V = sum(d.votes);
    const keys = order(Object.keys(d.votes)).filter((k) => k !== "OTH" && (d.votes[k] / V >= 0.02 || d.seats[k]));
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(dname(c))}</h3><div class="sub">${n} ${n === 1 ? "sete" : "seter"} · terskel ca. ${fmt.dec1(75 / (n + 1))} % · ${fmt.dec1(lostShare(d))} % tapt</div>`;
    host.appendChild(card);
    const cw = widthOf(card, 240) - 28;
    const rowH = 20;
    const mm = { l: 46, r: 26 };
    const s = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rowH + 2}`);
    const xx = d3.scaleLinear().domain([0, 60]).range([mm.l, cw - mm.r]);
    const gg = s.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 3, xx(Math.min(60, (d.votes[k] / V) * 100)) - xx(0), 6)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 10, xx(Math.min(60, ((d.seats[k] || 0) / n) * 100)) - xx(0), 6)).attr("fill", (k) => color(k));
    gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((k) => d.seats[k] || 0);
    gg.append("rect").attr("width", cw).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${escapeHtml(dname(c))}</div>${ttRow("Stemmer", fmt.pct((d.votes[k] / V) * 100))}${ttRow("Seter", `${d.seats[k] || 0} av ${n}`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- kart ----------
let mp = null;
const md = (id) => K[String(state.mapYear)][id];
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
function mapFill(f) {
  if (state.map.metric === "lost") {
    const d = D.byDistrict[String(state.mapYear)][f.id];
    return d ? d3.interpolateRgb(neutral(), cssVar("--warn"))(Math.min(1, lostShare(d) / 20)) : neutral();
  }
  const d = md(f.id);
  if (!d) return neutral();
  const tot = sum(d.v);
  if (state.map.metric === "winner") return color(topParty(d.v));
  if (state.map.metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / tot) * 100) / mp.scaleMax));
  return d.el ? d3.interpolateViridis(Math.max(0, Math.min(1, ((d.vo / d.el) * 100 - 55) / 30))) : neutral();
}
function buildMap() {
  const host = document.getElementById("fi-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 400;
  const height = Math.round(rect.height) || 660;
  const vp = topojson.feature(topo, topo.objects.vp).features;
  const projection = d3.geoTransverseMercator().rotate([-27, 0]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: vp });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Finland");
  const g = svg.append("g");
  const layer = g.append("g");
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.vp, (a, b) => a !== b)));
  const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, layer, mesh, path, zoom, width, height, scaleMax: 30, vp };
  drawMap();
}
function drawMap() {
  if (!mp) return;
  const feats = state.map.metric === "lost" ? mp.vp : topojson.feature(topo, topo.objects[`k${state.mapYear}`]).features;
  mp.features = feats;
  mp.paths = mp.layer.selectAll("path.kommune").data(feats, (f) => `${state.map.metric === "lost" ? "vp" : "k"}${f.id}`).join("path").attr("class", "kommune").attr("d", mp.path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  mp.mesh.raise();
  document.getElementById("kom-list").innerHTML = topojson.feature(topo, topo.objects[`k${state.mapYear}`]).features.map((f) => `<option value="${escapeHtml(f.properties.n)}"></option>`).join("");
  renderMapChips();
  mapRecolor();
}
function mapRecolor() {
  if (!mp) return;
  const vals = Object.values(K[String(state.mapYear)]).map((d) => ((d.v[state.map.party] || 0) / sum(d.v)) * 100).sort(d3.ascending);
  mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
  mp.paths.attr("fill", mapFill).classed("selected", (f) => f.id === state.map.sel);
  mp.paths.filter((f) => f.id === state.map.sel).raise();
  mp.mesh.raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  if (state.map.metric === "lost") {
    const d = D.byDistrict[String(state.mapYear)][f.id];
    return tip.show(`<div class="tt-title">${escapeHtml(dname(f.id))} · ${state.mapYear}</div>${ttRow("Seter", sum(d.seats))}${ttRow("Stemmer uten uttelling", fmt.pct(lostShare(d)))}`, ev);
  }
  const d = md(f.id);
  if (!d) return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)}</div>Ingen data`, ev);
  const tot = sum(d.v);
  const [a, b] = Object.entries(d.v).filter(([k]) => k !== "OTH").sort((p, q) => q[1] - p[1]);
  tip.show(`<div class="tt-title">${escapeHtml(d.n)} · ${state.mapYear}</div>${ttRow(`${swatch(a[0])}${info(a[0]).short}`, fmt.pct((a[1] / tot) * 100))}${b ? ttRow(`${swatch(b[0])}${info(b[0]).short}`, fmt.pct((b[1] / tot) * 100)) : ""}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${d.el ? ttRow("Valgdeltakelse", fmt.pct((d.vo / d.el) * 100)) : ""}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  if (state.map.metric === "winner") {
    const counts = {};
    for (const d of Object.values(K[String(state.mapYear)])) { const t = topParty(d.v); counts[t] = (counts[t] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else if (state.map.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
  } else if (state.map.metric === "turnout") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>55 %</span><span>70 %</span><span>85 %</span></div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${cssVar("--warn")})"></div><div class="grad-labels"><span>0 %</span><span>20 % av stemmene uten uttelling</span></div>`;
  }
}
function mapDetail() {
  const id = state.map.sel;
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  const isVp = state.map.metric === "lost";
  const d = id && (isVp ? D.byDistrict[String(state.mapYear)][id] : md(id));
  if (!d) { name.textContent = isVp ? "Velg en valgkrets" : "Velg en kommune"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const v = isVp ? d.votes : d.v;
  const tot = sum(v);
  name.textContent = `${isVp ? dname(id) : d.n} · ${state.mapYear}`;
  sub.textContent = isVp ? `${sum(d.seats)} seter · ${fmt.dec1(lostShare(d))} % av stemmene ga ikke sete` : `${fmt.int(tot)} stemmer${d.el ? ` · valgdeltakelse ${fmt.dec1((d.vo / d.el) * 100)} %` : ""}`;
  const nat = A.get(state.mapYear);
  const keys = order(Object.keys(v)).filter((k) => v[k] / tot >= 0.015 && k !== "OTH");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 76, r: 76 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k] / tot, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((v[k] / tot) * 100) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((v[k] / tot) * 100)} %${isVp ? ` · ${d.seats[k] || 0}` : ""}`);
  note.textContent = `Tykk stolpe: andelen her${isVp ? " (og seter)" : ""}. Tynn stolpe: andelen i hele landet.`;
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initMap() {
  [topo, K] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/kommuner.json").then((r) => r.json())]);
  bindSeg("mapmetric", (v) => { const was = state.map.metric === "lost"; state.map.metric = v; state.map.sel = was !== (v === "lost") ? null : state.map.sel; if (was !== (v === "lost")) drawMap(); else { renderMapChips(); mapRecolor(); } });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    const feats = topojson.feature(topo, topo.objects[`k${state.mapYear}`]).features;
    const f = feats.find((x) => x.properties.n.toLowerCase() === q) || feats.find((x) => x.properties.n.toLowerCase().includes(q));
    if (!f) return;
    ev.target.value = "";
    if (state.map.metric === "lost") { state.map.metric = "winner"; document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner")); drawMap(); }
    state.map.sel = f.id;
    mapRecolor();
    const [[x0, y0], [x1, y1]] = mp.path.bounds(f);
    const k = Math.min(8, 0.25 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
const distVotes = (y) => { const v = {}; for (const d of Object.values(D.byDistrict[y])) for (const [k, n] of Object.entries(d.votes)) v[k] = (v[k] || 0) + n; return v; };
function renderSim() {
  const y = sim.year.value;
  sim.thrOut.textContent = +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const v = distVotes(y);
  const V = sum(v);
  const act = {};
  for (const d of Object.values(D.byDistrict[y])) for (const [k, n] of Object.entries(d.seats)) act[k] = (act[k] || 0) + n;
  const res = simulate(D.byDistrict[y], simRules());
  const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(v, res)), `med dagens regler: ${fmt.dec1(gallagher(v, act))}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `faktisk ${act[top] || 0}`),
    kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(v).filter((k) => v[k] / V >= 0.01)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(((v[k] || 0) / V) * 100)}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: DIST_YEARS, tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 6],
    series: [
      { name: "Dagens regler", color: cssVar("--text-3"), dashed: true, values: DIST_YEARS.map((yy) => ({ x: yy, y: gallagher(distVotes(yy), simulate(D.byDistrict[yy], { system: "district", method: "dhondt", threshold: 0 })) })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: DIST_YEARS.map((yy) => ({ x: yy, y: gallagher(distVotes(yy), simulate(D.byDistrict[yy], simRules())) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...DIST_YEARS].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "district"; sim.method.value = "dhondt"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderDistricts(); renderSim(); }
async function main() {
  D = await fetch("data/finland.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("fi-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
