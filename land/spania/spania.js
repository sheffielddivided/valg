// Spania-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, historicRules } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { PP: "#3d9be0", PSOE: "#f0444a", UPN: "#5a7fd0", IU: "#d04548", POD: "#a05ab5" };
const MAIN = ["PSOE", "PP", "VOX", "CS", "POD", "SUMAR", "IU", "UPYD", "ERC", "JUNTS", "PNV", "BILDU", "BNG", "CC"];
const state = { id: null, provId: "2026", dispro: "gallagher", strength: "votes", prov: { metric: "largest", party: "PP", sel: "28" } };
let D; let topo; let E = []; const A = new Map();

const info = (k) => D.families[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const ids = () => E.map((e) => e.id);
const label = (id) => A.get(id).e.label;
const axisLabel = (id) => ({ "2019A": "apr. 19", "2019N": "nov. 19" }[id] ?? id);
const famOf = (id) => (l) => D.listFamily[`${id}|${l}`] ?? "andre";

function analyze(e) {
  if (!e.detailed) {
    const votes = { ...e.votesPct };
    const total = Object.values(votes).reduce((a, b) => a + b, 0);
    const forPure = { ...votes };
    delete forPure.andre;
    const pure = highestAverages(forPure, 350, { method: "sainte-lague", firstDivisor: 1 });
    // ParlGov-andelene er allerede prosent av gyldige stemmer.
    return { e, votes, total, totalValid: 100, seats: e.seats, pure, gallagher: gallagher(votes, e.seats), lostLocal: null, byList: null, seatsPer: null };
  }
  const sim = simulate(e, historicRules(), famOf(e.id));
  const votes = {};
  let total = 0;
  let blank = 0;
  let lost = 0;
  for (const [c, p] of Object.entries(e.provinces)) {
    blank += p.blank;
    for (const [l, n] of Object.entries(p.lists)) {
      const f = famOf(e.id)(l);
      votes[f] = (votes[f] || 0) + n;
      total += n;
      if (!sim.byList[c][l]) lost += n;
    }
  }
  const forPure = { ...votes };
  delete forPure.andre;
  const pure = highestAverages(forPure, 350, { method: "sainte-lague", firstDivisor: 1 });
  return { e, votes, total, totalValid: total + blank, seats: sim.byFamily, pure, gallagher: gallagher(votes, sim.byFamily),
    lostLocal: (lost / total) * 100, byList: sim.byList, seatsPer: sim.seatsPer };
}
const moved = (a) => d3.sum(Object.keys({ ...a.seats, ...a.pure }), (k) => Math.max(0, (a.seats[k] || 0) - (a.pure[k] || 0)));
const pct = (a, k) => ((a.votes[k] || 0) / a.totalValid) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const main = document.querySelector('[data-picker="main"]');
  main.innerHTML = E.map((e) => `<button type="button" role="tab" data-id="${e.id}">${e.label}</button>`).join("");
  main.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) setElection(b.dataset.id); });
  const prov = document.querySelector('[data-picker="prov"]');
  prov.innerHTML = E.filter((e) => e.detailed).map((e) => `<button type="button" role="tab" data-id="${e.id}">${e.label}</button>`).join("");
  prov.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) { state.provId = b.dataset.id; sync(); provRecolor(); } });
}
function sync() {
  document.querySelectorAll('[data-picker="main"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.id === state.id));
  document.querySelectorAll('[data-picker="prov"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.id === state.provId));
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = label(state.id); });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setElection(id) {
  state.id = id;
  if (A.get(id).e.detailed) state.provId = id;
  sync();
  renderYear();
  provRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a23 = A.get("2023");
  const soria = a23.e.provinces["42"].population / a23.seatsPer["42"];
  const madrid = a23.e.provinces["28"].population / a23.seatsPer["28"];
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks, snitt 1977–2026", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Danmark 1,5 · Sverige 1,9 · Norge 3,2 · Storbritannia 23,7"),
    kpi("PP 2011", `${fmt.dec1(pct(A.get("2011"), "PP"))} → ${fmt.dec1((A.get("2011").seats.PP / 350) * 100)} %`, "stemmeandel → seteandel, rent flertall"),
    kpi("Innbyggere per sete 2023", `${fmt.int(Math.round(soria / 1000))} k / ${fmt.int(Math.round(madrid / 1000))} k`, "Soria mot Madrid"),
    kpi("Stemmer uten sete i provinsen", `${fmt.dec1(d3.mean(list.filter((a) => a.lostLocal != null), (a) => a.lostLocal))} %`, "snitt 1989–2026"),
  ].join("");
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.id);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.label}: 350 seter i 52 provinser, d'Hondt, 3 % sperregrense i provinsen.${e.detailed ? "" : " Bare landstall (ParlGov) for dette valget."}${e.provisional ? " Foreløpige tall fra valgnatten." : ""}`;
  const largest = Object.keys(a.seats).sort((x, y) => a.seats[y] - a.seats[x])[0];
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "moderat skjevhet" : "høy skjevhet"),
    kpi("Omfordelte seter", moved(a), "av 350 sammenlignet med ren proporsjonalitet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((a.seats[largest] / 350) * 100)} %`, a.seats[largest] >= 176 ? `rent flertall (${a.seats[largest]} seter)` : `${a.seats[largest]} seter, flertall krever 176`),
    kpi("Stemmer uten sete i provinsen", a.lostLocal == null ? "–" : `${fmt.dec1(a.lostLocal)} %`, "lister som ikke vant noe sete der de stilte"),
  ].join("");
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: a.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Én krets, ingen sperregrense" });
  const keys = order(new Set([...Object.keys(a.seats), ...Object.keys(a.pure)])).filter((k) => (a.seats[k] || 0) + (a.pure[k] || 0) > 0);
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${a.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';

  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(a.seats)])).filter((k) => pct(a, k) >= 0.5 || a.seats[k])
    .map((k) => ({ k, v: a.votes[k] || 0, s: a.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 56, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / 350) * 100));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 8)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 14, x((r.s / 350) * 100) - x(0), 8)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "andre" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer", e.detailed ? `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})` : fmt.pct(r.v))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / 350) * 100)})`)}${r.k === "andre" ? "" : ttRow("Proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());

  // Stemmer per sete
  const vpsFig = document.getElementById("vps-fig");
  vpsFig.hidden = !e.detailed;
  if (e.detailed) {
    const vr = rows.filter((r) => r.k !== "andre" && r.k !== "REG" && pct(a, r.k) >= 1).map((r) => ({ ...r, vps: r.s ? r.v / r.s : null })).sort((p, q) => (q.vps ?? q.v) - (p.vps ?? p.v));
    const ve = document.getElementById("vps");
    const vw = widthOf(ve);
    const vm = { l: 56, r: 160, t: 4, b: 22 };
    const vh = vm.t + vm.b + vr.length * 24;
    const vs = svgIn(ve, vw, vh);
    const vx = d3.scaleLinear().domain([0, d3.max(vr, (r) => r.vps ?? r.v)]).nice().range([vm.l, vw - vm.r]);
    vs.append("g").attr("class", "axis").attr("transform", `translate(0,${vh - vm.b})`).call(d3.axisBottom(vx).ticks(vw < 520 ? 3 : 6).tickFormat((d) => fmt.int(d))).call((gg) => gg.select(".domain").remove());
    const vg = vs.append("g").selectAll("g").data(vr).join("g").attr("transform", (_, i) => `translate(0,${vm.t + i * 24})`);
    vg.append("text").attr("x", vm.l - 8).attr("y", 16).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
    vg.append("path").attr("d", (r) => roundedBar(vx(0), 4, vx(r.vps ?? r.v) - vx(0), 14)).attr("fill", (r) => color(r.k)).attr("opacity", (r) => (r.vps ? 1 : 0.35));
    vg.append("text").attr("x", (r) => vx(r.vps ?? r.v) + 6).attr("y", 16).attr("class", "label tabular").text((r) => (r.vps ? `${fmt.int(r.vps)} per sete` : `${fmt.int(r.v)} stemmer, 0 seter`));
  }
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th>${e.detailed ? "<th>Stemmer</th>" : ""}<th>%</th><th>Seter</th><th>Proporsjonalt</th></tr></thead><tbody>
    ${[...rows].sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td>${e.detailed ? `<td>${fmt.int(r.v)}</td>` : ""}<td>${fmt.dec1(pct(a, r.k))}</td><td>${r.s}</td><td>${r.k === "andre" ? "–" : r.p}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "0 betyr at seteandelene speiler stemmeandelene perfekt.", series: () => [{ name: "Gallagher", color: cssVar("--accent"), get: (a) => a.gallagher }], f: (v) => fmt.dec1(v), dom: [0, 12] },
  lost: { t: "Stemmer uten sete i provinsen", d: "Andelen av stemmene som gikk til lister som ikke vant noe sete i provinsen der de stilte (fra 1989).", series: () => [{ name: "Andel stemmer", color: cssVar("--accent"), get: (a) => a.lostLocal }], f: (v) => `${Math.round(v)} %`, dom: [0, 20] },
  two: { t: "PSOE og PP: stemmer og seter", d: "Samlet andel for de to største partiene (AP før 1989).", series: () => [
    { name: "Stemmer", color: cssVar("--accent"), get: (a) => pct(a, "PSOE") + pct(a, "PP") },
    { name: "Seter", color: cssVar("--text-3"), dashed: true, get: (a) => (((a.seats.PSOE || 0) + (a.seats.PP || 0)) / 350) * 100 }], f: (v) => `${Math.round(v)} %`, dom: [30, 100] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const series = c.series().map((s) => ({ ...s, values: [...A.values()].map((a) => ({ x: a.e.id, y: s.get(a) })) }));
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), xLabel: label, axisLabel, tip, yFormat: c.f, yDomain: c.dom, series,
    onClick: (id) => { setElection(id); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
  document.getElementById("dispro-legend").innerHTML = series.length > 1 ? series.map((s) => `<span>${swatchHtml(s.color)}${s.name}</span>`).join("") : "";
}
function renderDuel() {
  const el = document.getElementById("duel-chart");
  const rows = [...A.values()].map((a) => ({ id: a.e.id, v: { PSOE: pct(a, "PSOE"), PP: pct(a, "PP") }, s: { PSOE: ((a.seats.PSOE || 0) / 350) * 100, PP: ((a.seats.PP || 0) / 350) * 100 }, n: { PSOE: a.seats.PSOE || 0, PP: a.seats.PP || 0 } }));
  const w = widthOf(el);
  const h = 320;
  const m = { l: 40, r: 12, t: 12, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ids()).range([m.l, w - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([0, 60]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => w > 800 || i % 2 === 0)).tickFormat(axisLabel));
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.id)},0)`);
  for (const [p, off] of [["PSOE", 0.32], ["PP", 0.68]]) {
    const cx = x.bandwidth() * off;
    g.append("line").attr("x1", cx).attr("x2", cx).attr("y1", (r) => y(r.v[p])).attr("y2", (r) => y(r.s[p])).attr("stroke", color(p)).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.v[p])).attr("r", 4.5).attr("fill", cssVar("--surface")).attr("stroke", color(p)).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.s[p])).attr("r", 4.5).attr("fill", color(p)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  }
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${label(r.id)}</div>${ttRow(`${swatch("PSOE")}PSOE`, `${fmt.pct(r.v.PSOE)} → ${r.n.PSOE} seter`)}${ttRow(`${swatch("PP")}PP / AP`, `${fmt.pct(r.v.PP)} → ${r.n.PP} seter`)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("duel-legend").innerHTML = `<span>${swatch("PSOE")}PSOE</span><span>${swatch("PP")}PP (AP til 1989)</span><span>○ stemmeandel</span><span>● seteandel</span>`;
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = ["BILDU", "IU", "POD", "SUMAR", "PSOE", "ERC", "JUNTS", "PNV", "BNG", "CC", "REG", "UCD", "CDS", "UPYD", "CS", "PP", "VOX", "andre"];
  const rows = [...A.values()].map((a) => {
    const o = { id: a.e.id };
    let rest = 100;
    for (const k of keys.slice(0, -1)) { o[k] = useSeats ? ((a.seats[k] || 0) / 350) * 100 : pct(a, k); rest -= o[k]; }
    o.andre = Math.max(0, rest);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 46 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(ids()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.id)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % (w < 520 ? 5 : 2) === 0 || i === ids().length - 1)).tickFormat(axisLabel));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 3).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.id) - px) < Math.abs(x(p.id) - px) ? q : p));
      hl.attr("x1", x(r.id)).attr("x2", x(r.id)).style("opacity", 1);
      tip.show(`<div class="tt-title">${label(r.id)} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- provinskart ----------
let pm = null;
function provData(code) {
  const a = A.get(state.provId);
  const p = a.e.provinces[code];
  if (!p) return null;
  const valid = Object.values(p.lists).reduce((x, y) => x + y, 0) + p.blank;
  const fam = {};
  for (const [l, n] of Object.entries(p.lists)) { const f = famOf(a.e.id)(l); fam[f] = (fam[f] || 0) + n; }
  const won = a.byList[code];
  const lost = Object.entries(p.lists).filter(([l]) => !won[l]).reduce((x, [, n]) => x + n, 0);
  const popTot = d3.sum(Object.values(a.e.provinces), (q) => q.population);
  const weight = (a.seatsPer[code] / p.population) / (350 / popTot);
  return { a, p, valid, fam, won, seats: a.seatsPer[code], lost: (lost / (valid - p.blank)) * 100, weight };
}
function provFill(code) {
  const d = provData(code);
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (!d) return neutral;
  const mt = state.prov.metric;
  if (mt === "largest") return color(Object.entries(d.fam).filter(([f]) => f !== "andre").sort((x, y) => y[1] - x[1])[0][0]);
  if (mt === "share") return d3.interpolateRgb(neutral, color(state.prov.party))(Math.min(1, ((d.fam[state.prov.party] || 0) / d.valid) * 100 / pm.scaleMax));
  if (mt === "weight") {
    const t = Math.max(-1, Math.min(1, Math.log2(d.weight) / 2));
    const blue = isDark() ? "#519ced" : "#1b64be";
    const red = isDark() ? "#eb6263" : "#c8382f";
    return t >= 0 ? d3.interpolateRgb(neutral, blue)(t) : d3.interpolateRgb(neutral, red)(-t);
  }
  if (mt === "seats") return (isDark() ? d3.interpolateRgb("#1d2a3a", "#84b9f3") : d3.interpolateRgb("#cce3fd", "#0f4a96"))(Math.min(1, Math.log(d.seats) / Math.log(37)));
  return (isDark() ? d3.interpolateRgb("#2c2e33", "#e76624") : d3.interpolateRgb("#f3ede4", "#b4460c"))(Math.min(1, d.lost / 30));
}
function buildProvMap() {
  const host = document.getElementById("prov-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 560;
  const height = Math.round(rect.height) || 470;
  const features = topojson.feature(topo, topo.objects.provinser).features;
  const canary = (f) => f.id === "35" || f.id === "38";
  const main = features.filter((f) => !canary(f));
  const proj = d3.geoConicConformal().rotate([3.5, 0]).parallels([36, 43]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: main });
  const cproj = d3.geoConicConformal().rotate([15.5, 0]).parallels([27, 29]).fitExtent([[8, height * 0.76], [width * 0.36, height - 8]], { type: "FeatureCollection", features: features.filter(canary) });
  const path = d3.geoPath(proj);
  const cpath = d3.geoPath(cproj);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over spanske provinser");
  svg.append("path").attr("d", `M${width * 0.38},${height * 0.74}V${height - 4}`).attr("stroke", cssVar("--line")).attr("fill", "none");
  svg.append("path").attr("d", `M4,${height * 0.74}H${width * 0.38}`).attr("stroke", cssVar("--line")).attr("fill", "none");
  const paths = svg.append("g").selectAll("path").data(features).join("path").attr("class", "kommune")
    .attr("d", (f) => (canary(f) ? cpath(f) : path(f)))
    .on("pointerenter pointermove", (ev, f) => provTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.prov.sel = f.id; provRecolor(); });
  pm = { svg, paths, scaleMax: 40 };
  provRecolor();
}
function provRecolor() {
  if (!pm) return;
  sync();
  const a = A.get(state.provId);
  const vals = Object.keys(a.e.provinces).map((c) => { const d = provData(c); return ((d.fam[state.prov.party] || 0) / d.valid) * 100; }).sort(d3.ascending);
  pm.scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
  pm.paths.attr("fill", (f) => provFill(f.id)).classed("selected", (f) => f.id === state.prov.sel);
  pm.paths.filter((f) => f.id === state.prov.sel).raise();
  provLegend();
  provDetail();
  renderScatter();
}
function provTip(ev, code) {
  const d = provData(code);
  if (!d) return;
  const top = Object.entries(d.won).sort((x, y) => y[1] - x[1]).map(([l, n]) => ttRow(`${swatch(famOf(d.a.e.id)(l))}${escapeHtml(l)}`, `${n} sete${n > 1 ? "r" : ""}`)).join("");
  tip.show(`<div class="tt-title">${escapeHtml(D.provinces[code])} · ${d.seats} seter</div>${top}${ttRow("Stemmevekt", `${fmt.dec2(d.weight)}×`)}${ttRow("Stemmer uten sete", fmt.pct(d.lost))}`, ev);
}
function provLegend() {
  const lg = document.getElementById("prov-legend");
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  const mt = state.prov.metric;
  if (mt === "largest") {
    const counts = {};
    for (const c of Object.keys(A.get(state.provId).e.provinces)) { const d = provData(c); const l = Object.entries(d.fam).filter(([f]) => f !== "andre").sort((x, y) => y[1] - x[1])[0][0]; counts[l] = (counts[l] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((p) => `<span>${swatch(p)}${info(p).short} (${counts[p]})</span>`).join("")}</div><p class="small muted" style="margin:4px 0 0">Antall provinser der partiet fikk flest stemmer.</p>`;
  } else if (mt === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral},${color(state.prov.party)})"></div><div class="grad-labels"><span>0 %</span><span>${pm.scaleMax} % eller mer</span></div>`;
  } else if (mt === "weight") {
    const stops = d3.range(-1, 1.01, 0.1).map((t) => provFillWeight(t)).join(",");
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${stops})"></div><div class="grad-labels"><span>¼× (svakere)</span><span>1×</span><span>4× (sterkere)</span></div>`;
  } else if (mt === "seats") {
    const gr = isDark() ? ["#1d2a3a", "#84b9f3"] : ["#cce3fd", "#0f4a96"];
    const mx = d3.max(Object.values(A.get(state.provId).seatsPer));
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${gr[0]},${gr[1]})"></div><div class="grad-labels"><span>1 sete</span><span>${mx} seter (Madrid)</span></div>`;
  } else {
    const gr = isDark() ? ["#2c2e33", "#e76624"] : ["#f3ede4", "#b4460c"];
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${gr[0]},${gr[1]})"></div><div class="grad-labels"><span>0 %</span><span>30 % eller mer</span></div>`;
  }
}
function provFillWeight(t) {
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  return t >= 0 ? d3.interpolateRgb(neutral, isDark() ? "#519ced" : "#1b64be")(t) : d3.interpolateRgb(neutral, isDark() ? "#eb6263" : "#c8382f")(-t);
}
function provDetail() {
  const code = state.prov.sel;
  const d = provData(code);
  document.getElementById("prov-name").textContent = `${D.provinces[code]} ${d.a.e.label}`;
  document.getElementById("prov-sub").textContent = `${D.regions[code]} · ${d.seats} seter · ${fmt.int(d.p.population)} innbyggere · stemmevekt ${fmt.dec2(d.weight)}× · ${fmt.pct(d.lost)} av stemmene uten sete`;
  const rows = Object.entries(d.p.lists).map(([l, n]) => ({ l, n, s: (n / d.valid) * 100, seats: d.won[l] || 0 })).filter((r) => r.s >= 1).sort((x, y) => y.n - x.n);
  const el = document.getElementById("prov-bars");
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: 150, r: 104 };
  const svg = svgIn(el, w, rows.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.s)]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", (r) => (r.seats ? "label-strong" : "label")).attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((r) => (r.l.length > 22 ? `${r.l.slice(0, 21)}…` : r.l));
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(r.s) - x(0), 14)).attr("fill", (r) => color(famOf(d.a.e.id)(r.l))).attr("opacity", (r) => (r.seats ? 1 : 0.4));
  g.append("text").attr("class", "label tabular").attr("x", (r) => x(r.s) + 6).attr("y", 16).text((r) => `${fmt.pct(r.s)}${r.seats ? ` · ${r.seats} sete${r.seats > 1 ? "r" : ""}` : ""}`);
  const det = [...A.values()].filter((a) => a.e.detailed);
  const fams = MAIN.filter((f) => det.some((a) => { const p = a.e.provinces[code]; let n = 0; for (const [l, v] of Object.entries(p.lists)) if (famOf(a.e.id)(l) === f) n += v; return n / (Object.values(p.lists).reduce((x, y) => x + y, 0) + p.blank) >= 0.05; }));
  lineChart(document.getElementById("prov-chart"), {
    xs: det.map((a) => a.e.id), xLabel: label, axisLabel, tip, height: 220, yDomain: [0, null], yFormat: (v, t) => (t ? fmt.pct(v) : `${Math.round(v)} %`),
    series: fams.map((f) => ({ name: info(f).short, color: color(f), values: det.map((a) => { const p = a.e.provinces[code]; let n = 0; for (const [l, v] of Object.entries(p.lists)) if (famOf(a.e.id)(l) === f) n += v; return { x: a.e.id, y: n ? (n / (Object.values(p.lists).reduce((x, y) => x + y, 0) + p.blank)) * 100 : null }; }) })),
  });
}
function renderProvChips() {
  const host = document.getElementById("prov-chips");
  host.hidden = state.prov.metric !== "share";
  host.innerHTML = MAIN.map((p) => `<button type="button" class="chip" data-k="${p}" aria-pressed="${p === state.prov.party}">${swatch(p)}${info(p).short}</button>`).join("");
}
function renderScatter() {
  const a = A.get(state.provId);
  const el = document.getElementById("scatter");
  const rows = Object.entries(a.e.provinces).map(([c, p]) => ({ c, pop: p.population, per: p.population / a.seatsPer[c], seats: a.seatsPer[c] }));
  const avg = d3.sum(rows, (r) => r.pop) / 350;
  const w = widthOf(el);
  const h = 320;
  const m = { l: 56, r: 16, t: 12, b: 34 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLog().domain(d3.extent(rows, (r) => r.pop)).nice().range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.per) * 1.08]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${fmt.int(d / 1000)} k`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues([3e4, 1e5, 3e5, 1e6, 3e6].filter((t) => t >= x.domain()[0] && t <= x.domain()[1])).tickFormat((d) => (d >= 1e6 ? `${d / 1e6} mill.` : `${fmt.int(d / 1000)} k`)));
  svg.append("text").attr("class", "annot").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Folketall");
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(avg)).attr("y2", y(avg)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  svg.append("g").selectAll("circle").data(rows).join("circle").attr("cx", (r) => x(r.pop)).attr("cy", (r) => y(r.per)).attr("r", (r) => 3 + Math.sqrt(r.seats))
    .attr("fill", (r) => (r.c === state.prov.sel ? cssVar("--warn") : cssVar("--accent"))).attr("opacity", 0.8).attr("stroke", cssVar("--surface"))
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(D.provinces[r.c])}</div>${ttRow("Folketall", fmt.int(r.pop))}${ttRow("Seter", r.seats)}${ttRow("Innbyggere per sete", fmt.int(r.per))}`, ev))
    .on("pointerleave", () => tip.hide())
    .on("click", (_, r) => { state.prov.sel = r.c; provRecolor(); });
  const labelled = rows.filter((r) => ["42", "44", "28", "08", "51", "52"].includes(r.c));
  // Ceuta/Melilla og Madrid/Barcelona ligger nær hverandre: plasser etikettene på hver sin side.
  const below = new Set(["51", "08"]);
  svg.append("g").selectAll("text").data(labelled).join("text").attr("class", "label").style("font-size", "11px")
    .attr("x", (r) => x(r.pop) + (r.c === "08" ? -8 : 8)).attr("text-anchor", (r) => (r.c === "08" ? "end" : "start"))
    .attr("y", (r) => y(r.per) + (below.has(r.c) ? 15 : -4)).text((r) => D.provinces[r.c]);
}
async function initProvinces() {
  topo = await fetch("data/provinskart.json").then((r) => r.json());
  document.getElementById("prov-list").innerHTML = Object.values(D.provinces).sort().map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  renderProvChips();
  bindSeg("provmetric", (v) => { state.prov.metric = v; renderProvChips(); provRecolor(); });
  document.getElementById("prov-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.prov.party = b.dataset.k; renderProvChips(); provRecolor(); });
  document.getElementById("prov-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    const hit = Object.entries(D.provinces).find(([, n]) => n.toLowerCase() === q) || Object.entries(D.provinces).find(([, n]) => n.toLowerCase().startsWith(q));
    if (hit) { state.prov.sel = hit[0]; ev.target.value = ""; provRecolor(); }
  });
  buildProvMap();
}

// ---------- simulator ----------
const sim = {};
function simRules() {
  return { system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, minSeats: +sim.min.value, total: +sim.total.value };
}
function runSim(e, rules) {
  const ee = { ...e, regionOf: (c) => D.regions[c] };
  return simulate(ee, rules, famOf(e.id)).byFamily;
}
function renderSim() {
  const a = A.get(sim.year.value);
  const rules = simRules();
  sim.totalOut.textContent = rules.total;
  sim.minOut.textContent = rules.minSeats;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  sim.minWrap.hidden = rules.system !== "provinser";
  const res = runSim(a.e, rules);
  const need = Math.floor(rules.total / 2) + 1;
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const right = (res.PP || 0) + (res.VOX || 0) + (res.UPN || 0);
  sim.kpis.innerHTML = [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(largest).short})`, `${res[largest]} seter`, res[largest] >= need ? `rent flertall (${need} trengs)` : `${need} trengs for flertall`),
    kpi("PP + Vox + UPN", right, right >= need ? `flertall (${need} trengs)` : `ikke flertall (${need} trengs)`),
  ].join("");
  const keys = order(new Set([...Object.keys(a.seats), ...Object.keys(res)])).filter((k) => (a.seats[k] || res[k]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Endring</th></tr></thead><tbody>
    ${keys.map((k) => { const d = (res[k] || 0) - (a.seats[k] || 0); return `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${a.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d === 0 ? "±0" : fmt.signed(d)}</td></tr>`; }).join("")}</tbody></table>`;
  const det = [...A.values()].filter((x) => x.e.detailed);
  lineChart(document.getElementById("sim-all-chart"), {
    xs: det.map((x) => x.e.id), xLabel: label, axisLabel, tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: det.map((x) => ({ x: x.e.id, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: det.map((x) => ({ x: x.e.id, y: gallagher(x.votes, runSim(x.e, rules)) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "total", "min", "thr", "kpis", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.totalOut = document.getElementById("sim-total-out");
  sim.minOut = document.getElementById("sim-min-out");
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.minWrap = document.getElementById("sim-min-wrap");
  sim.year.innerHTML = E.filter((e) => e.detailed).reverse().map((e) => `<option value="${e.id}">${e.label}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.total, sim.min, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "provinser"; sim.method.value = "dhondt"; sim.total.value = 350; sim.min.value = 2; sim.thr.value = 3; renderSim(); });
}
function renderValidation() {
  const GROUP = { POD: "VENSTRE", IU: "VENSTRE", SUMAR: "VENSTRE", MASPAIS: "VENSTRE", BILDU: "ABERTZALE", EA: "ABERTZALE", REG: "SMÅ", andre: "SMÅ", PA: "SMÅ", UPN: "SMÅ", CUP: "SMÅ", PSP: "SMÅ" };
  const grp = (o) => { const t = {}; for (const [k, n] of Object.entries(o || {})) { const g = GROUP[k] ?? k; t[g] = (t[g] || 0) + n; } return t; };
  const F23 = { PP: 137, PSOE: 121, VOX: 33, SUMAR: 31, ERC: 7, JUNTS: 7, BILDU: 6, PNV: 5, BNG: 1, CC: 1, UPN: 1 };
  document.getElementById("validation-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Fasit</th><th>Avvik (seter)</th></tr></thead><tbody>${E.filter((e) => e.detailed).map((e) => {
    const facit = e.id === "2023" ? F23 : e.factSeats;
    if (!facit) return `<tr><td>${e.label}</td><td>Ingen ennå</td><td>–</td></tr>`;
    const s = grp(A.get(e.id).seats);
    const f = grp(facit);
    const miss = d3.sum(Object.keys({ ...s, ...f }), (k) => Math.max(0, (f[k] || 0) - (s[k] || 0)));
    return `<tr><td>${e.label}</td><td>${e.id === "2023" ? "Offisielt resultat" : "ParlGov"}</td><td>${miss}</td></tr>`;
  }).join("")}</tbody></table>`;
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderDuel(); renderStrength(); renderSim();
}
async function main() {
  D = await fetch("data/spania.json").then((r) => r.json());
  E = D.elections;
  for (const e of E) A.set(e.id, analyze(e));
  state.id = E.at(-1).id;
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderValidation();
  renderAll();
  initProvinces().catch((err) => { console.error(err); document.getElementById("prov-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (pm) buildProvMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderProvChips(); renderAll(); if (pm) buildProvMap(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
