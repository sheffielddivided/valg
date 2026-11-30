// Tyskland-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, RULES_2025 } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { CDU: "#9a9a9a", KPD: "#c04040", SSW: "#4a7fd0", NPD: "#a07a50" };
const MAIN = ["LINKE", "BSW", "SPD", "GRUENE", "FDP", "CDU", "CSU", "AFD", "FW"];
const state = { year: 2025, landYear: 2025, dispro: "gallagher", strength: "votes", wk: { year: "2025", metric: "winner", party: "AFD", sel: null } };
let D; let W; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);

function analyze(e) {
  const votes = e.votes2;
  const total = e.valid2;
  const forPure = { ...votes };
  delete forPure.andre;
  const pure = highestAverages(forPure, e.seatsTotal, { method: "sainte-lague", firstDivisor: 1 });
  const moved = d3.sum(Object.keys({ ...e.seats, ...pure }), (k) => Math.max(0, (e.seats[k] || 0) - (pure[k] || 0)));
  const wasted = (Object.entries(votes).filter(([k]) => !e.seats[k]).reduce((a, [, n]) => a + n, 0) / total) * 100;
  return { e, votes, total, pure, moved, wasted, gallagher: gallagher(votes, e.seats), turnout: (e.voters / e.eligible) * 100 };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  for (const [name, key] of [["main", "year"], ["land", "landYear"]]) {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = years().map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      if (name === "main") setYear(+b.dataset.year);
      else { state.landYear = +b.dataset.year; sync(); renderLander(); }
    });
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
  document.querySelectorAll('[data-picker="land"] button').forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === state.landYear));
  document.querySelectorAll('[data-picker="wk"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.y === state.wk.year));
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.landYear = y;
  if (y === 2021 || y === 2025) state.wk.year = String(y);
  sync();
  renderYear();
  renderLander();
  wkRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const worst = d3.greatest(list, (a) => a.wasted);
  const big = d3.greatest(list, (a) => a.e.seatsTotal - a.e.nominal);
  const orphans = Object.values(W["2025"]).filter((d) => d.elected == null).length;
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks, snitt 1949–2025", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Danmark 1,5 · Sverige 1,9 · Spania 6,5"),
    kpi("Mest stemmer uten uttelling", `${fmt.dec1(worst.wasted)} %`, `i ${worst.e.year}, under sperregrensen`),
    kpi("Største Bundestag", big.e.seatsTotal, `i ${big.e.year}, normstørrelse ${big.e.nominal}`),
    kpi("Kretsvinnere uten sete 2025", orphans, "etter reformen som låste Bundestag til 630"),
  ].join("");
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const method = e.year <= 1983 ? "d'Hondt" : e.year <= 2005 ? "største brøk (Hare/Niemeyer)" : "Sainte-Laguë/Schepers";
  document.getElementById("rules-note").textContent = `${e.year}: ${e.seatsTotal} seter (normstørrelse ${e.nominal}) · ${method} · 5 % sperregrense${e.year === 1949 ? " per delstat" : ""} eller tre kretsseire${e.year >= 2013 && e.year <= 2021 ? " · utjevning av overheng" : ""}${e.year === 2025 ? " · fast størrelse, ingen overheng" : ""}.`;
  const largest = Object.keys(e.seats).sort((x, y) => e.seats[y] - e.seats[x])[0];
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 2 ? "svært lav skjevhet" : a.gallagher < 5 ? "lav skjevhet" : "moderat skjevhet"),
    kpi("Stemmer uten uttelling", `${fmt.dec1(a.wasted)} %`, "partier som ikke fikk seter"),
    kpi("Bundestags størrelse", e.seatsTotal, e.seatsTotal > e.nominal ? `${e.seatsTotal - e.nominal} over normstørrelsen ${e.nominal}` : `normstørrelse ${e.nominal}`),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / e.seatsTotal) * 100)} %`, `${e.seatsWk[largest] || 0} kretsseter`),
  ].join("");
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Uten sperregrense" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';

  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(e.seats)])).filter((k) => pct(a, k) >= 0.5 || e.seats[k])
    .map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 52, r: 52, t: 6, b: 22 };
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
    .text((r) => (r.k === "andre" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Annenstemmer", `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / e.seatsTotal) * 100)})`)}
      ${ttRow("Kretsseter", e.seatsWk[r.k] || 0)}${r.k === "andre" ? "" : ttRow("Uten sperregrense", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Førstestemmer</th><th>Annenstemmer</th><th>%</th><th>Kretsseter</th><th>Listeseter</th><th>Seter</th></tr></thead><tbody>
    ${[...rows].sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(e.votes1[r.k] || 0)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1(pct(a, r.k))}</td><td>${e.seatsWk[r.k] || 0}</td><td>${e.seatsList[r.k] || 0}</td><td><strong>${r.s}</strong></td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td></td><td>${fmt.int(a.total)}</td><td>100</td><td>${d3.sum(Object.values(e.seatsWk))}</td><td>${d3.sum(Object.values(e.seatsList))}</td><td>${e.seatsTotal}</td></tr></tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "0 betyr at seteandelene speiler annenstemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 10] },
  wasted: { t: "Stemmer uten uttelling", d: "Andelen av annenstemmene som gikk til partier uten seter, nesten alltid på grunn av sperregrensen.", get: (a) => a.wasted, f: (v) => `${Math.round(v)} %`, dom: [0, 18] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de stemmeberettigede som stemte.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [65, 95] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom,
    annotations: [{ x: 1990, text: "Gjenforening" }, { x: 2013, text: "Utjevning" }, { x: 2025, text: "Reform" }],
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderSize() {
  const el = document.getElementById("size-chart");
  const rows = [...A.values()].map((a) => ({ y: a.e.year, nominal: a.e.nominal, extra: Math.max(0, a.e.seatsTotal - a.e.nominal), total: a.e.seatsTotal }));
  const w = widthOf(el);
  const h = 280;
  const m = { l: 44, r: 12, t: 12, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(years()).range([m.l, w - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([0, 760]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => w > 640 || i % 3 === 0)));
  const base = cssVar("--text-3");
  const extra = cssVar("--warn");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.y)},0)`);
  g.append("rect").attr("width", x.bandwidth()).attr("y", (r) => y(r.nominal)).attr("height", (r) => y(0) - y(r.nominal)).attr("fill", base).attr("opacity", 0.5);
  g.append("rect").attr("width", x.bandwidth()).attr("y", (r) => y(r.total)).attr("height", (r) => Math.max(0, y(r.nominal) - y(r.total) - 1)).attr("fill", extra);
  g.filter((r) => r.extra >= 10 && x.bandwidth() >= 22).append("text").attr("class", "label").style("font-size", "10.5px").attr("text-anchor", "middle").attr("x", x.bandwidth() / 2).attr("y", (r) => y(r.total) - 4).text((r) => `+${r.extra}`);
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${r.y}</div>${ttRow("Seter", r.total)}${ttRow("Normstørrelse", r.nominal)}${ttRow("Ekstra seter", r.extra)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("size-legend").innerHTML = `<span>${swatchHtml(base)}Normstørrelse</span><span>${swatchHtml(extra)}Overhengs- og utjevningsseter</span>`;
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = ["KPD", "LINKE", "BSW", "SPD", "GRUENE", "SSW", "FDP", "ZENTRUM", "CDU", "CSU", "BP", "DP", "BHE", "WAV", "FW", "AFD", "NPD", "REP", "andre"];
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    let rest = 100;
    for (const k of keys.slice(0, -1)) { o[k] = useSeats ? ((a.e.seats[k] || 0) / a.e.seatsTotal) * 100 : pct(a, k); rest -= o[k]; }
    o.andre = Math.max(0, rest);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 46 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 5 : 2) === 0 || i === years().length - 1)));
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
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "annenstemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- delstater ----------
function renderLander() {
  const e = A.get(state.landYear).e;
  const host = document.getElementById("land-grid");
  host.innerHTML = "";
  for (const land of D.lander) {
    const l = e.lander[land];
    if (!l) continue;
    const seatsTot = d3.sum(Object.values(l.seats));
    const keys = order(Object.keys(l.votes2)).filter((k) => k !== "andre" && ((l.votes2[k] / l.valid2) >= 0.03 || l.seats[k]));
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(land)}</h3><div class="sub">${seatsTot} seter · ${d3.sum(Object.values(l.seatsWk))} valgkretser</div>`;
    host.appendChild(card);
    const w = widthOf(card, 240) - 28;
    const rowH = 22;
    const m = { l: 44, r: 54 };
    const svg = d3.select(card).append("svg").attr("viewBox", `0 0 ${w} ${keys.length * rowH + 2}`);
    const x = d3.scaleLinear().domain([0, 60]).range([m.l, w - m.r]);
    const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    g.append("text").attr("x", m.l - 6).attr("y", 14).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    g.append("path").attr("d", (k) => roundedBar(x(0), 3, x(Math.min(60, (l.votes2[k] / l.valid2) * 100)) - x(0), 7)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    g.append("path").attr("d", (k) => roundedBar(x(0), 11, x(Math.min(60, ((l.seats[k] || 0) / seatsTot) * 100)) - x(0), 7)).attr("fill", (k) => color(k));
    g.append("text").attr("x", w - m.r + 6).attr("y", 14).attr("class", "label tabular").style("font-size", "11px").text((k) => `${l.seats[k] || 0} (${l.seatsWk[k] || 0})`);
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${escapeHtml(land)}</div>${ttRow("Annenstemmer", fmt.pct((l.votes2[k] / l.valid2) * 100))}${ttRow("Seter", l.seats[k] || 0)}${ttRow("Kretsseter", l.seatsWk[k] || 0)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- valgkretskart ----------
let wm = null;
const wd = (code) => W[state.wk.year][code];
const top = (o) => Object.entries(o).filter(([k]) => k !== "andre").sort((a, b) => b[1] - a[1])[0]?.[0];
function wkFill(code) {
  const d = wd(code);
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (!d) return neutral;
  const mt = state.wk.metric;
  if (mt === "winner") return color(d.winner);
  if (mt === "second") return color(top(d.v2));
  if (mt === "share") {
    const tot = d3.sum(Object.values(d.v2));
    return d3.interpolateRgb(neutral, color(state.wk.party))(Math.min(1, ((d.v2[state.wk.party] || 0) / tot) * 100 / wm.scaleMax));
  }
  if (state.wk.year !== "2025") return neutral;
  return d.elected == null ? color(d.winner) : neutral;
}
function buildWkMap() {
  const host = document.getElementById("wk-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 620;
  const features = topojson.feature(topo, topo.objects.kretser).features;
  const projection = d3.geoConicConformal().rotate([-10.4, 0]).parallels([48, 54]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over valgkretser");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => wkTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.wk.sel = f.id; wkRecolor(); });
  const mesh = g.append("path").attr("class", "distrikt")
    .attr("d", path(topojson.mesh(topo, topo.objects.kretser, (a, b) => a !== b && a.properties.land !== b.properties.land)));
  const zoom = d3.zoom().scaleExtent([1, 30]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  wm = { svg, g, paths, mesh, path, zoom, features, width, height, scaleMax: 30 };
  wkRecolor();
}
function zoomTo(ids) {
  const fs = wm.features.filter((f) => ids.includes(f.id));
  if (!fs.length) return;
  const [[x0, y0], [x1, y1]] = wm.path.bounds({ type: "FeatureCollection", features: fs });
  const k = Math.min(30, 0.85 / Math.max((x1 - x0) / wm.width, (y1 - y0) / wm.height));
  wm.svg.transition().duration(600).call(wm.zoom.transform, d3.zoomIdentity.translate(wm.width / 2, wm.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}
function wkRecolor() {
  if (!wm) return;
  sync();
  const vals = Object.values(W[state.wk.year]).map((d) => ((d.v2[state.wk.party] || 0) / d3.sum(Object.values(d.v2))) * 100).sort(d3.ascending);
  wm.scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
  wm.paths.attr("fill", (f) => wkFill(f.id)).classed("selected", (f) => f.id === state.wk.sel);
  wm.paths.filter((f) => f.id === state.wk.sel).raise();
  wm.mesh.raise();
  wkLegend();
  wkDetail();
}
function wkTip(ev, code) {
  const d = wd(code);
  const n = W.names[code];
  if (!d) return;
  const t1 = d3.sum(Object.values(d.v1));
  const t2 = d3.sum(Object.values(d.v2));
  tip.show(`<div class="tt-title">${code} ${escapeHtml(n?.navn ?? "")}</div>
    ${ttRow(`Kretsvinner ${swatch(d.winner)}${info(d.winner).short}`, fmt.pct((d.v1[d.winner] / t1) * 100))}
    ${ttRow(`Annenstemmer ${swatch(top(d.v2))}${info(top(d.v2)).short}`, fmt.pct((d.v2[top(d.v2)] / t2) * 100))}
    ${state.wk.year === "2025" && d.elected == null ? '<div style="margin-top:4px">Vinneren fikk ikke sete.</div>' : ""}`, ev);
}
function wkLegend() {
  const lg = document.getElementById("wk-legend");
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  const data = Object.values(W[state.wk.year]);
  if (state.wk.metric === "winner" || state.wk.metric === "second") {
    const counts = {};
    for (const d of data) { const k = state.wk.metric === "winner" ? d.winner : top(d.v2); counts[k] = (counts[k] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else if (state.wk.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral},${color(state.wk.party)})"></div><div class="grad-labels"><span>0 %</span><span>${wm.scaleMax} % eller mer</span></div><p class="small muted" style="margin:4px 0 0">Andel av annenstemmene i kretsen.</p>`;
  } else if (state.wk.year !== "2025") {
    lg.innerHTML = '<p class="small muted">Gjelder bare 2025. Før reformen fikk alle kretsvinnere sete.</p>';
  } else {
    const counts = {};
    for (const d of data) if (d.elected == null) counts[d.winner] = (counts[d.winner] || 0) + 1;
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div><p class="small muted" style="margin:4px 0 0">Kretser der vinneren ikke fikk sete fordi partiets annenstemmer i delstaten ikke dekket alle kretsseirene.</p>`;
  }
}
function wkDetail() {
  const code = state.wk.sel;
  const name = document.getElementById("wk-name");
  const sub = document.getElementById("wk-sub");
  const el = document.getElementById("wk-bars");
  const note = document.getElementById("wk-note");
  if (!code) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk etter et navn."; el.innerHTML = ""; note.textContent = ""; return; }
  const d = wd(code);
  const n = W.names[code];
  const t1 = d3.sum(Object.values(d.v1));
  const t2 = d3.sum(Object.values(d.v2));
  name.textContent = `${code} ${n?.navn ?? ""} · ${state.wk.year}`;
  sub.textContent = `${fmt.int(d.eligible || 0)} stemmeberettigede`;
  const keys = order(new Set([...Object.keys(d.v1), ...Object.keys(d.v2)])).filter((k) => (d.v1[k] || 0) / t1 >= 0.02 || (d.v2[k] || 0) / t2 >= 0.02);
  const w = widthOf(el);
  const rowH = 30;
  const m = { l: 52, r: 110 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max((d.v1[k] || 0) / t1, (d.v2[k] || 0) / t2)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", (k) => (k === d.winner ? "label-strong" : "label")).attr("x", m.l - 8).attr("y", 18).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x(((d.v1[k] || 0) / t1) * 100) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(((d.v2[k] || 0) / t2) * 100) - x(0), 10)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 18).text((k) => `${fmt.dec1(((d.v1[k] || 0) / t1) * 100)} / ${fmt.dec1(((d.v2[k] || 0) / t2) * 100)} %`);
  const orphan = state.wk.year === "2025" && d.elected == null;
  note.innerHTML = `Mørk stolpe: førstestemmer (kandidat). Lys stolpe: annenstemmer (parti). Kretsen ble vunnet av ${info(d.winner).name} med ${fmt.pct((d.v1[d.winner] / t1) * 100)}.${orphan ? " <strong>Vinneren fikk ikke sete i Bundestag.</strong>" : ""}`;
}
function renderWkChips() {
  const host = document.getElementById("wk-chips");
  host.hidden = state.wk.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.wk.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initWk() {
  topo = await fetch("data/valgkretskart.json").then((r) => r.json());
  document.getElementById("wk-list").innerHTML = Object.entries(W.names).map(([c, n]) => `<option value="${escapeHtml(n.navn)}"></option>`).join("");
  renderWkChips();
  bindSeg("wkmetric", (v) => { state.wk.metric = v; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.wk.party = b.dataset.k; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q) return;
    const hit = Object.entries(W.names).find(([, n]) => n.navn.toLowerCase() === q) || Object.entries(W.names).find(([, n]) => n.navn.toLowerCase().includes(q));
    if (hit) { state.wk.sel = hit[0]; ev.target.value = ""; wkRecolor(); zoomTo([hit[0]]); }
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !wm) return;
    const z = b.dataset.zoom;
    if (z === "in") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 2);
    if (z === "out") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 0.5);
    if (z === "reset") wm.svg.transition().duration(500).call(wm.zoom.transform, d3.zoomIdentity);
    if (z === "berlin") zoomTo(wm.features.filter((f) => f.properties.land === "11").map((f) => f.id));
    if (z === "ruhr") zoomTo(["107", "112", "113", "114", "115", "116", "117", "118", "119", "120", "121", "122", "123", "138", "139", "140", "141", "142", "143"]);
  });
  buildWkMap();
}

// ---------- simulator ----------
const sim = {};
function simRules(e) {
  const s = sim.seats.value;
  return {
    seats: s === "nominal" ? e.nominal : s === "actual" ? e.seatsTotal : +s,
    threshold: +sim.thr.value / 100, basicMandates: +sim.basic.value, minorityExempt: true, method: sim.method.value,
  };
}
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  const rules = simRules(e);
  const res = simulate(e, rules);
  const total = d3.sum(Object.values(res));
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const moved = d3.sum(Object.keys({ ...res, ...e.seats }), (k) => Math.max(0, ((res[k] || 0) / total - (e.seats[k] || 0) / e.seatsTotal) * total));
  sim.kpis.innerHTML = [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi("Bundestags størrelse", total, `faktisk: ${e.seatsTotal}`),
    kpi(`Største parti (${info(largest).short})`, `${res[largest]} seter`, `${fmt.dec1((res[largest] / total) * 100)} % av setene · ${Math.round(moved)} seter flyttet`),
  ].join("");
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes).filter((k) => k !== "andre" && pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Annenstemmer %</th><th>Faktisk</th><th>Simulert</th><th>Faktisk %</th><th>Simulert %</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td>${fmt.dec1(((e.seats[k] || 0) / e.seatsTotal) * 100)}</td><td>${fmt.dec1(((res[k] || 0) / total) * 100)}</td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((x) => ({ x: x.e.year, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: [...A.values()].map((x) => ({ x: x.e.year, y: gallagher(x.votes, simulate(x.e, simRules(x.e))) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "seats", "method", "thr", "basic", "kpis", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.seats, sim.method, sim.thr, sim.basic]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.seats.value = "630"; sim.method.value = "sainte-lague"; sim.thr.value = 5; sim.basic.value = "3"; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderSize(); renderStrength(); renderLander(); renderSim();
}
async function main() {
  [D, W] = await Promise.all([fetch("data/tyskland.json").then((r) => r.json()), fetch("data/valgkretser.json").then((r) => r.json())]);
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
  document.addEventListener("themechange", () => { renderWkChips(); renderAll(); wkRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
