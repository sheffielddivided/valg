// USA-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, electoral } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { D: "#5b93f0", R: "#ef5a57" };
const state = { year: 2024, stateYear: 2024, presYear: 2024, dispro: "share", wk: { metric: "winner", sel: null } };
let D; let K; let topo; const A = new Map(); const PR = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.house.map((e) => e.year);
const pyears = () => D.president.map((p) => p.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const stName = (po) => D.states[po] ?? po;
const egColor = (eg) => d3.interpolateRgb(color("D"), color("R"))(Math.max(0, Math.min(1, 0.5 + (eg || 0) / 50)));
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");

function analyze(e) {
  const votes = e.votes;
  const total = sum(votes);
  const pure = highestAverages(Object.fromEntries(Object.entries(votes).filter(([k]) => k !== "O")), 435, { method: "sainte-lague", firstDivisor: 1 });
  const two = votes.D + votes.R;
  return {
    e, votes, total, pure, gallagher: gallagher(votes, e.seats),
    dShare: (votes.D / two) * 100, dSeats: ((e.seats.D || 0) / 435) * 100,
    wrong: (votes.D > votes.R) !== ((e.seats.D || 0) > (e.seats.R || 0)),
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
  mk("main", years(), (y) => { state.year = y; state.stateYear = y; sync(); renderYear(); renderStates(); });
  mk("state", years(), (y) => { state.stateYear = y; sync(); renderStates(); });
  mk("pres", pyears(), (y) => { state.presYear = y; sync(); renderPres(); });
}
function sync() {
  for (const [name, val] of [["main", state.year], ["state", state.stateYear], ["pres", state.presYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.getElementById("state-year").textContent = state.stateYear;
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a12 = A.get(2012);
  const wrongPres = [...PR.values()].filter((p) => p.wrong).map((p) => p.p.year);
  const p24 = PR.get(2024);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, Huset 1976–2024", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Tyskland 3,5 · Canada 11,4 · Frankrike 15,4"),
    kpi("Huset 2012", `${fmt.dec1(a12.dShare)} % → ${a12.e.seats.D}`, `demokratenes to-partiandel og seter; republikanerne fikk ${a12.e.seats.R}`),
    kpi("Feil vinner i valgmannskollegiet", `${wrongPres.length} av ${PR.size}`, `presidentvalg: ${wrongPres.join(" og ")}`),
    kpi("Velgere per valgmann 2024", `${Math.round(p24.minW / 1000)}k – ${Math.round(p24.maxW / 1000)}k`, `${stName(p24.minSt)} mot ${stName(p24.maxSt)}: ${fmt.dec1(p24.maxW / p24.minW)} ganger så tung stemme`),
  ]);
}

// ---------- huset: ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.year}: 435 enmannsdistrikter · flertallsvalg · ${e.uncontested} distrikter der demokrater eller republikanere ikke stilte kandidat${a.wrong ? " · partiet med flest stemmer fikk færrest seter" : ""}.`;
  const lead = (e.seats.D || 0) > (e.seats.R || 0) ? "D" : "R";
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 3 ? "svært lav skjevhet" : a.gallagher < 6 ? "lav skjevhet" : "moderat skjevhet"),
    kpi(`Flertall (${info(lead).short})`, `${e.seats[lead]} seter`, `${fmt.dec1(pct(a, lead))} % av stemmene · ${fmt.dec1((e.seats[lead] / 435) * 100)} % av setene`),
    kpi("Effektivitetsgap", `${fmt.dec1(Math.abs(e.effgap))} %`, e.effgap > 0 ? "i republikanernes favør" : "i demokratenes favør"),
    kpi("Uten motkandidat", e.uncontested, "distrikter der ett av de store partiene ikke stilte"),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Proporsjonalt" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';
  const rows = order(Object.keys(a.votes)).filter((k) => pct(a, k) >= 0.1 || e.seats[k]).map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 30;
  const m = { l: 100, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, 60]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(Math.min(60, pct(a, r.k))) - x(0), 10)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 16, x(Math.min(60, (r.s / 435) * 100)) - x(0), 10)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "O" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / 435) * 100)})`)}${r.k === "O" ? "" : ttRow("Proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
}

const DISPRO = {
  share: { t: "Demokratenes andel av stemmer og seter", d: "Andel av to-partistemmene (stiplet) og av setene (heltrukket). Over 50 prosent seter betyr demokratisk flertall. Røde punkter: partiet med flest stemmer fikk færrest seter." },
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter nasjonalt. 0 betyr at seteandelene speiler stemmene perfekt." },
  effgap: { t: "Effektivitetsgapet nasjonalt", d: "Over null: demokratene har flere bortkastede stemmer enn republikanerne, slik at grensene og geografien favoriserer republikanerne. Under null: motsatt." },
  uncontested: { t: "Distrikter uten motkandidat", d: "Distrikter der demokratene eller republikanerne ikke stilte kandidat. De gjør de nasjonale stemmetallene mindre sammenlignbare." },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const list = [...A.values()];
  const el = document.getElementById("dispro-chart");
  const click = (y) => { state.year = y; state.stateYear = y; sync(); renderYear(); renderStates(); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); };
  const lg = document.getElementById("dispro-legend");
  lg.innerHTML = "";
  if (state.dispro === "share") {
    const col = color("D");
    lineChart(el, {
      xs: years(), tip, yFormat: (v) => `${Math.round(v)} %`, yDomain: [35, 70], refLine: 50, onClick: click,
      series: [
        { name: "Stemmer (to-parti)", color: col, dashed: true, opacity: 0.7, dots: false, values: list.map((a) => ({ x: a.e.year, y: a.dShare })) },
        { name: "Seter", color: col, width: 2.5, values: list.map((a) => ({ x: a.e.year, y: a.dSeats })) },
        { name: "Flest stemmer, færrest seter", color: "#d1352b", width: 0, values: list.map((a) => ({ x: a.e.year, y: a.wrong ? a.dSeats : null })) },
      ],
    });
    lg.innerHTML = `<span>${swatch("D")}Demokratene: stiplet = stemmer, heltrukket = seter</span>`;
  } else if (state.dispro === "gallagher") {
    lineChart(el, { xs: years(), tip, yFormat: (v) => fmt.dec1(v), yDomain: [0, 12], onClick: click, series: [{ name: "Gallagher", color: cssVar("--accent"), values: list.map((a) => ({ x: a.e.year, y: a.gallagher })) }] });
  } else if (state.dispro === "effgap") {
    lineChart(el, { xs: years(), tip, zero: true, yFormat: (v) => `${v > 0 ? "R +" : v < 0 ? "D +" : ""}${fmt.dec1(Math.abs(v))}`, yDomain: [-10, 10], onClick: click, series: [{ name: "Effektivitetsgap", color: cssVar("--accent"), values: list.map((a) => ({ x: a.e.year, y: a.e.effgap })) }] });
  } else {
    lineChart(el, { xs: years(), tip, yFormat: (v) => Math.round(v), yDomain: [0, 100], onClick: click, series: [{ name: "Uten motkandidat", color: cssVar("--accent"), values: list.map((a) => ({ x: a.e.year, y: a.e.uncontested })) }] });
  }
}

// ---------- delstatene ----------
function renderStates() {
  const e = A.get(state.stateYear).e;
  const rows = Object.entries(e.states).map(([po, s]) => {
    const n = sum(s.seats);
    const two = (s.votes.D || 0) + (s.votes.R || 0);
    return { po, n, v: two ? ((s.votes.D || 0) / two) * 100 : null, s: ((s.seats.D || 0) / n) * 100, eg: s.eg, seats: s.seats, unc: s.uncontested };
  }).filter((r) => r.n >= 2 && r.v != null);
  const el = document.getElementById("state-scatter");
  const w = widthOf(el);
  const h = Math.min(460, w * 0.85);
  const m = { l: 44, r: 12, t: 10, b: 36 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([15, 85]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  const r = d3.scaleSqrt().domain([0, 52]).range([0, Math.min(18, w / 30)]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(7).tickFormat((d) => `${d} %`));
  svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Demokratenes andel av stemmene");
  const cube = d3.range(15, 85.5, 0.5).map((v) => { const p = v / 100; return [v, (p ** 3 / (p ** 3 + (1 - p) ** 3)) * 100]; });
  svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => y(d[1]))(cube)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  svg.append("g").selectAll("circle").data(rows.sort((p, q) => q.n - p.n)).join("circle")
    .attr("cx", (d) => x(Math.max(15, Math.min(85, d.v)))).attr("cy", (d) => y(d.s)).attr("r", (d) => r(d.n))
    .attr("fill", (d) => (d.eg == null ? cssVar("--text-3") : egColor(d.eg))).attr("fill-opacity", 0.85).attr("stroke", cssVar("--surface"))
    .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${escapeHtml(stName(d.po))} · ${e.year}</div>${ttRow("Demokratenes stemmeandel", fmt.pct(d.v))}${ttRow("Seter D / R", `${d.seats.D || 0} / ${d.seats.R || 0}`)}${d.eg == null ? "" : ttRow("Effektivitetsgap", `${fmt.dec1(Math.abs(d.eg))} % i ${d.eg > 0 ? "R" : "D"}s favør`)}${d.unc ? ttRow("Uten motkandidat", d.unc) : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  svg.append("g").selectAll("text").data(rows.filter((d) => d.n >= 12)).join("text").attr("class", "label").style("font-size", "10px").attr("text-anchor", "middle")
    .attr("x", (d) => x(Math.max(15, Math.min(85, d.v)))).attr("y", (d) => y(d.s) + 3.5).text((d) => d.po).style("fill", "#fff").style("pointer-events", "none");
  document.getElementById("state-legend").innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${color("D")},${d3.interpolateRgb(color("D"), color("R"))(0.5)},${color("R")});width:100%"></div><div class="grad-labels" style="width:100%"><span>Gap i demokratenes favør</span><span>Republikanernes favør</span></div>`;
  // effektivitetsgap-liste
  const top = rows.filter((d) => d.n >= 6 && d.eg != null).sort((p, q) => Math.abs(q.eg) - Math.abs(p.eg)).slice(0, 12);
  const el2 = document.getElementById("state-eg");
  const w2 = widthOf(el2);
  const rowH = 28;
  const m2 = { l: 110, r: 96 };
  const svg2 = svgIn(el2, w2, top.length * rowH + 8);
  const x2 = d3.scaleLinear().domain([-35, 35]).range([m2.l, w2 - m2.r]);
  svg2.append("line").attr("x1", x2(0)).attr("x2", x2(0)).attr("y1", 0).attr("y2", top.length * rowH).attr("stroke", cssVar("--text-3"));
  const g = svg2.selectAll("g").data(top).join("g").attr("transform", (_, i) => `translate(0,${i * rowH + 4})`);
  g.append("text").attr("class", "label").attr("x", m2.l - 8).attr("y", 15).attr("text-anchor", "end").text((d) => stName(d.po));
  g.append("rect").attr("x", (d) => Math.min(x2(0), x2(d.eg))).attr("width", (d) => Math.abs(x2(d.eg) - x2(0))).attr("y", 5).attr("height", 14).attr("rx", 3).attr("fill", (d) => egColor(d.eg));
  g.append("text").attr("class", "label tabular").attr("x", w2 - m2.r + 8).attr("y", 15).text((d) => `${d.seats.D || 0}–${d.seats.R || 0} · ${fmt.dec1(d.v)} %`);
  g.append("rect").attr("width", w2).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${escapeHtml(stName(d.po))}</div>${ttRow("Effektivitetsgap", `${fmt.dec1(Math.abs(d.eg))} % i ${d.eg > 0 ? "republikanernes" : "demokratenes"} favør`)}${ttRow("Seter D–R", `${d.seats.D || 0}–${d.seats.R || 0}`)}${ttRow("Demokratenes stemmeandel (to-parti)", fmt.pct(d.v))}`, ev))
    .on("pointerleave", () => tip.hide());
}

// ---------- presidentvalg ----------
function analyzePres(p) {
  const per = Object.entries(p.states).map(([st, s]) => ({ st, w: sum(s.votes) / s.electors }));
  const mn = d3.least(per, (d) => d.w);
  const mx = d3.greatest(per, (d) => d.w);
  const winnerEv = (p.ev.D || 0) > (p.ev.R || 0) ? "D" : "R";
  return { p, minW: mn.w, minSt: mn.st, maxW: mx.w, maxSt: mx.st, winnerEv, wrong: (p.votes.D > p.votes.R) !== (winnerEv === "D"), rShare: (p.votes.R / (p.votes.R + p.votes.D)) * 100, rEv: ((p.ev.R || 0) / 538) * 100 };
}
function renderPres() {
  const a = PR.get(state.presYear);
  const p = a.p;
  const V = sum(p.votes);
  const w = a.winnerEv;
  const l = w === "D" ? "R" : "D";
  kpiHost("pres-kpis", [
    kpi(`Valgmenn (${info(w).short})`, `${p.ev[w]} – ${p.ev[l] || 0}`, `${fmt.dec1((p.ev[w] / 538) * 100)} % av valgmennene`),
    kpi("Folkestemmer", `${fmt.dec1((p.votes[w] / V) * 100)} – ${fmt.dec1((p.votes[l] / V) * 100)} %`, a.wrong ? `${info(l).short} fikk ${fmt.int(p.votes[l] - p.votes[w])} flere stemmer` : `${info(w).short} fikk ${fmt.int(p.votes[w] - p.votes[l])} flere stemmer`),
    kpi("Velgere per valgmann", `${Math.round(a.minW / 1000)}k – ${Math.round(a.maxW / 1000)}k`, `${stName(a.minSt)} – ${stName(a.maxSt)}`),
  ]);
  const list = [...PR.values()];
  lineChart(document.getElementById("pres-chart"), {
    xs: pyears(), tip, yFormat: (v) => `${Math.round(v)} %`, yDomain: [0, 100], refLine: 50,
    onClick: (y) => { state.presYear = y; sync(); renderPres(); },
    series: [
      { name: "Folkestemmer (to-parti)", color: color("R"), dashed: true, opacity: 0.7, dots: false, values: list.map((x) => ({ x: x.p.year, y: x.rShare })) },
      { name: "Valgmenn", color: color("R"), width: 2.5, values: list.map((x) => ({ x: x.p.year, y: x.rEv })) },
      { name: "Feil vinner", color: "#d1352b", width: 0, values: list.map((x) => ({ x: x.p.year, y: x.wrong ? x.rEv : null })) },
    ],
  });
  const cell = (ev) => { const W = (ev.D || 0) >= (ev.R || 0) ? "D" : "R"; return `<td>${swatch(W)}${ev.D || 0}–${ev.R || 0}${ev.L ? ` (L ${ev.L})` : ""}</td>`; };
  document.getElementById("pres-alt").innerHTML = `<table class="data"><thead><tr><th>År</th><th>Faktisk (D–R)</th><th>Forholdsmessig</th><th>Folkeflertall</th></tr></thead><tbody>
    ${[...list].reverse().map((x) => { const nat = electoral(x.p, "national"); const NW = Object.keys(nat)[0]; return `<tr${x.p.year === state.presYear ? ' style="font-weight:600"' : ""}><td>${x.p.year}</td>${cell(x.p.ev)}${cell(electoral(x.p, "proportional"))}<td>${swatch(NW)}${info(NW).short}</td></tr>`; }).join("")}</tbody></table>`;
  // velgere per valgmann
  const rows = Object.entries(p.states).map(([st, s]) => ({ st, w: sum(s.votes) / s.electors, win: Object.keys(s.ev).sort((x, y) => s.ev[y] - s.ev[x])[0], n: s.electors })).sort((x, y) => x.w - y.w);
  const el = document.getElementById("pres-weight");
  const W = widthOf(el);
  const narrow = W < 640;
  const m = { l: 42, r: 8, t: 8, b: narrow ? 24 : 40 };
  const H = 260;
  const svg = svgIn(el, W, H);
  const x = d3.scaleBand().domain(rows.map((d) => d.st)).range([m.l, W - m.r]).padding(0.15);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.w)]).nice().range([H - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d / 1000}k`)).call((g) => g.select(".domain").remove());
  if (!narrow) svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSize(0)).selectAll("text").attr("transform", "rotate(-90)").attr("text-anchor", "end").attr("dx", "-0.6em").attr("dy", "-0.4em").style("font-size", "9px");
  svg.append("g").selectAll("rect").data(rows).join("rect").attr("x", (d) => x(d.st)).attr("width", x.bandwidth()).attr("y", (d) => y(d.w)).attr("height", (d) => y(0) - y(d.w)).attr("rx", 2).attr("fill", (d) => color(d.win))
    .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${escapeHtml(stName(d.st))} · ${p.year}</div>${ttRow("Valgmenn", d.n)}${ttRow("Stemmer per valgmann", fmt.int(Math.round(d.w)))}${ttRow("Vinner", info(d.win).short)}`, ev))
    .on("pointerleave", () => tip.hide());
}

// ---------- distriktskart ----------
let wm = null;
const distName = (code) => { const d = K[code]; return d ? `${d.st}-${d.d === 0 ? "AL" : d.d} (${stName(d.st)})` : code; };
const top2 = (v) => Object.entries(v).sort((a, b) => b[1] - a[1]);
function wkFill(code) {
  const d = K[code];
  if (!d) return neutral();
  if (state.wk.metric === "winner") return color(d.w);
  const unc = !(d.v.D && d.v.R);
  if (state.wk.metric === "uncontested") return unc ? color(d.w) : neutral();
  const [[, a], [, b] = [null, 0]] = top2(d.v);
  const mg = ((a - b) / sum(d.v)) * 100;
  return d3.interpolateRgb(neutral(), color(d.w))(0.2 + 0.8 * Math.min(1, mg / 50));
}
function buildWkMap() {
  const host = document.getElementById("wk-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 640;
  const height = Math.round(rect.height) || 400;
  const features = topojson.feature(topo, topo.objects.distrikter).features;
  const projection = d3.geoAlbersUsa().fitExtent([[6, 6], [width - 6, height - 6]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over kongressdistrikter");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => wkTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.wk.sel = f.id; wkRecolor(); });
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.distrikter, (a, b) => a !== b && a.properties.st !== b.properties.st)));
  const zoom = d3.zoom().scaleExtent([1, 60]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  wm = { svg, g, paths, mesh, path, zoom, features, width, height };
  wkRecolor();
}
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
  const k = Math.min(60, 0.8 / Math.max((x1 - x0) / wm.width, (y1 - y0) / wm.height));
  wm.svg.transition().duration(600).call(wm.zoom.transform, d3.zoomIdentity.translate(wm.width / 2, wm.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}
function wkRecolor() {
  if (!wm) return;
  wm.paths.attr("fill", (f) => wkFill(f.id)).classed("selected", (f) => f.id === state.wk.sel);
  wm.paths.filter((f) => f.id === state.wk.sel).raise();
  wm.mesh.raise();
  const data = Object.values(K);
  const lg = document.getElementById("wk-legend");
  const counts = {};
  const pick = state.wk.metric === "uncontested" ? data.filter((d) => !(d.v.D && d.v.R)) : data;
  for (const d of pick) counts[d.w] = (counts[d.w] || 0) + 1;
  lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>${state.wk.metric === "margin" ? '<p class="small muted" style="margin:4px 0 0">Sterkere farge betyr større margin (full farge ved 50 prosentpoeng).</p>' : state.wk.metric === "uncontested" ? `<p class="small muted" style="margin:4px 0 0">${pick.length} distrikter der det andre store partiet ikke stilte kandidat.</p>` : ""}`;
  wkDetail();
}
function wkTip(ev, code) {
  const d = K[code];
  if (!d) return;
  const tot = sum(d.v);
  const [[a, va], [b, vb] = ["", 0]] = top2(d.v);
  tip.show(`<div class="tt-title">${escapeHtml(distName(code))}</div>${ttRow(`${swatch(a)}${info(a).short}`, tot ? fmt.pct((va / tot) * 100) : "uten motkandidat")}${b && vb ? ttRow(`${swatch(b)}${info(b).short}`, fmt.pct((vb / tot) * 100)) : ""}`, ev);
}
function wkDetail() {
  const code = state.wk.sel;
  const d = code && K[code];
  const name = document.getElementById("wk-name");
  const sub = document.getElementById("wk-sub");
  const el = document.getElementById("wk-bars");
  const cands = document.getElementById("wk-cands");
  const note = document.getElementById("wk-note");
  if (!d) { name.textContent = "Velg et distrikt"; sub.textContent = "Klikk i kartet eller søk etter en delstat."; el.innerHTML = ""; cands.innerHTML = ""; note.textContent = ""; return; }
  const tot = sum(d.v);
  name.textContent = `${distName(code)} · 2024`;
  sub.textContent = `${fmt.int(tot)} stemmer`;
  cands.innerHTML = `<ul class="cand-list">${d.c.map(([k, v, nm]) => `<li><span>${swatch(k)}${escapeHtml(nm)} <span class="muted">${info(k).short}</span></span><span>${v ? `${fmt.int(v)} · ${fmt.dec1((v / tot) * 100)} %` : "uten motkandidat"}</span></li>`).join("")}</ul>`;
  el.innerHTML = "";
  const [[a, va], [, vb] = ["", 0]] = top2(d.v);
  note.innerHTML = !(d.v.D && d.v.R) ? `${escapeHtml(info(d.w).name)} hadde ingen motkandidat fra det andre store partiet.` : `${escapeHtml(info(a).short)} vant med ${fmt.dec1(((va - vb) / tot) * 100)} prosentpoengs margin.`;
}
async function initWk() {
  topo = await fetch("data/distriktskart.json").then((r) => r.json());
  document.getElementById("wk-list").innerHTML = Object.values(D.states).filter((n) => n !== "District of Columbia").map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  bindSeg("wkmetric", (v) => { state.wk.metric = v; wkRecolor(); });
  document.getElementById("wk-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim();
    if (!q) return;
    let ids;
    const m = q.toUpperCase().match(/^([A-Z]{2})[-\s]?(\d{1,2}|AL)$/);
    if (m && D.fips[m[1]]) {
      const id = `${D.fips[m[1]]}${m[2] === "AL" ? "00" : m[2].padStart(2, "0")}`;
      ids = [id];
    } else {
      const po = Object.entries(D.states).find(([, n]) => n.toLowerCase() === q.toLowerCase())?.[0] || Object.entries(D.states).find(([, n]) => n.toLowerCase().includes(q.toLowerCase()))?.[0];
      if (!po) return;
      ids = Object.keys(K).filter((c) => K[c].st === po);
    }
    ev.target.value = "";
    state.wk.sel = ids[0];
    wkRecolor();
    zoomTo(ids);
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !wm) return;
    const z = b.dataset.zoom;
    if (z === "in") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 2);
    else if (z === "out") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 0.5);
    else if (z === "reset") wm.svg.transition().duration(500).call(wm.zoom.transform, d3.zoomIdentity);
    else zoomAround(z, 18);
  });
  buildWkMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  const res = simulate(e, simRules());
  const lead = (res.D || 0) >= (res.R || 0) ? "D" : "R";
  const third = Object.entries(res).filter(([k]) => !["D", "R"].includes(k)).reduce((s, [, n]) => s + n, 0);
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(lead).short})`, `${res[lead]} seter`, res[lead] >= 218 ? "flertall alene (218)" : `${218 - res[lead]} fra flertall · faktisk ${e.seats[lead] || 0}`),
    kpi("Seter til småpartier", third, third ? "libertarianere og grønne" : "ingen over grensen"),
  ]);
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  const list = [...A.values()];
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (v) => Math.round(v), yDomain: [150, 300], refLine: 218,
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: list.map((x) => ({ x: x.e.year, y: x.e.seats.D || 0 })) },
      { name: "Simulert", color: color("D"), values: list.map((x) => ({ x: x.e.year, y: simulate(x.e, simRules()).D || 0 })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "state"; sim.method.value = "sainte-lague"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStates(); renderPres(); renderSim(); }
async function main() {
  [D, K] = await Promise.all([fetch("data/usa.json").then((r) => r.json()), fetch("data/distrikter.json").then((r) => r.json())]);
  for (const e of D.house) A.set(e.year, analyze(e));
  for (const p of D.president) PR.set(p.year, analyzePres(p));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  initSim();
  renderAll();
  initWk().catch((err) => { console.error(err); document.getElementById("wk-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (wm) buildWkMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (wm) wkRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
