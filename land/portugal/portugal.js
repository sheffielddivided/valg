// Portugal-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { CH: "#5d74b8", PRD: "#5aa874" };
const MAP_YEARS = [2009, 2011, 2015, 2019, 2022, 2024, 2025];
const MAIN = ["PSD", "PS", "CH", "IL", "CDS", "PCP", "BE", "L", "PAN"];
const state = { year: 2025, distYear: "2025", mapYear: 2025, dispro: "gallagher", strength: "votes", map: { metric: "winner", party: "PS", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const cname = (c) => D.circles[c] ?? c;
const seatsWord = (n) => `${n} ${n === 1 ? "sete" : "seter"}`;
const lostShare = (d) => (sum(Object.fromEntries(Object.entries(d.v).filter(([k]) => !d.s[k]))) / sum(d.v)) * 100;
// Listene på stemmeseddelen knyttes til partigruppene; små lister holdes adskilt når kretser slås sammen.
const groupOf = (y) => { const m = A.get(+y).group; return (k) => m[k] ?? (D.parties[k] ? k : "OTH"); };
const mergeKey = (y) => { const g = groupOf(y); return (k) => (g(k) === "OTH" ? k : g(k)); };
const toGroups = (y, o) => { const g = groupOf(y); const out = {}; for (const [k, n] of Object.entries(o)) if (n) out[g(k)] = (out[g(k)] || 0) + n; return out; };

function analyze(e) {
  const group = Object.fromEntries(e.lists.map(([k, , g]) => [k, g]));
  const lv = Object.fromEntries(e.lists.map(([k, , , v]) => [k, v]));
  const ls = Object.fromEntries(e.lists.map(([k, , , , s]) => [k, s]));
  const total = sum(e.votes);
  // Hele landet som én krets: listene til samme parti slås sammen, de små listene står hver for seg.
  const nv = {};
  for (const [k, v] of Object.entries(lv)) { const key = group[k] === "OTH" ? k : group[k]; nv[key] = (nv[key] || 0) + v; }
  const pureRaw = highestAverages(nv, e.seatsTotal, { method: "dhondt", firstDivisor: 1 });
  const pure = {};
  for (const [k, n] of Object.entries(pureRaw)) if (n) { const g = group[k] ?? k; pure[D.parties[g] ? g : "OTH"] = (pure[D.parties[g] ? g : "OTH"] || 0) + n; }
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  return {
    e, group, votes: e.votes, total, pure, top, S: e.seatsTotal,
    gallagher: gallagher(lv, ls),
    bonus: (e.seats[top] / e.seatsTotal) * 100 - (e.votes[top] / total) * 100,
    majority: e.seats[top] * 2 > e.seatsTotal,
  };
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
  mk("dist", years(), (y) => { state.distYear = y; sync(); renderDistricts(); });
  mk("map", MAP_YEARS, (y) => { state.mapYear = +y; state.map.sel = null; sync(); drawMap(); });
}
function sync() {
  for (const [name, val] of [["main", String(state.year)], ["dist", state.distYear], ["map", String(state.mapYear)]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = state.distYear; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.distYear = String(y);
  renderDistricts();
  if (MAP_YEARS.includes(y)) { state.mapYear = y; drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const d25 = D.byDistrict["2025"];
  const mainland = Object.entries(d25).filter(([c]) => /^\d\d$/.test(c)).map(([, d]) => sum(d.s));
  const abroad = ["EU", "FE"].map((c) => d25[c]);
  const home = Object.entries(d25).filter(([c]) => !["EU", "FE"].includes(c)).map(([, d]) => d);
  const perSeat = (ds) => d3.sum(ds, (d) => d.el) / d3.sum(ds, (d) => sum(d.s));
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1976–2025", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Spania 6,5 · Finland 3,1 · Sverige 1,9"),
    kpi("Seter per valgkrets 2025", `${d3.min(mainland)}–${d3.max(mainland)}`, "Portalegre 2, Lisboa 48; utlandet 2 + 2"),
    kpi("Rent flertall", `${list.filter((a) => a.majority).length} av ${list.length}`, "valg der ett parti eller én allianse fikk over halvparten"),
    kpi("Velgere per sete 2025", `${fmt.int(Math.round(perSeat(abroad) / 1000))}k mot ${fmt.int(Math.round(perSeat(home) / 1000))}k`, "i utlandet og i Portugal"),
  ]);
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const nCirc = Object.keys(D.byDistrict[e.id]).length;
  document.getElementById("rules-note").textContent = `${e.year}: ${a.S} seter i ${nCirc} valgkretser · d'Hondt i hver krets · ingen sperregrense eller utjevningsmandater.`;
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 4 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / a.S) * 100)} %`, `${e.seats[largest]} av ${a.S} seter${a.majority ? " · rent flertall" : ""} · hele landet: ${a.pure[largest] || 0}`),
    kpi("Lister med seter", e.lists.filter((l) => l[4]).length, `${e.lists.length} lister stilte`),
    kpi("Valgdeltakelse", `${fmt.dec1(e.turnoutHome)} %`, `bosatt i Portugal · ${fmt.dec1(e.turnout)} % med utlandet`),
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
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / a.S) * 100));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.s / a.S) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / a.S) * 100)})`)}${ttRow("Hele landet (d'Hondt)", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const V = d3.sum(e.lists, (l) => l[3]);
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Gruppe</th><th>Stemmer</th><th>%</th><th>Seter</th></tr></thead><tbody>${e.lists.map(([k, n, gr, v, s]) => `<tr><td>${escapeHtml(k)} <span class="muted">${escapeHtml(n)}</span></td><td>${swatch(gr)}${escapeHtml(info(gr).short)}</td><td>${fmt.int(v)}</td><td>${fmt.dec1((v / V) * 100)}</td><td>${s}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom listenes andel av stemmene og setene nasjonalt. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 10] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn stemmer for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [0, 12] },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de registrerte velgerne som stemte, for bosatte i Portugal (heltrukket) og med utlandet (stiplet). Fra 2019 ble utenlandsportugisere registrert automatisk, og andelen samlet falt.", get: (a) => a.e.turnoutHome, f: (v) => `${Math.round(v)} %`, dom: [40, 90] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const series = [{ name: state.dispro === "turnout" ? "Bosatt i Portugal" : c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) ?? null })) }];
  if (state.dispro === "turnout") series.push({ name: "Med utlandet", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((a) => ({ x: a.e.year, y: a.e.turnout })) });
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom,
    annotations: state.dispro === "bonus" ? [] : [{ x: 1991, text: "230 seter" }],
    series,
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / a.S) * 100 : pct(a, k);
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
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--surface")).attr("stroke-dasharray", "4 3").attr("opacity", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 4 : 2) === 0 || i === years().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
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
  const y = state.distYear;
  const bd = D.byDistrict[y];
  const g = groupOf(y);
  const rows = Object.entries(bd).map(([c, d]) => ({ c, n: sum(d.s), lost: lostShare(d), perSeat: d.el / sum(d.s), d }));
  // Spredningsplott: seter og tapte stemmer.
  {
    const el = document.getElementById("dist-scatter");
    const w = widthOf(el);
    const h = Math.min(340, w * 0.62);
    const m = { l: 44, r: 16, t: 12, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, Math.max(50, d3.max(rows, (r) => r.n) + 2)]).range([m.l, w - m.r]);
    const yMax = Math.max(40, Math.ceil(d3.max(rows, (r) => r.lost) / 10) * 10);
    const yy = d3.scaleLinear().domain([0, yMax]).range([h - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickFormat((d) => `${d} %`)).call((s) => s.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(8));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Seter i valgkretsen");
    const curve = d3.range(1.5, x.domain()[1] + 0.5, 0.5).map((n) => [n, 75 / (n + 1)]);
    svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => yy(Math.min(yMax, d[1])))(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    const label = new Set([...rows].sort((p, q) => q.lost - p.lost).slice(0, w < 520 ? 4 : 8).map((r) => r.c).concat(["11", "13"]));
    const gg = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.n)},${yy(Math.min(yMax, r.lost))})`);
    gg.append("circle").attr("r", 5.5).attr("fill", (r) => (["EU", "FE"].includes(r.c) ? cssVar("--warn") : cssVar("--accent"))).attr("opacity", 0.9);
    // Etiketter: flytt ned når de ellers ville overlappe en etikett like over.
    const placed = [];
    for (const r of [...rows].filter((q) => label.has(q.c)).sort((p, q) => yy(Math.min(yMax, p.lost)) - yy(Math.min(yMax, q.lost)))) {
      const px = x(r.n); let py = yy(Math.min(yMax, r.lost));
      for (const o of placed) if (Math.abs(o.x - px) < 90 && py - o.y < 12) py = o.y + 12;
      placed.push({ x: px, y: py, r });
    }
    svg.append("g").selectAll("text").data(placed).join("text").attr("class", "label").style("font-size", "10.5px")
      .attr("x", (o) => (o.x > w - 90 ? o.x - 8 : o.x + 8)).attr("text-anchor", (o) => (o.x > w - 90 ? "end" : "start")).attr("y", (o) => o.y + 4).text((o) => cname(o.r.c));
    gg.on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(cname(r.c))} · ${y}</div>${ttRow("Seter", r.n)}${ttRow("Stemmer uten uttelling", fmt.pct(r.lost))}${ttRow("Omtrentlig terskel", fmt.pct(75 / (r.n + 1)))}`, ev)).on("pointerleave", () => tip.hide());
  }
  // Velgere per sete.
  {
    const el = document.getElementById("dist-perseat");
    const rs = [...rows].sort((p, q) => q.perSeat - p.perSeat);
    const avg = d3.sum(rows, (r) => r.d.el) / d3.sum(rows, (r) => r.n);
    const w = widthOf(el);
    const rowH = 19;
    const m = { l: 118, r: 58, t: 6, b: 22 };
    const h = m.t + m.b + rs.length * rowH;
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, d3.max(rs, (r) => r.perSeat)]).nice().range([m.l, w - m.r]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickSize(-(h - m.t - m.b)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((d) => `${fmt.int(d / 1000)}k`)).call((s) => s.select(".domain").remove());
    const gg = svg.append("g").selectAll("g").data(rs).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
    gg.append("text").attr("class", "label").style("font-size", "11px").attr("x", m.l - 6).attr("y", 13).attr("text-anchor", "end").text((r) => cname(r.c));
    gg.append("path").attr("d", (r) => roundedBar(x(0), 4, x(r.perSeat) - x(0), 11)).attr("fill", (r) => (["EU", "FE"].includes(r.c) ? cssVar("--warn") : cssVar("--accent")));
    gg.append("text").attr("class", "label tabular").style("font-size", "11px").attr("x", (r) => x(r.perSeat) + 5).attr("y", 13).text((r) => fmt.int(Math.round(r.perSeat)));
    svg.append("line").attr("x1", x(avg)).attr("x2", x(avg)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    gg.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(cname(r.c))} · ${y}</div>${ttRow("Registrerte velgere", fmt.int(r.d.el))}${ttRow("Seter", r.n)}${ttRow("Velgere per sete", fmt.int(Math.round(r.perSeat)))}${ttRow("Valgdeltakelse", fmt.pct((r.d.vo / r.d.el) * 100))}`, ev))
      .on("pointerleave", () => tip.hide());
  }
  // Kort per krets.
  const host = document.getElementById("dist-grid");
  host.innerHTML = "";
  for (const r of [...rows].sort((p, q) => q.n - p.n)) {
    const { c, n, d } = r;
    const V = sum(d.v);
    const keys = Object.keys(d.v).filter((k) => d.v[k] / V >= 0.025 || d.s[k]).sort((p, q) => d.v[q] - d.v[p]);
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(cname(c))}</h3><div class="sub">${seatsWord(n)} · terskel ca. ${fmt.dec1(75 / (n + 1))} % · ${fmt.dec1(r.lost)} % tapt</div>`;
    host.appendChild(card);
    const cw = widthOf(card, 240) - 28;
    const rowH = 20;
    const mm = { l: 58, r: 26 };
    const s = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rowH + 2}`);
    const xx = d3.scaleLinear().domain([0, 70]).range([mm.l, cw - mm.r]);
    const gg = s.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => (g(k) === "OTH" ? k : info(g(k)).short));
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 3, xx(Math.min(70, (d.v[k] / V) * 100)) - xx(0), 6)).attr("fill", (k) => color(g(k))).attr("opacity", 0.42);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 10, xx(Math.min(70, ((d.s[k] || 0) / n) * 100)) - xx(0), 6)).attr("fill", (k) => color(g(k)));
    gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((k) => d.s[k] || 0);
    gg.append("rect").attr("width", cw).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(g(k))}${escapeHtml(k)} · ${escapeHtml(cname(c))}</div>${ttRow("Stemmer", `${fmt.int(d.v[k])} (${fmt.pct((d.v[k] / V) * 100)})`)}${ttRow("Seter", `${d.s[k] || 0} av ${n}`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- kart ----------
let mp = null;
const md = (id) => K[String(state.mapYear)][id];
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
const isLost = () => state.map.metric === "lost";
const area = (f) => (f.id.startsWith("4") ? "az" : f.id.startsWith("3") ? "ma" : "pt");
function mapFill(f) {
  if (isLost()) {
    const d = D.byDistrict[String(state.mapYear)][f.id];
    return d ? d3.interpolateRgb(neutral(), cssVar("--warn"))(Math.min(1, lostShare(d) / 30)) : neutral();
  }
  const d = md(f.id);
  if (!d) return neutral();
  const tot = sum(d.v);
  if (state.map.metric === "winner") return color(topParty(d.v));
  if (state.map.metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / tot) * 100) / mp.scaleMax));
  return d.el ? d3.interpolateViridis(Math.max(0, Math.min(1, ((d.vo / d.el) * 100 - 35) / 40))) : neutral();
}
function buildMap() {
  const host = document.getElementById("pt-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 400;
  const height = Math.round(rect.height) || 560;
  const kom = topojson.feature(topo, topo.objects.k).features;
  const fc = (a) => ({ type: "FeatureCollection", features: kom.filter((f) => area(f) === a) });
  // Fastlandet til høyre, Azorene og Madeira som innfelte kart til venstre.
  const boxes = {
    pt: [[width * 0.44, 8], [width - 8, height - 8]],
    az: [[14, height * 0.05], [width * 0.5, height * 0.27]],
    ma: [[14, height * 0.4], [width * 0.3, height * 0.56]],
  };
  const proj = {};
  for (const a of ["pt", "az", "ma"]) proj[a] = d3.geoMercator().fitExtent(boxes[a], fc(a));
  const paths = Object.fromEntries(Object.entries(proj).map(([a, p]) => [a, d3.geoPath(p)]));
  const pathOf = (f) => paths[area(f)](f);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Portugal med kommunene");
  const g = svg.append("g");
  for (const [a, label] of [["az", "Azorene"], ["ma", "Madeira"]]) {
    const [[x0, y0], [x1, y1]] = paths[a].bounds(fc(a));
    g.append("rect").attr("class", "inset-frame").attr("x", x0 - 6).attr("y", y0 - 18).attr("width", x1 - x0 + 12).attr("height", y1 - y0 + 24).attr("rx", 6)
      .attr("fill", "none").attr("stroke", cssVar("--line")).attr("stroke-width", 1);
    g.append("text").attr("class", "label").style("font-size", "11px").attr("x", x0 - 1).attr("y", y0 - 6).text(label);
  }
  const layer = g.append("g");
  // Valgkretsene: kommunene slås sammen etter krets.
  const byCircle = d3.group(topo.objects.k.geometries, (gm) => gm.properties.d);
  const circles = [...byCircle].map(([d, geoms]) => ({ type: "Feature", id: d, properties: { n: cname(d) }, geometry: topojson.merge(topo, geoms) }));
  const circleArea = (f) => (f.id === "AC" ? "az" : f.id === "MA" ? "ma" : "pt");
  const mesh = g.append("path").attr("class", "distrikt").attr("d", ["pt", "az", "ma"].map((a) => paths[a](topojson.mesh(topo, topo.objects.k, (x, y) => x !== y && x.properties.d !== y.properties.d && area(x) === a))).join(""));
  const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, layer, mesh, zoom, width, height, scaleMax: 30, kom, circles, pathOf, circlePath: (f) => paths[circleArea(f)](f) };
  drawMap();
}
function drawMap() {
  if (!mp) return;
  const feats = isLost() ? mp.circles : mp.kom;
  mp.paths = mp.layer.selectAll("path.kommune").data(feats, (f) => `${isLost() ? "c" : "k"}${f.id}`).join("path").attr("class", "kommune")
    .attr("d", isLost() ? mp.circlePath : mp.pathOf)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  mp.mesh.raise();
  document.getElementById("kom-list").innerHTML = mp.kom.map((f) => f.properties.n).sort((a, b) => a.localeCompare(b, "pt")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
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
  if (isLost()) {
    const d = D.byDistrict[String(state.mapYear)][f.id];
    return tip.show(`<div class="tt-title">${escapeHtml(cname(f.id))} · ${state.mapYear}</div>${ttRow("Seter", sum(d.s))}${ttRow("Stemmer uten uttelling", fmt.pct(lostShare(d)))}`, ev);
  }
  const d = md(f.id);
  if (!d) return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)}</div>Ingen data`, ev);
  const tot = sum(d.v);
  const [a, b] = Object.entries(d.v).filter(([k]) => k !== "OTH").sort((p, q) => q[1] - p[1]);
  tip.show(`<div class="tt-title">${escapeHtml(d.n)} · ${state.mapYear}</div><div class="muted small">${escapeHtml(cname(d.d))}</div>${ttRow(`${swatch(a[0])}${info(a[0]).short}`, fmt.pct((a[1] / tot) * 100))}${b ? ttRow(`${swatch(b[0])}${info(b[0]).short}`, fmt.pct((b[1] / tot) * 100)) : ""}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${d.el ? ttRow("Valgdeltakelse", fmt.pct((d.vo / d.el) * 100)) : ""}`, ev);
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
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>35 %</span><span>55 %</span><span>75 %</span></div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${cssVar("--warn")})"></div><div class="grad-labels"><span>0 %</span><span>30 % av stemmene uten uttelling</span></div>`;
  }
}
function mapDetail() {
  const id = state.map.sel;
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  const y = String(state.mapYear);
  const d = id && (isLost() ? D.byDistrict[y][id] : md(id));
  if (!d) { name.textContent = isLost() ? "Velg en valgkrets" : "Velg en kommune"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const v = isLost() ? toGroups(y, d.v) : d.v;
  const seats = isLost() ? toGroups(y, d.s) : {};
  const tot = sum(v);
  name.textContent = `${isLost() ? cname(id) : d.n} · ${y}`;
  sub.textContent = isLost() ? `${seatsWord(sum(d.s))} · ${fmt.dec1(lostShare(d))} % av stemmene ga ikke sete` : `${cname(d.d)} · ${fmt.int(tot)} stemmer${d.el ? ` · valgdeltakelse ${fmt.dec1((d.vo / d.el) * 100)} %` : ""}`;
  const nat = A.get(state.mapYear);
  const keys = order(Object.keys(v)).filter((k) => v[k] / tot >= 0.015 && k !== "OTH");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 76, r: 82 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k] / tot, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((v[k] / tot) * 100) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((v[k] / tot) * 100)} %${isLost() ? ` · ${seats[k] || 0}` : ""}`);
  note.textContent = `Tykk stolpe: andelen her${isLost() ? " (og seter)" : ""}. Tynn stolpe: andelen i hele landet.`;
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initMap() {
  [topo, K] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/kommuner.json").then((r) => r.json())]);
  bindSeg("mapmetric", (v) => { const was = isLost(); state.map.metric = v; if (was !== isLost()) { state.map.sel = null; mp.svg.call(mp.zoom.transform, d3.zoomIdentity); drawMap(); } else { renderMapChips(); mapRecolor(); } });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    const f = mp.kom.find((x) => x.properties.n.toLowerCase() === q) || mp.kom.find((x) => x.properties.n.toLowerCase().includes(q));
    if (!f) return;
    ev.target.value = "";
    if (isLost()) { state.map.metric = "winner"; document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner")); drawMap(); }
    state.map.sel = f.id;
    mapRecolor();
    const box = mp.layer.selectAll("path.kommune").filter((x) => x.id === f.id).node().getBBox();
    const k = Math.min(8, 0.25 / Math.max(box.width / mp.width, box.height / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(box.x + box.width / 2), -(box.y + box.height / 2)));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
const listVotes = (y) => Object.fromEntries(A.get(+y).e.lists.map((l) => [l[0], l[3]]));
// Gallagher på samme nøkler som simuleringen: lister i kretsene, partier når kretser slås sammen.
const simGallagher = (y, rules) => {
  const res = simulate(D.byDistrict[y], rules, mergeKey(y));
  if (rules.system === "district") return gallagher(listVotes(y), res);
  const key = mergeKey(y);
  const v = {};
  for (const [k, n] of Object.entries(listVotes(y))) v[key(k)] = (v[key(k)] || 0) + n;
  return gallagher(v, res);
};
function renderSim() {
  const y = sim.year.value;
  sim.thrOut.textContent = +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const a = A.get(+y);
  const rules = simRules();
  const res = toGroups(y, simulate(D.byDistrict[y], rules, mergeKey(y)));
  const act = a.e.seats;
  const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(simGallagher(y, rules)), `med dagens regler: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `${res[top] * 2 > a.S ? "rent flertall" : `flertall krever ${Math.floor(a.S / 2) + 1}`} · faktisk ${act[top] || 0}`),
    kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(a.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 10],
    series: [
      { name: "Dagens regler", color: cssVar("--text-3"), dashed: true, values: years().map((yy) => ({ x: yy, y: A.get(yy).gallagher })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: years().map((yy) => ({ x: yy, y: simGallagher(String(yy), rules) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "district"; sim.method.value = "dhondt"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderDistricts(); renderSim(); }
async function main() {
  D = await fetch("data/portugal.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("pt-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (mp) buildMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (mp) buildMap(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
