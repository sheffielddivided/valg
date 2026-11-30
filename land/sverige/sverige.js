// Sverige-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, historicRules, nationalVotes } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { V: "#d8424a", S: "#f2475c", MP: "#6cbf5a", C: "#2bb35c", FP: "#5c95db", KD: "#3d7fd1", M: "#6ccaf0", NYD: "#f5d33a", SD: "#e6e62e", "ÖVRIGA": "#8a8a8a" };
const MAIN = ["V", "S", "MP", "C", "FP", "KD", "M", "SD"];
const BLOCS = {
  klassisk: { names: ["Rødgrønne", "Borgerlige"], L: ["V", "S", "MP"], R: ["C", "FP", "KD", "M"] },
  tido: { names: ["Opposisjonen", "Tidö-partiene"], L: ["V", "S", "MP", "C"], R: ["FP", "KD", "M", "SD"] },
};

const state = { year: 2026, dispro: "gallagher", strength: "votes", bonus: new Set(["S", "M", "SD", "C", "V"]), bloc: {}, blocPreset: "klassisk", kom: { metric: "largest", party: "S", sel: "0180" } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() ? DARK[k] : info(k).color) ?? "#999";
const swatch = (k) => swatchHtml(color(k));
const years = () => D.elections.map((e) => e.year);
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));

function analyze(e) {
  const votes = nationalVotes(e);
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const seats = e.nationalResult;
  const forPure = { ...votes };
  delete forPure["ÖVRIGA"];
  const pure = highestAverages(forPure, e.seats, { method: "sainte-lague", firstDivisor: 1 });
  let moved = 0;
  for (const k of new Set([...Object.keys(seats), ...Object.keys(pure)])) moved += Math.max(0, (seats[k] || 0) - (pure[k] || 0));
  const wasted = Object.fromEntries(Object.entries(votes).filter(([k]) => !seats[k]).map(([k, n]) => [k, (n / total) * 100]));
  return {
    e, votes, total, seats, pure, moved, wasted,
    gallagher: gallagher(votes, seats),
    wastedPct: Object.values(wasted).reduce((a, b) => a + b, 0),
    turnout: ((total + e.invalid) / e.eligible["00"]) * 100,
  };
}

// ---------- årvelgere ----------
function buildPickers() {
  document.querySelectorAll("[data-picker]").forEach((host) => {
    host.innerHTML = "";
    for (const y of years()) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = y;
      b.dataset.year = y;
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => setYear(y));
      host.appendChild(b);
    }
  });
}
function syncPickers() {
  document.querySelectorAll("[data-picker] button").forEach((b) => {
    b.setAttribute("aria-selected", +b.dataset.year === state.year);
    b.tabIndex = +b.dataset.year === state.year ? 0 : -1;
  });
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll("[data-picker]").forEach((host) => {
    const b = host.querySelector(`[data-year="${state.year}"]`);
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  });
}
function setYear(y) {
  state.year = y;
  syncPickers();
  renderYear();
  komRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const avg = d3.mean(list, (a) => a.gallagher);
  const worst = d3.greatest(list, (a) => a.wastedPct);
  const last = A.get(2026);
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks, snitt 1973–2026", fmt.dec1(avg), "Norge 2005–2025: 3,2 · Storbritannia 2024: 23,7"),
    kpi("Gallagher-indeks 2026", fmt.dec1(last.gallagher), `${last.moved} av 349 mandater omfordelt mot ren proporsjonalitet`),
    kpi("Mest stemmer uten uttelling", `${fmt.dec1(worst.wastedPct)} %`, `i ${worst.e.year}, på partier under sperregrensen`),
    kpi("Valgdeltakelse 2026", fmt.pct(last.turnout), "inkludert blanke og ugyldige stemmer"),
  ].join("");
}

// ---------- ett valg ----------
function rulesText(e) {
  return `${e.seats} mandater: ${e.rules.fixed} faste i ${e.districts.length} valgkretser og ${e.rules.levelling} utjevningsmandater · første delingstall ${fmt.dec1(e.rules.firstDivisor)} · sperregrense 4 % nasjonalt eller 12 % i en valgkrets.`;
}
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  document.getElementById("rules-note").textContent = `Regler i ${e.year}: ${rulesText(e)}`;
  const largest = Object.keys(a.seats).sort((x, y) => a.seats[y] - a.seats[x])[0];
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 2 ? "svært lav skjevhet" : a.gallagher < 4 ? "lav skjevhet" : "moderat skjevhet"),
    kpi("Omfordelte mandater", a.moved, `av ${e.seats} sammenlignet med ren proporsjonalitet`),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1((a.votes[largest] / a.total) * 100)} → ${fmt.dec1((a.seats[largest] / e.seats) * 100)} %`, "stemmeandel → mandatandel"),
    kpi("Stemmer uten uttelling", `${fmt.dec1(a.wastedPct)} %`, `valgdeltakelse ${fmt.pct(a.turnout)}`),
  ].join("");
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: a.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Rent proporsjonalt" });
  const keys = order(new Set([...Object.keys(a.seats), ...Object.keys(a.pure)]));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${a.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';

  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(a.seats)])).map((k) => ({ k, v: a.votes[k] || 0, s: a.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 30;
  const m = { l: 48, r: 56, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(r.v / a.total, r.s / e.seats)) * 100;
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 5, x((r.v / a.total) * 100) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 16, x((r.s / e.seats) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "ÖVRIGA" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer", `${fmt.int(r.v)} (${fmt.pct((r.v / a.total) * 100)})`)}${ttRow("Mandater", `${r.s} (${fmt.pct((r.s / e.seats) * 100)})`)}${r.k === "ÖVRIGA" ? "" : ttRow("Rent proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());

  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer</th><th>%</th><th>Mandater</th><th>%</th><th>Rent prop.</th></tr></thead><tbody>
    ${rows.sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1((r.v / a.total) * 100)}</td><td>${r.s}</td><td>${fmt.dec1((r.s / e.seats) * 100)}</td><td>${r.k === "ÖVRIGA" ? "–" : r.p}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td>${fmt.int(a.total)}</td><td>100</td><td>${e.seats}</td><td>100</td><td></td></tr></tbody></table>
    ${e.year === 1991 ? '<p class="small muted">Ny demokratis stemmer per valgkrets er beregnet ut fra «övriga» (se metode).</p>' : ""}`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { title: "Gallagher-indeksen", desc: "0 betyr at mandatandelene speiler stemmeandelene perfekt.", get: (a) => a.gallagher, f: (d) => fmt.dec1(d), dom: [0, 6] },
  wasted: { title: "Stemmer uten uttelling", desc: "Andelen av stemmene som gikk til partier som ikke fikk noe mandat.", get: (a) => a.wastedPct, f: (d) => `${fmt.dec1(d)} %`, dom: [0, 8] },
  turnout: { title: "Valgdeltakelse", desc: "Avgitte stemmer, inkludert blanke og ugyldige, i prosent av stemmeberettigede.", get: (a) => a.turnout, f: (d) => `${Math.round(d)} %`, dom: [70, 100] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.title;
  document.getElementById("dispro-desc").textContent = c.desc;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom,
    annotations: [{ x: 2018, text: "Første delingstall 1,2" }],
    series: [{ name: c.title, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = ["V", "S", "MP", "C", "FP", "KD", "M", "NYD", "SD", "ÖVRIGA"];
  const rows = [...A.values()].map((a) => {
    const src = useSeats ? a.seats : a.votes;
    const tot = useSeats ? a.e.seats : a.total;
    return Object.fromEntries([["year", a.e.year], ...keys.map((k) => [k, ((src[k] || 0) / tot) * 100])]);
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 46 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", d3.area().x((d) => x(d.data.year)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.2);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => i % (w < 520 ? 5 : 2) === 0 || i === years().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.year) - px) < Math.abs(x(p.year) - px) ? q : p));
      hl.attr("x1", x(r.year)).attr("x2", x(r.year)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.year} · ${useSeats ? "mandater" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.3).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}
function renderBonusChips() {
  const host = document.getElementById("bonus-chips");
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${state.bonus.has(k)}">${swatch(k)}${info(k).short}</button>`).join("");
  host.onclick = (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    const k = b.dataset.k;
    if (state.bonus.has(k)) state.bonus.delete(k); else state.bonus.add(k);
    b.setAttribute("aria-pressed", state.bonus.has(k));
    renderBonus();
  };
}
function renderBonus() {
  lineChart(document.getElementById("bonus-chart"), {
    xs: years(), tip, zero: true, height: 280, yDomain: [-4, 4],
    yFormat: (d, t) => (t ? `${fmt.pp(d)} pp` : `${d > 0 ? "+" : ""}${fmt.int(d)}`),
    series: MAIN.filter((k) => state.bonus.has(k)).map((k) => ({
      name: info(k).short, color: color(k),
      values: [...A.values()].map((a) => ({ x: a.e.year, y: a.votes[k] ? ((a.seats[k] || 0) / a.e.seats - a.votes[k] / a.total) * 100 : null })),
    })),
  });
}

// ---------- sperregrensen ----------
function renderSperre() {
  const el = document.getElementById("sperre-chart");
  const keys = ["MP", "KD", "NYD", "SD", "ÖVRIGA"];
  const rows = [...A.values()].map((a) => Object.fromEntries([["year", a.e.year], ...keys.map((k) => [k, a.wasted[k] || 0])]));
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 280;
  const m = { l: 40, r: 12, t: 10, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(years()).range([m.l, w - m.r]).padding(0.25);
  const y = d3.scaleLinear().domain([0, 6]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => w > 640 || i % 2 === 0)));
  svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key))
    .selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
    .attr("x", (d) => x(d.data.year)).attr("width", x.bandwidth())
    .attr("y", (d) => y(d[1])).attr("height", (d) => Math.max(0, y(d[0]) - y(d[1]) - (d[1] - d[0] > 0.05 ? 1 : 0)));
  svg.append("g").selectAll("rect").data(rows).join("rect").attr("x", (r) => x(r.year)).attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${r.year}</div>${keys.filter((k) => r[k] > 0).map((k) => ttRow(`${swatch(k)}${info(k).name}`, fmt.pct(r[k]))).join("")}${ttRow("Sum", fmt.pct(d3.sum(keys, (k) => r[k])))}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("sperre-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
}

// ---------- blokker ----------
function applyPreset(name) {
  state.blocPreset = name;
  state.bloc = {};
  for (const k of BLOCS[name].L) state.bloc[k] = "L";
  for (const k of BLOCS[name].R) state.bloc[k] = "R";
}
function renderBlocChips() {
  const [nl, nr] = BLOCS[state.blocPreset].names;
  const host = document.getElementById("bloc-chips");
  host.innerHTML = [...MAIN, "NYD"].map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${!!state.bloc[k]}">${swatch(k)}${info(k).short} <span class="side">${state.bloc[k] === "L" ? nl : state.bloc[k] === "R" ? nr : "Utenfor"}</span></button>`).join("");
  host.onclick = (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    const k = b.dataset.k;
    state.bloc[k] = state.bloc[k] === "L" ? "R" : state.bloc[k] === "R" ? undefined : "L";
    renderBlocChips();
    renderBlocs();
  };
}
function renderBlocs() {
  const [nl, nr] = BLOCS[state.blocPreset].names;
  const C = isDark() ? { L: "#f0504a", R: "#6aa9ef" } : { L: "#d42a2a", R: "#1f64b8" };
  const rows = [...A.values()].map((a) => {
    const sum = (src, side) => Object.entries(src).filter(([k]) => state.bloc[k] === side).reduce((s, [, n]) => s + n, 0);
    const r = { year: a.e.year, n: a.e.seats, v: {}, s: {}, sn: {} };
    for (const side of ["L", "R"]) { r.v[side] = (sum(a.votes, side) / a.total) * 100; r.sn[side] = sum(a.seats, side); r.s[side] = (r.sn[side] / a.e.seats) * 100; }
    r.flip = r.sn.L !== r.sn.R && (r.v.L > r.v.R) !== (r.sn.L > r.sn.R);
    r.tie = r.sn.L === r.sn.R;
    return r;
  });
  const el = document.getElementById("bloc-chart");
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: 12, t: 24, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(years()).range([m.l, w - m.r]).padding(0.2);
  const lo = Math.min(30, d3.min(rows, (r) => Math.min(r.v.L, r.v.R, r.s.L, r.s.R)));
  const y = d3.scaleLinear().domain([Math.floor(lo / 5) * 5, 65]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => w > 640 || i % 2 === 0)));
  svg.append("g").selectAll("rect").data(rows.filter((r) => r.flip || r.tie)).join("rect")
    .attr("x", (r) => x(r.year) - (x.step() * x.padding()) / 2).attr("width", x.step()).attr("y", m.t).attr("height", h - m.t - m.b)
    .attr("fill", cssVar("--warn")).attr("opacity", 0.12);
  svg.append("g").selectAll("text").data(rows.filter((r) => r.tie)).join("text").attr("class", "annot").attr("text-anchor", "middle")
    .attr("x", (r) => x(r.year) + x.bandwidth() / 2).attr("y", m.t - 8).text("uavgjort");
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.year)},0)`);
  for (const [side, off] of [["L", 0.32], ["R", 0.68]]) {
    const cx = x.bandwidth() * off;
    g.append("line").attr("x1", cx).attr("x2", cx).attr("y1", (r) => y(r.v[side])).attr("y2", (r) => y(r.s[side])).attr("stroke", C[side]).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.v[side])).attr("r", 4.5).attr("fill", cssVar("--surface")).attr("stroke", C[side]).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.s[side])).attr("r", 4.5).attr("fill", C[side]).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  }
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${r.year}</div>
      ${ttRow(`${swatchHtml(C.L)}${nl}`, `${fmt.pct(r.v.L)} → ${r.sn.L} mand.`)}${ttRow(`${swatchHtml(C.R)}${nr}`, `${fmt.pct(r.v.R)} → ${r.sn.R} mand.`)}
      ${ttRow("Flertall", Math.floor(r.n / 2) + 1)}${r.tie ? '<div style="margin-top:4px">Uavgjort i mandater.</div>' : r.flip ? '<div style="margin-top:4px">Blokken med flest stemmer fikk færrest mandater.</div>' : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  const flips = rows.filter((r) => r.flip).map((r) => r.year);
  const ties = rows.filter((r) => r.tie).map((r) => r.year);
  document.getElementById("bloc-summary").innerHTML = `<span class="legend-row" style="display:inline-flex;margin:0 0 6px"><span>${swatchHtml(C.L)}${nl}</span><span>${swatchHtml(C.R)}${nr}</span><span>○ stemmeandel</span><span>● mandatandel</span></span><br>`
    + (flips.length ? `Blokken med flest stemmer fikk færrest mandater i <strong>${flips.join(", ")}</strong>. ` : "Blokken med flest stemmer fikk aldri færrest mandater. ")
    + (ties.length ? `Uavgjort i mandater: <strong>${ties.join(", ")}</strong>.` : "");
}

// ---------- kommunekart ----------
let komMap = null;
function krow(code, y) {
  const r = K.valg[String(y)]?.[code];
  if (!r) return null;
  const fams = {};
  K.kolonner.slice(2).forEach((p, i) => { if (r[i + 2]) fams[p] = r[i + 2]; });
  return { eligible: r[0], valid: r[1], fams };
}
const kshare = (r, p) => (r ? ((r.fams[p] || 0) / r.valid) * 100 : null);
const klargest = (r) => Object.entries(r.fams).filter(([p]) => p !== "ÖVRIGA").sort((a, b) => b[1] - a[1])[0][0];
const prevYear = (y) => { const ys = years(); const i = ys.indexOf(y); return i > 0 ? ys[i - 1] : null; };
const turnoutK = (r) => Math.min(100, (r.valid / r.eligible) * 100);

function komFill(code) {
  const y = state.year;
  const r = krow(code, y);
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  const missing = isDark() ? "#202124" : "#f7f6f3";
  if (!r) return missing;
  const mtr = state.kom.metric;
  if (mtr === "largest") return color(klargest(r));
  if (mtr === "share") return d3.interpolateRgb(neutral, color(state.kom.party))(Math.min(1, kshare(r, state.kom.party) / komMap.scaleMax));
  if (mtr === "change") {
    const p = prevYear(y);
    const rp = p && krow(code, p);
    if (!rp) return missing;
    const t = Math.max(-1, Math.min(1, (kshare(r, state.kom.party) - kshare(rp, state.kom.party)) / komMap.changeMax));
    const pos = isDark() ? "#519ced" : "#1b64be";
    const neg = isDark() ? "#e76624" : "#c4540f";
    return t >= 0 ? d3.interpolateRgb(neutral, pos)(t) : d3.interpolateRgb(neutral, neg)(-t);
  }
  return (isDark() ? d3.interpolateRgb("#1d2a3a", "#84b9f3") : d3.interpolateRgb("#cce3fd", "#0f4a96"))(Math.max(0, Math.min(1, (turnoutK(r) - 70) / 25)));
}

function komScales() {
  const y = state.year;
  const codes = Object.keys(K.kommuner);
  const vals = codes.map((c) => kshare(krow(c, y), state.kom.party)).filter((v) => v != null).sort(d3.ascending);
  komMap.scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
  const p = prevYear(y);
  const ds = p ? codes.map((c) => { const a = krow(c, y); const b = krow(c, p); return a && b ? Math.abs(kshare(a, state.kom.party) - kshare(b, state.kom.party)) : null; }).filter((v) => v != null).sort(d3.ascending) : [];
  komMap.changeMax = Math.max(2, Math.ceil((d3.quantile(ds, 0.95) || 5) / 2) * 2);
}

function buildKomMap() {
  const host = document.getElementById("kom-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 620;
  const features = topojson.feature(topo, topo.objects.kommuner).features;
  const projection = d3.geoTransverseMercator().rotate([-15, 0]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over svenske kommuner");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => komTip(ev, f.id))
    .on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.kom.sel = f.id; komRecolor(); });
  const mesh = g.append("path").attr("class", "distrikt");
  const zoom = d3.zoom().scaleExtent([1, 30]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  komMap = { svg, g, paths, mesh, path, zoom, projection, features, width, height, scaleMax: 50, changeMax: 10 };
  komRecolor();
}

function zoomTo(codes) {
  const fs = komMap.features.filter((f) => codes.includes(f.id));
  const [[x0, y0], [x1, y1]] = komMap.path.bounds({ type: "FeatureCollection", features: fs });
  const k = Math.min(30, 0.85 / Math.max((x1 - x0) / komMap.width, (y1 - y0) / komMap.height));
  komMap.svg.transition().duration(600).call(komMap.zoom.transform, d3.zoomIdentity.translate(komMap.width / 2, komMap.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}

function komRecolor() {
  if (!komMap) return;
  komScales();
  const vk = K.valkrets[String(state.year)] || {};
  komMap.paths.attr("fill", (f) => komFill(f.id)).classed("selected", (f) => f.id === state.kom.sel);
  komMap.paths.filter((f) => f.id === state.kom.sel).raise();
  komMap.mesh.attr("d", komMap.path(topojson.mesh(topo, topo.objects.kommuner, (a, b) => a !== b && vk[a.id] && vk[b.id] && vk[a.id] !== vk[b.id]))).raise();
  komLegend();
  komDetail();
}

function komTip(ev, code) {
  const r = krow(code, state.year);
  const name = K.kommuner[code] ?? code;
  if (!r) { tip.show(`<div class="tt-title">${escapeHtml(name)}</div><div class="muted">Var del av en annen kommune i ${state.year}</div>`, ev); return; }
  const top = Object.entries(r.fams).filter(([p]) => p !== "ÖVRIGA").sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([p, n]) => ttRow(`${swatch(p)}${info(p).short}`, fmt.pct((n / r.valid) * 100))).join("");
  let extra = "";
  if (state.kom.metric === "change") {
    const p = prevYear(state.year);
    const rp = p && krow(code, p);
    if (rp) extra = ttRow(`Endring ${info(state.kom.party).short} siden ${p}`, `${fmt.pp(kshare(r, state.kom.party) - kshare(rp, state.kom.party))} pp`);
  }
  const vk = K.valkrets[String(state.year)]?.[code];
  tip.show(`<div class="tt-title">${escapeHtml(name)} ${state.year}</div>${top}${extra}${ttRow("Valgdeltakelse", fmt.pct(turnoutK(r)))}${vk ? `<div class="small muted">${escapeHtml(D.districts[vk])}</div>` : ""}`, ev);
}

function komLegend() {
  const lg = document.getElementById("kom-legend");
  const y = state.year;
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (state.kom.metric === "largest") {
    const counts = {};
    for (const c of Object.keys(K.kommuner)) { const r = krow(c, y); if (r) { const l = klargest(r); counts[l] = (counts[l] || 0) + 1; } }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((p) => `<span>${swatch(p)}${info(p).short} (${counts[p]})</span>`).join("")}</div><p class="small muted" style="margin:4px 0 0">Antall kommuner der partiet er størst.</p>`;
  } else if (state.kom.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral},${color(state.kom.party)})"></div><div class="grad-labels"><span>0 %</span><span>${komMap.scaleMax} % eller mer</span></div>`;
  } else if (state.kom.metric === "change") {
    const p = prevYear(y);
    const pos = isDark() ? "#519ced" : "#1b64be";
    const neg = isDark() ? "#e76624" : "#c4540f";
    lg.innerHTML = p ? `<div class="grad" style="background:linear-gradient(90deg,${neg},${neutral},${pos})"></div><div class="grad-labels"><span>−${komMap.changeMax} pp</span><span>uendret</span><span>+${komMap.changeMax} pp</span></div><p class="small muted" style="margin:4px 0 0">Endring i ${escapeHtml(info(state.kom.party).short)}s oppslutning fra ${p} til ${y}.</p>` : '<p class="small muted">1973 er første valg i serien.</p>';
  } else {
    const gr = isDark() ? ["#1d2a3a", "#84b9f3"] : ["#cce3fd", "#0f4a96"];
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${gr[0]},${gr[1]})"></div><div class="grad-labels"><span>70 % eller lavere</span><span>95 % eller høyere</span></div><p class="small muted" style="margin:4px 0 0">Godkjente stemmer i prosent av stemmeberettigede.</p>`;
  }
}

function komDetail() {
  const code = state.kom.sel;
  const name = K.kommuner[code] ?? code;
  const y = state.year;
  const r = krow(code, y);
  document.getElementById("kom-name").textContent = `${name} ${y}`;
  const bars = document.getElementById("kom-bars");
  if (!r) {
    document.getElementById("kom-sub").textContent = `Kommunen fantes ikke som egen kommune i ${y}.`;
    bars.innerHTML = "";
  } else {
    const vk = K.valkrets[String(y)]?.[code];
    document.getElementById("kom-sub").textContent = `${vk ? D.districts[vk] : ""} · ${fmt.int(r.valid)} godkjente stemmer · valgdeltakelse ${fmt.pct(turnoutK(r))}`;
    const rows = Object.entries(r.fams).map(([p, n]) => ({ p, s: (n / r.valid) * 100 })).sort((a, b) => (a.p === "ÖVRIGA") - (b.p === "ÖVRIGA") || b.s - a.s);
    const w = widthOf(bars);
    const rowH = 24;
    const m = { l: 52, r: 64 };
    const svg = svgIn(bars, w, rows.length * rowH + 4);
    const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.s)]).range([m.l, w - m.r]);
    const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((d) => info(d.p).short);
    g.append("path").attr("d", (d) => roundedBar(x(0), 5, x(d.s) - x(0), 14)).attr("fill", (d) => color(d.p));
    g.append("text").attr("class", "label tabular").attr("x", (d) => x(d.s) + 6).attr("y", 16).text((d) => fmt.pct(d.s));
  }
  const parts = MAIN.filter((p) => years().some((yy) => (kshare(krow(code, yy), p) || 0) >= 3));
  lineChart(document.getElementById("kom-chart"), {
    xs: years(), tip, height: 240, yDomain: [0, null], yFormat: (v, t) => (t ? fmt.pct(v) : `${Math.round(v)} %`),
    series: parts.map((p) => ({ name: info(p).short, color: color(p), values: years().map((yy) => { const rr = krow(code, yy); return { x: yy, y: rr ? kshare(rr, p) : null }; }) })),
  });
}

function renderKomChips() {
  const host = document.getElementById("kom-party-chips");
  host.hidden = !["share", "change"].includes(state.kom.metric);
  host.innerHTML = MAIN.map((p) => `<button type="button" class="chip" data-k="${p}" aria-pressed="${p === state.kom.party}">${swatch(p)}${info(p).short}</button>`).join("");
}

async function initKommuner() {
  [K, topo] = await Promise.all([fetch("data/kommuner.json").then((r) => r.json()), fetch("data/kommunekart.json").then((r) => r.json())]);
  document.getElementById("kom-list").innerHTML = Object.values(K.kommuner).sort().map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  renderKomChips();
  bindSeg("kommetric", (v) => { state.kom.metric = v; renderKomChips(); komRecolor(); });
  document.getElementById("kom-party-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    state.kom.party = b.dataset.k;
    renderKomChips();
    komRecolor();
  });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    const hit = Object.entries(K.kommuner).find(([, n]) => n.toLowerCase() === q) || Object.entries(K.kommuner).find(([, n]) => n.toLowerCase().startsWith(q));
    if (hit) { state.kom.sel = hit[0]; ev.target.value = ""; komRecolor(); zoomTo([hit[0]]); }
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !komMap) return;
    const z = b.dataset.zoom;
    if (z === "in") komMap.svg.transition().duration(300).call(komMap.zoom.scaleBy, 2);
    if (z === "out") komMap.svg.transition().duration(300).call(komMap.zoom.scaleBy, 0.5);
    if (z === "reset") komMap.svg.transition().duration(500).call(komMap.zoom.transform, d3.zoomIdentity);
    if (z === "syd") zoomTo(komMap.features.filter((f) => ["12", "13", "14", "07", "10"].includes(f.id.slice(0, 2))).map((f) => f.id));
  });
  buildKomMap();
}

// ---------- simulator ----------
const sim = {};
function simRules(e) {
  const m = sim.method.value;
  return {
    system: sim.system.value,
    method: m === "dhondt" ? "dhondt" : "sainte-lague",
    firstDivisor: m === "dhondt" ? 1 : +m,
    threshold: +sim.thr.value / 100,
    districtThreshold: 0.12,
    fixed: e.seats - +sim.lev.value,
    levelling: +sim.lev.value,
    levellingFirstDivisor: e.year >= 1991 ? 1 : (m === "dhondt" ? 1 : +m),
  };
}
function isHistoric(e) {
  return sim.system.value === "svensk" && sim.method.value === String(e.rules.firstDivisor) && +sim.lev.value === e.rules.levelling && +sim.thr.value === 4;
}
function setHistoric() {
  const e = A.get(+sim.year.value).e;
  sim.method.value = String(e.rules.firstDivisor);
  sim.system.value = "svensk";
  sim.lev.value = e.rules.levelling;
  sim.thr.value = 4;
}
function runSim(e) {
  return simulate(e, isHistoric(e) ? historicRules(e) : simRules(e)).national;
}
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.levOut.textContent = sim.lev.value;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  sim.lev.disabled = sim.system.value !== "svensk";
  sim.hint.textContent = sim.system.value === "nasjonal"
    ? "Med én landsdekkende krets gjelder sperregrensen alle mandater."
    : sim.system.value === "kretser"
      ? "Alle 349 mandater fordeles i de 29 valgkretsene, uten utjevning. Sperregrensen gjelder fortsatt (eller 12 % i kretsen)."
      : "Partier under sperregrensen kan bare vinne mandater i en krets der de har minst 12 prosent.";
  const res = runSim(e);
  const total = d3.sum(Object.values(res));
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const moved = d3.sum(Object.keys({ ...res, ...a.seats }), (k) => Math.max(0, (res[k] || 0) - (a.seats[k] || 0)));
  sim.kpis.innerHTML = [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi("Mandater som bytter parti", moved, `av ${total} mot faktisk resultat`),
    kpi(`Største parti (${info(largest).short})`, `${res[largest]} mandater`, `${fmt.dec1((res[largest] / total) * 100)} % av Riksdagen`),
  ].join("");
  const keys = order(new Set([...Object.keys(a.seats), ...Object.keys(res), ...Object.keys(a.votes)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Endring</th><th>Rent prop.</th></tr></thead><tbody>
    ${keys.map((k) => { const d = (res[k] || 0) - (a.seats[k] || 0); return `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(((a.votes[k] || 0) / a.total) * 100)}</td><td>${a.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d === 0 ? "±0" : fmt.signed(d)}</td><td>${k === "ÖVRIGA" ? "–" : a.pure[k] || 0}</td></tr>`; }).join("")}
    </tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (d) => fmt.dec1(d), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((x) => ({ x: x.e.year, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: [...A.values()].map((x) => ({ x: x.e.year, y: gallagher(x.votes, simulate(x.e, simRules(x.e)).national) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "method", "system", "lev", "thr", "hint", "kpis", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.levOut = document.getElementById("sim-lev-out");
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  sim.year.value = "2026";
  setHistoric();
  for (const el of [sim.method, sim.system, sim.lev, sim.thr]) el.addEventListener("input", renderSim);
  sim.year.addEventListener("change", () => { setHistoric(); renderSim(); });
  document.getElementById("sim-reset").addEventListener("click", () => { setHistoric(); renderSim(); });
}

function renderValidation() {
  const rows = D.elections.map((e) => {
    const s = simulate(e, historicRules(e));
    const nat = d3.sum(Object.keys({ ...s.national, ...e.nationalResult }), (k) => Math.max(0, (e.nationalResult[k] || 0) - (s.national[k] || 0)));
    let dist = 0;
    for (const d of e.districts) for (const k of Object.keys({ ...e.result[d], ...s.byDistrict[d] })) dist += Math.max(0, (e.result[d][k] || 0) - (s.byDistrict[d][k] || 0));
    return `<tr><td>${e.year}</td><td>${nat}</td><td>${dist}</td></tr>`;
  }).join("");
  document.getElementById("validation-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Avvik nasjonalt (mandater)</th><th>Avvik i valgkretsene</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderStrength(); renderBonus(); renderSperre(); renderBlocs(); renderSim();
}
async function main() {
  D = await fetch("data/sverige.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  syncPickers();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("blocpreset", (v) => { applyPreset(v); renderBlocChips(); renderBlocs(); });
  applyPreset("klassisk");
  renderBonusChips();
  renderBlocChips();
  initSim();
  renderValidation();
  renderAll();
  initKommuner().catch((err) => { console.error(err); document.getElementById("kom-map").innerHTML = '<p class="muted" style="padding:16px">Kommunedataene kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (komMap) buildKomMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderBonusChips(); renderBlocChips(); renderKomChips(); renderAll(); komRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});

