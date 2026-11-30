// Frankrike-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, RULES_1986 } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { FN: "#7d7fd6", DRO: "#3a8fe0", UXD: "#b09ad6", EXG: "#d23a48" };
const MAIN = ["FI", "UNION", "SOC", "ECO", "CEN", "DRO", "DVD", "FN"];
const HOW = { 1: { name: "Avgjort i 1. omgang", color: "#4f8a5b" }, 2: { name: "Duell", color: "#c9c2b2" }, 3: { name: "Tre kandidater", color: "#e08a3c" }, 4: { name: "Fire", color: "#b5302a" } };
const MAP_YEARS = ["2012", "2017", "2022", "2024"];
const state = { year: 2024, r2Year: 2024, dispro: "gallagher", bloc: "V", strength: "votes", wk: { year: "2024", metric: "winner", party: "FN", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const blocOf = (d) => { const o = {}; for (const [k, n] of Object.entries(d)) { const b = info(k).bloc; o[b] = (o[b] || 0) + n; } return o; };

function analyze(e) {
  const votes = e.votes;
  const total = e.valid;
  const forPure = { ...votes };
  delete forPure.DIV;
  const pure = highestAverages(forPure, e.seatsTotal, { method: "sainte-lague", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  return {
    e, votes, total, pure, top,
    gallagher: gallagher(votes, e.seats),
    bonus: (e.seats[top] / e.seatsTotal) * 100 - ((votes[top] || 0) / total) * 100,
    turnout: (e.voters / e.eligible) * 100,
    bv: blocOf(votes), bs: blocOf(e.seats),
  };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, ys, onPick) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = ys.map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) onPick(+b.dataset.year); });
  };
  mk("main", years(), setYear);
  mk("r2", years().filter((y) => y !== 1986), (y) => { state.r2Year = y; sync(); renderLead(); });
  document.querySelector('[data-picker="wk"]').addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    state.wk.year = b.dataset.y;
    wkRecolor();
  });
}
function sync() {
  document.querySelectorAll('[data-picker="main"] button').forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === state.year));
  document.querySelectorAll('[data-picker="r2"] button').forEach((b) => b.setAttribute("aria-selected", +b.dataset.year === state.r2Year));
  document.querySelectorAll('[data-picker="wk"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.y === state.wk.year));
  document.querySelectorAll("#valget .year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll("#andre-runde .year-out").forEach((el) => { el.textContent = state.r2Year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (y !== 1986) state.r2Year = y;
  if (MAP_YEARS.includes(String(y))) state.wk.year = String(y);
  sync();
  renderYear();
  renderLead();
  wkRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const worst = d3.greatest(list, (a) => a.gallagher);
  const a93 = A.get(1993);
  const a17 = A.get(2017);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1958–2024", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Tyskland 3,5 · Spania 6,5 · Danmark 1,5"),
    kpi("Største utslag", fmt.dec1(worst.gallagher), `i ${worst.e.year}: ${info(worst.top).short} ${fmt.dec1(pct(worst, worst.top))} % → ${fmt.dec1((worst.e.seats[worst.top] / worst.e.seatsTotal) * 100)} % av setene`),
    kpi("FN i 1993", `${fmt.dec1(pct(a93, "FN"))} % → 0`, "stemmer i 1. omgang, men ingen seter"),
    kpi("Macron-leiren 2017", `${Math.round(pct(a17, "CEN"))} → ${Math.round((a17.e.seats.CEN / a17.e.seatsTotal) * 100)} %`, `${a17.e.seats.CEN} av 577 seter`),
  ]);
}
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const cover = e.year <= 1986 ? "Frankrike metropolitaine" : "hele landet";
  document.getElementById("rules-note").textContent = e.system === "pr"
    ? `${e.year}: ${e.seatsTotal} seter (${cover}) · forholdstall i hvert departement, d'Hondt, 5 % sperregrense · setene er beregnet med disse reglene.`
    : `${e.year}: ${e.seatsTotal} kretser (${cover}) · flertallsvalg i to omganger · ${sum(e.seatsR1)} avgjort i første omgang${e.missing.length ? ` · ${e.missing.length} kretser mangler i datasettet` : ""}.`;
  const largest = a.top;
  const bigBloc = Object.keys(a.bs).sort((x, y) => a.bs[y] - a.bs[x])[0];
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "lav skjevhet" : a.gallagher < 12 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / e.seatsTotal) * 100)} %`, `${e.seats[largest]} seter`),
    kpi(`Største blokk (${D.blocs[bigBloc].name.toLowerCase()})`, `${fmt.dec1((a.bv[bigBloc] / a.total) * 100)} → ${fmt.dec1((a.bs[bigBloc] / e.seatsTotal) * 100)} %`, `${a.bs[bigBloc]} seter, flertall er ${Math.floor(e.seatsTotal / 2) + 1}`),
    kpi("Valgdeltakelse", `${fmt.dec1(a.turnout)} %`, "første omgang"),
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
  const m = { l: 74, r: 52, t: 6, b: 22 };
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
    .text((r) => (r.k === "DIV" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer, 1. omgang", `${fmt.int(r.v)} (${fmt.pct(pct(a, r.k))})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / e.seatsTotal) * 100)})`)}
      ${e.system === "pr" ? "" : ttRow("Valgt i 1. omgang", e.seatsR1[r.k] || 0)}${r.k === "DIV" ? "" : ttRow("Proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Partifamilie</th><th>Stemmer, 1. omgang</th><th>%</th><th>Valgt i 1. omgang</th><th>Seter</th><th>Seter %</th><th>Proporsjonalt</th></tr></thead><tbody>
    ${[...rows].sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1(pct(a, r.k))}</td><td>${e.seatsR1[r.k] || 0}</td><td><strong>${r.s}</strong></td><td>${fmt.dec1((r.s / e.seatsTotal) * 100)}</td><td>${r.k === "DIV" ? "" : r.p}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td>${fmt.int(a.total)}</td><td>100</td><td>${sum(e.seatsR1)}</td><td>${e.seatsTotal}</td><td>100</td><td></td></tr></tbody></table>`;
}

// ---------- over tid ----------
const ANN = [{ x: 1986, text: "Forholdstall" }, { x: 2017, text: "Macron" }];
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmene i første omgang og setene. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 30] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn stemmer for partifamilien som fikk flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v))} pp`, dom: [-10, 35], zero: true },
  turnout: { t: "Valgdeltakelse", d: "Andelen av de registrerte velgerne som stemte i første omgang.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [40, 90] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom, zero: c.zero, annotations: ANN,
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderBloc() {
  const b = state.bloc;
  const col = isDark() && b === "Y" ? "#7d93d6" : D.blocs[b].color;
  lineChart(document.getElementById("bloc-chart"), {
    xs: years(), tip, yFormat: (v) => `${Math.round(v)} %`, yDomain: [0, 80], annotations: ANN,
    series: [
      { name: "Stemmer, 1. omgang", color: col, dashed: true, opacity: 0.7, values: [...A.values()].map((a) => ({ x: a.e.year, y: ((a.bv[b] || 0) / a.total) * 100 })) },
      { name: "Seter", color: col, width: 3, values: [...A.values()].map((a) => ({ x: a.e.year, y: ((a.bs[b] || 0) / a.e.seatsTotal) * 100 })) },
    ],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
  const fams = D.order.filter((k) => info(k).bloc === b).map((k) => info(k).short).join(", ");
  document.getElementById("bloc-legend").innerHTML = `<span><i class="key" style="border-top:2px dashed ${col};width:18px;display:inline-block;margin-right:6px"></i>Stemmer, 1. omgang</span><span><i class="key" style="border-top:3px solid ${col};width:18px;display:inline-block;margin-right:6px"></i>Seter</span><span class="muted">${escapeHtml(D.blocs[b].name)}: ${escapeHtml(fams)}</span>`;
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
  const m = { l: 40, r: w > 560 ? 62 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1);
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
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "stemmer, 1. omgang"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- andre runde ----------
function renderContests() {
  const el = document.getElementById("contest-chart");
  const c = (a, k) => a.e.contests[k] || 0;
  const rows = [...A.values()].map((a) => ({ y: a.e.year, pr: a.e.system === "pr", total: a.e.seatsTotal, 1: sum(a.e.seatsR1), 2: c(a, "1") + c(a, "2"), 3: c(a, "3"), 4: c(a, "4") }));
  const w = widthOf(el);
  const h = 300;
  const m = { l: 44, r: 12, t: 12, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(years()).range([m.l, w - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => w > 640 || i % 3 === 0)));
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.y)},0)`);
  g.each(function (r) {
    const sel = d3.select(this);
    if (r.pr) {
      sel.append("text").attr("class", "label").style("font-size", "10px").attr("text-anchor", "middle").attr("transform", `translate(${x.bandwidth() / 2},${h - m.b - 8}) rotate(-90)`).attr("text-anchor", "start").text("forholdstall");
      return;
    }
    let acc = 0;
    for (const k of [1, 2, 3, 4]) {
      const v = (r[k] / r.total) * 100;
      sel.append("rect").attr("width", x.bandwidth()).attr("y", y(acc + v)).attr("height", Math.max(0, y(acc) - y(acc + v) - (v > 0 ? 1 : 0))).attr("fill", HOW[k].color);
      acc += v;
    }
  });
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(r.pr ? `<div class="tt-title">${r.y}</div>Forholdstall, ingen andre omgang` : `<div class="tt-title">${r.y} · ${r.total} kretser</div>${[1, 2, 3, 4].map((k) => ttRow(`${swatchHtml(HOW[k].color)}${HOW[k].name}`, r[k])).join("")}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("contest-legend").innerHTML = [1, 2, 3, 4].map((k) => `<span>${swatchHtml(HOW[k].color)}${k === 4 ? "Fire eller flere" : HOW[k].name}</span>`).join("");
}
function renderLead() {
  const e = A.get(state.r2Year).e;
  const keys = order(Object.keys(e.led)).filter((k) => e.led[k] >= 1);
  const el = document.getElementById("lead-chart");
  const w = widthOf(el);
  const rowH = 30;
  const narrow = w < 520;
  const m = { l: 86, r: narrow ? 64 : 130, t: 4, b: 22 };
  const h = m.t + m.b + keys.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => e.led[k])]).nice().range([m.l, w - m.r]);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(narrow ? 3 : 5)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 5, x(e.led[k]) - x(0), 18)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("path").attr("d", (k) => roundedBar(x(0), 5, x(e.ledWon[k] || 0) - x(0), 18)).attr("fill", (k) => color(k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular").text((k) => (narrow ? `${e.ledWon[k] || 0}/${e.led[k]}` : `${e.ledWon[k] || 0} av ${e.led[k]} (${Math.round(((e.ledWon[k] || 0) / e.led[k]) * 100)} %)`));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${e.year}</div>${ttRow("Ledet etter 1. omgang", e.led[k])}${ttRow("Vant av disse", e.ledWon[k] || 0)}${ttRow("Valgt i 1. omgang", e.seatsR1[k] || 0)}${ttRow("Seter totalt", e.seats[k] || 0)}`, ev))
    .on("pointerleave", () => tip.hide());
}

// ---------- valgkretskart ----------
let wm = null;
const wd = (code) => K[state.wk.year][code];
const circName = (code) => {
  const n = K.names[code];
  const no = +code.slice(-2);
  if (n?.dep === "ZZ") return `Franskmenn i utlandet, ${no}. krets`;
  return `${n?.depName ?? code} ${no}. krets`;
};
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
function wkFill(code) {
  const d = wd(code);
  if (!d) return neutral();
  const mt = state.wk.metric;
  if (mt === "winner") return color(d.w);
  if (mt === "lead") return color(d.lead);
  if (mt === "share") return d3.interpolateRgb(neutral(), color(state.wk.party))(Math.min(1, (((d.t1[state.wk.party] || 0) / d.exp) * 100) / wm.scaleMax));
  if (mt === "how") return HOW[d.how === 1 ? 1 : Math.min(4, d.t2.length)].color;
  return d.how === 2 && d.lead !== d.w ? color(d.w) : neutral();
}
function buildWkMap() {
  const host = document.getElementById("wk-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 500;
  const all = topojson.feature(topo, topo.objects.kretser).features;
  const features = all.filter((f) => !f.properties.dep.startsWith("Z"));
  const projection = d3.geoConicConformal().rotate([-2.5, 0]).parallels([44, 49]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over valgkretser");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => wkTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => select(f.id));
  const mesh = g.append("path").attr("class", "distrikt")
    .attr("d", path(topojson.mesh(topo, topo.objects.kretser, (a, b) => a !== b && a.properties.dep !== b.properties.dep && !a.properties.dep.startsWith("Z"))));
  const zoom = d3.zoom().scaleExtent([1, 40]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  // Oversjøiske departementer som små kart
  const outre = document.getElementById("wk-outre");
  outre.innerHTML = "";
  const OUT = [["ZA", "Guadeloupe"], ["ZB", "Martinique"], ["ZC", "Guyane"], ["ZD", "Réunion"], ["ZM", "Mayotte"], ["ZS", "St-Pierre-et-M."]];
  const small = [];
  for (const [dep, label] of OUT) {
    const fs = all.filter((f) => f.properties.dep === dep);
    if (!fs.length) continue;
    const fig = d3.select(outre).append("figure");
    const s = fig.append("svg").attr("viewBox", "0 0 92 72");
    const p = d3.geoPath(d3.geoMercator().fitExtent([[4, 4], [88, 68]], { type: "FeatureCollection", features: fs }));
    small.push(s.selectAll("path").data(fs).join("path").attr("class", "kommune").attr("d", p).style("stroke", cssVar("--surface")).style("stroke-width", 0.6)
      .on("pointerenter pointermove", (ev, f) => wkTip(ev, f.id)).on("pointerleave", () => tip.hide()).on("click", (_, f) => select(f.id)));
    fig.append("figcaption").text(label);
  }
  wm = { svg, g, paths, small, mesh, path, zoom, features, width, height, scaleMax: 30 };
  wkRecolor();
}
function select(code) {
  state.wk.sel = code;
  wkRecolor();
}
function zoomTo(ids) {
  const fs = wm.features.filter((f) => ids.includes(f.id));
  if (!fs.length) return;
  const [[x0, y0], [x1, y1]] = wm.path.bounds({ type: "FeatureCollection", features: fs });
  const k = Math.min(40, 0.85 / Math.max((x1 - x0) / wm.width, (y1 - y0) / wm.height));
  wm.svg.transition().duration(600).call(wm.zoom.transform, d3.zoomIdentity.translate(wm.width / 2, wm.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}
function wkRecolor() {
  if (!wm) return;
  sync();
  const vals = Object.values(K[state.wk.year]).map((d) => ((d.t1[state.wk.party] || 0) / d.exp) * 100).sort(d3.ascending);
  wm.scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
  for (const p of [wm.paths, ...wm.small]) {
    p.attr("fill", (f) => wkFill(f.id)).classed("selected", (f) => f.id === state.wk.sel);
    p.filter((f) => f.id === state.wk.sel).raise();
  }
  wm.mesh.raise();
  // kretser uten kart
  const mapped = new Set(topojson.feature(topo, topo.objects.kretser).features.map((f) => f.id));
  const rest = Object.keys(K[state.wk.year]).filter((c) => !mapped.has(c)).sort();
  document.getElementById("wk-outre-chips").innerHTML = `<span class="small muted" style="width:100%">Utenfor kartet:</span>` + rest.map((c) => {
    const n = K.names[c];
    const lab = n.dep === "ZZ" ? `Utlandet ${+c.slice(-2)}` : `${n.depName} ${+c.slice(-2)}`;
    return `<button type="button" data-c="${c}" aria-pressed="${c === state.wk.sel}">${swatchHtml(wkFill(c))}${escapeHtml(lab)}</button>`;
  }).join("");
  wkLegend();
  wkDetail();
}
function wkTip(ev, code) {
  const d = wd(code);
  if (!d) return;
  tip.show(`<div class="tt-title">${escapeHtml(circName(code))}</div>
    ${ttRow(`Vinner ${swatch(d.w)}${info(d.w).short}`, escapeHtml(d.wn || ""))}
    ${ttRow(`Ledet 1. omgang ${swatch(d.lead)}${info(d.lead).short}`, fmt.pct(((d.t1[d.lead] || 0) / d.exp) * 100))}
    ${ttRow("Avgjort", d.how === 1 ? "i 1. omgang" : `2. omgang, ${d.t2.length} kandidater`)}`, ev);
}
function wkLegend() {
  const lg = document.getElementById("wk-legend");
  const data = Object.values(K[state.wk.year]);
  const mt = state.wk.metric;
  if (mt === "winner" || mt === "lead") {
    const counts = {};
    for (const d of data) { const k = mt === "winner" ? d.w : d.lead; counts[k] = (counts[k] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else if (mt === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.wk.party)})"></div><div class="grad-labels"><span>0 %</span><span>${wm.scaleMax} % eller mer</span></div><p class="small muted" style="margin:4px 0 0">Andel av stemmene i første omgang.</p>`;
  } else if (mt === "how") {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const d of data) counts[d.how === 1 ? 1 : Math.min(4, d.t2.length)]++;
    lg.innerHTML = `<div class="legend-row">${[1, 2, 3, 4].filter((k) => counts[k]).map((k) => `<span>${swatchHtml(HOW[k].color)}${HOW[k].name} (${counts[k]})</span>`).join("")}</div>`;
  } else {
    const counts = {};
    let n = 0;
    for (const d of data) if (d.how === 2 && d.lead !== d.w) { counts[d.w] = (counts[d.w] || 0) + 1; n++; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div><p class="small muted" style="margin:4px 0 0">${n} kretser der den som ledet etter første omgang, tapte i andre. Fargen viser vinneren.</p>`;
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
  if (!d) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk etter et departement."; el.innerHTML = ""; cands.innerHTML = ""; note.textContent = ""; return; }
  name.textContent = `${circName(code)} · ${state.wk.year}`;
  sub.textContent = `${fmt.int(d.ins)} registrerte velgere · deltakelse ${fmt.dec1((d.vot / d.ins) * 100)} %`;
  const keys = order(Object.keys(d.t1)).filter((k) => d.t1[k] / d.exp >= 0.02);
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: 86, r: 54 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => d.t1[k] / d.exp) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", (k) => (k === d.w ? "label-strong" : "label")).attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 5, x((d.t1[k] / d.exp) * 100) - x(0), 13)).attr("fill", (k) => color(k));
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((d.t1[k] / d.exp) * 100)} %`);
  const li = (list, total) => `<ul class="cand-list">${list.map(([k, v, n]) => `<li><span>${swatch(k)}${escapeHtml(n || info(k).short)} <span class="muted">${info(k).short}</span></span><span>${fmt.dec1((v / total) * 100)} %</span></li>`).join("")}</ul>`;
  cands.innerHTML = `<div class="r2-cands"><strong class="small">Første omgang</strong> <span class="small muted">(kandidater over 5 %)</span>${li(d.c1, d.exp)}</div>`
    + (d.t2 ? `<div class="r2-cands"><strong class="small">Andre omgang</strong>${li(d.t2, d.exp2)}</div>` : "");
  note.innerHTML = d.how === 1 ? `Avgjort i første omgang: ${escapeHtml(d.wn)} fikk over halvparten av stemmene.`
    : d.lead !== d.w ? `<strong>${escapeHtml(info(d.lead).short)} ledet etter første omgang, men ${escapeHtml(info(d.w).short)} vant i andre.</strong>`
      : `${escapeHtml(info(d.w).short)} ledet etter første omgang og vant i andre.`;
}
function renderWkChips() {
  const host = document.getElementById("wk-chips");
  host.hidden = state.wk.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.wk.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initWk() {
  topo = await fetch("data/kretskart.json").then((r) => r.json());
  const deps = [...new Set(Object.values(K.names).map((n) => n.depName))].sort((a, b) => a.localeCompare(b, "fr"));
  document.getElementById("wk-list").innerHTML = deps.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  renderWkChips();
  bindSeg("wkmetric", (v) => { state.wk.metric = v; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.wk.party = b.dataset.k; renderWkChips(); wkRecolor(); });
  document.getElementById("wk-outre-chips").addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) select(b.dataset.c); });
  document.getElementById("wk-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q) return;
    const m = q.match(/^(.*?)\s*(\d{1,2})?$/);
    const hits = Object.entries(K.names).filter(([, n]) => n.depName.toLowerCase() === m[1]) .concat(Object.entries(K.names).filter(([, n]) => n.depName.toLowerCase().includes(m[1])));
    if (!hits.length) return;
    const dep = hits[0][1].dep;
    const ids = Object.keys(K.names).filter((c) => K.names[c].dep === dep).sort();
    const id = m[2] ? ids.find((c) => +c.slice(-2) === +m[2]) || ids[0] : ids[0];
    ev.target.value = "";
    select(id);
    zoomTo(ids);
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !wm) return;
    const z = b.dataset.zoom;
    const depIds = (deps) => wm.features.filter((f) => deps.includes(f.properties.dep)).map((f) => f.id);
    if (z === "in") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 2);
    if (z === "out") wm.svg.transition().duration(300).call(wm.zoom.scaleBy, 0.5);
    if (z === "reset") wm.svg.transition().duration(500).call(wm.zoom.transform, d3.zoomIdentity);
    if (z === "paris") zoomTo(depIds(["75", "92", "93", "94"]));
    if (z === "lyon") zoomTo(depIds(["69"]));
    if (z === "marseille") zoomTo(depIds(["13"]));
  });
  buildWkMap();
}

// ---------- simulator ----------
const sim = {};
function simRules() {
  return { system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, extra: +sim.extra.value };
}
function renderSim() {
  const a = A.get(+sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  sim.extraOut.textContent = sim.extra.value;
  sim.extraWrap.hidden = sim.system.value !== "parallel";
  const res = simulate(e, simRules());
  const total = sum(res);
  const largest = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  const bs = blocOf(res);
  const big = Object.keys(bs).sort((p, q) => bs[q] - bs[p])[0];
  const maj = Math.floor(total / 2) + 1;
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(largest).short})`, `${res[largest]} seter`, `${fmt.dec1((res[largest] / total) * 100)} % av ${total} · faktisk ${e.seats[largest] || 0}`),
    kpi(`Største blokk (${D.blocs[big].name.toLowerCase()})`, `${bs[big]} seter`, bs[big] >= maj ? `flertall (${maj} trengs)` : `${maj - bs[big]} seter fra flertall`),
  ]);
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Partifamilie</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Faktisk %</th><th>Simulert %</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td>${fmt.dec1(((e.seats[k] || 0) / e.seatsTotal) * 100)}</td><td>${fmt.dec1(((res[k] || 0) / total) * 100)}</td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: years(), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((x) => ({ x: x.e.year, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: [...A.values()].map((x) => ({ x: x.e.year, y: gallagher(x.votes, simulate(x.e, simRules())) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "extra", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.extraOut = document.getElementById("sim-extra-out");
  sim.extraWrap = document.getElementById("sim-extra-wrap");
  sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr, sim.extra]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = RULES_1986.system; sim.method.value = RULES_1986.method; sim.thr.value = RULES_1986.threshold * 100; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderBloc(); renderStrength(); renderContests(); renderLead(); renderSim();
}
async function main() {
  [D, K] = await Promise.all([fetch("data/frankrike.json").then((r) => r.json()), fetch("data/kretser.json").then((r) => r.json())]);
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("bloc", (v) => { state.bloc = v; renderBloc(); });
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
  document.addEventListener("themechange", () => { renderWkChips(); renderAll(); if (wm) buildWkMap(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
