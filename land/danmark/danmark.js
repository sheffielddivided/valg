// Danmark-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, historicRules, danishVotes } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const RED = ["OE", "VS", "DKP", "F", "AA", "Q", "G", "A", "B", "NA_SI", "NA_IA", "NA_JF", "NA_T"];
const BLUE = ["CD", "K", "E", "SP", "V", "C", "I", "LC", "DU", "Z", "O", "NB", "AE", "H", "P", "FK", "NA_AT", "NA_SBF", "NA_FF"];
const MAIN = ["OE", "F", "AA", "A", "B", "M", "V", "C", "I", "O", "AE", "Z", "CD", "K", "NB", "H"];
const DARK = { V: "#5a7fb0", C: "#2f9a6e", A: "#d8433b", DKP: "#b84a4a", NA_SBF: "#5c8ad1", NA_AT: "#6a9fd4" };

const state = { id: null, kom: { year: "2026", metric: "largest", party: "A", sel: "101" }, dispro: "gallagher", strength: "votes", na: true, bloc: {} };
let D; let K; let topo; const A = new Map(); let E = [];

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const ids = () => E.map((e) => e.id);
const label = (id) => A.get(id).e.label;

function analyze(e) {
  const votes = danishVotes(e);
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const forPure = { ...votes };
  delete forPure.andre;
  const pure = highestAverages(forPure, 175, { method: "sainte-lague", firstDivisor: 1 });
  let moved = 0;
  for (const k of new Set([...Object.keys(e.seats), ...Object.keys(pure)])) moved += Math.max(0, (e.seats[k] || 0) - (pure[k] || 0));
  const wasted = Object.entries(votes).filter(([k]) => !e.seats[k]).reduce((a, [, n]) => a + n, 0) / total * 100;
  return { e, votes, total, pure, moved, wasted, gallagher: gallagher(votes, e.seats), parties: Object.keys(e.seats).filter((k) => k !== "andre").length };
}

// ---------- årvelgere ----------
function buildPickers() {
  const main = document.querySelector('[data-picker="main"]');
  main.innerHTML = E.map((e) => `<button type="button" role="tab" data-id="${e.id}">${e.label}</button>`).join("");
  main.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) setElection(b.dataset.id); });
  const kom = document.querySelector('[data-picker="kom"]');
  kom.innerHTML = Object.keys(K?.valg ?? {}).map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
}
function sync() {
  document.querySelectorAll('[data-picker="main"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.id === state.id));
  document.querySelectorAll('[data-picker="kom"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.year === state.kom.year));
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = label(state.id); });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setElection(id) {
  state.id = id;
  const y = String(A.get(id).e.year);
  if (K?.valg[y]) state.kom.year = y;
  sync();
  renderYear();
  komRecolor();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const last = list.at(-1);
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks, snitt 1953–2026", fmt.dec1(d3.mean(list, (a) => a.gallagher)), "Sverige 1,9 · Norge 3,2 (2005–25) · Storbritannia 23,7 (2024)"),
    kpi(`Gallagher-indeks ${last.e.label}`, fmt.dec1(last.gallagher), `${last.moved} av 175 mandater omfordelt mot ren proporsjonalitet`),
    kpi("Partier i Folketinget 2026", last.parties, "i 1971 var det fem"),
    kpi("Flertall avgjort av Nordatlanten", "1998, 2011, 2022", "rød blokk nådde 90 mandater med færøyske og grønlandske mandater"),
  ].join("");
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.id);
  const e = a.e;
  document.getElementById("rules-note").textContent = `${e.label}: 175 mandater i Danmark fordelt med største brøks metode mellom partier over 2 %, pluss 4 nordatlantiske mandater.${e.exact ? "" : " Stemmeandeler fra ParlGov (én desimal)."}${e.naUnknown ? " Grønlands to mandater i 2026 er ikke publisert ennå." : ""}`;
  const largest = Object.keys(e.seats).sort((x, y) => e.seats[y] - e.seats[x])[0];
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 1 ? "nesten perfekt proporsjonalt" : a.gallagher < 2.5 ? "svært lav skjevhet" : "lav skjevhet"),
    kpi("Omfordelte mandater", a.moved, "av 175 sammenlignet med ren proporsjonalitet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1((a.votes[largest] / a.total) * 100)} → ${fmt.dec1((e.seats[largest] / 175) * 100)} %`, "stemmeandel → mandatandel"),
    kpi("Stemmer uten uttelling", `${fmt.dec1(a.wasted)} %`, e.turnout ? `valgdeltakelse ${fmt.pct(e.turnout)}` : ""),
  ].join("");
  const na = { ...(e.naSeats || {}) };
  if (e.naUnknown) na.NA_X = (na.NA_X || 0) + e.naUnknown;
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name + (k === "NA_X" && e.naUnknown ? " (Grønland 2026: ukjent)" : ""), tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: { ...e.seats, ...na }, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: { ...a.pure, ...na }, caption: "Rent proporsjonalt (175) + Nordatlanten" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)]));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("")
    + Object.entries(na).map(([k, n]) => `<span>${swatch(k)}${info(k).short} ${n}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';

  const rows = order(new Set([...Object.keys(a.votes), ...Object.keys(e.seats)])).filter((k) => (a.votes[k] || 0) / a.total >= 0.003 || e.seats[k])
    .map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 52, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(r.v / a.total, r.s / 175)) * 100;
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x((r.v / a.total) * 100) - x(0), 8)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 14, x((r.s / 175) * 100) - x(0), 8)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "andre" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer", e.exact ? `${fmt.int(r.v)} (${fmt.pct((r.v / a.total) * 100)})` : fmt.pct((r.v / a.total) * 100))}${ttRow("Mandater", `${r.s} (${fmt.pct((r.s / 175) * 100)})`)}${r.k === "andre" ? "" : ttRow("Rent proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th>${e.exact ? "<th>Stemmer</th>" : ""}<th>%</th><th>Mandater</th><th>Rent prop.</th></tr></thead><tbody>
    ${rows.sort((p, q) => q.s - p.s || q.v - p.v).map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td>${e.exact ? `<td>${fmt.int(r.v)}</td>` : ""}<td>${fmt.dec1((r.v / a.total) * 100)}</td><td>${r.s}</td><td>${r.k === "andre" ? "–" : r.p}</td></tr>`).join("")}
    ${Object.entries(na).map(([k, n]) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}${k === "NA_X" && e.naUnknown ? " – Grønland, ikke publisert" : ""}</td>${e.exact ? "<td>–</td>" : ""}<td>–</td><td>${n}</td><td>–</td></tr>`).join("")}
    </tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "0 betyr at mandatandelene speiler stemmeandelene perfekt. Beregnet for de 175 danske mandatene.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 5] },
  wasted: { t: "Stemmer uten uttelling", d: "Andelen av stemmene som gikk til partier og kandidater uten mandat.", get: (a) => a.wasted, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 8] },
  parties: { t: "Partier i Folketinget", d: "Antall partier med minst ett av de 175 danske mandatene.", get: (a) => a.parties, f: (v) => fmt.int(v), dom: [0, 14] },
  turnout: { t: "Valgdeltakelse", d: "Stemmeprosent ifølge Danmarks Statistik (fra 1971).", get: (a) => a.e.turnout ?? null, f: (v) => `${Math.round(v)} %`, dom: [75, 95] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), xLabel: label, axisLabel: (id) => id.slice(0, 4), tip, yFormat: c.f, yDomain: c.dom,
    annotations: [{ x: E.find((e) => e.year === 1973).id, text: "Jordskredsvalget" }, { x: E.find((e) => e.year === 2007).id, text: "Ny kretsinndeling" }],
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: c.get(a) })) }],
    onClick: (id) => { setElection(id); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = ["OE", "VS", "DKP", "F", "AA", "A", "B", "M", "CD", "K", "E", "V", "C", "I", "Z", "O", "NB", "AE", "H", "andre"];
  const rows = [...A.values()].map((a) => {
    const src = useSeats ? a.e.seats : a.votes;
    const tot = useSeats ? 175 : a.total;
    const o = { id: a.e.id };
    let rest = 100;
    for (const k of keys.slice(0, -1)) { o[k] = ((src[k] || 0) / tot) * 100; rest -= o[k]; }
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
  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", d3.area().x((d) => x(d.data.id)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 6 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)).tickFormat((id) => id.slice(0, 4)));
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
      tip.show(`<div class="tt-title">${label(r.id)} · ${useSeats ? "mandater" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- blokker ----------
function initBloc() {
  state.bloc = {};
  for (const k of RED) state.bloc[k] = "L";
  for (const k of BLUE) state.bloc[k] = "R";
}
function renderBlocChips() {
  const host = document.getElementById("bloc-chips");
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${!!state.bloc[k]}">${swatch(k)}${info(k).short} <span class="side">${state.bloc[k] === "L" ? "Rød" : state.bloc[k] === "R" ? "Blå" : "Utenfor"}</span></button>`).join("");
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
  const C = isDark() ? { L: "#f0504a", R: "#6aa9ef", M: "#9a9a9a" } : { L: "#c8302a", R: "#1f4f9a", M: "#9a9a9a" };
  const rows = [...A.values()].map((a) => {
    const e = a.e;
    const seats = { ...e.seats, ...(state.na ? e.naSeats : {}) };
    const sum = (src, side) => Object.entries(src).filter(([k]) => state.bloc[k] === side).reduce((s, [, n]) => s + n, 0);
    const L = sum(seats, "L");
    const R = sum(seats, "R");
    const total = state.na ? 179 : 175;
    const unknown = state.na ? (e.naUnknown || 0) : 0;
    return { id: e.id, L, R, other: total - L - R - unknown, unknown, total, vL: (sum(a.votes, "L") / a.total) * 100, vR: (sum(a.votes, "R") / a.total) * 100 };
  });
  const el = document.getElementById("bloc-chart");
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: 12, t: 26, b: 44 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ids()).range([m.l, w - m.r]).padding(0.18);
  const total = state.na ? 179 : 175;
  const y = d3.scaleLinear().domain([0, total]).range([h - m.b, m.t]);
  const need = Math.floor(total / 2) + 1;
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([0, 45, need, 135, total])).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => w > 700 || i % 3 === 0)).tickFormat((id) => id.slice(0, 4)));
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.id)},0)`);
  const seg = (y0, n, fill) => ({ y0, n, fill });
  g.each(function (r) {
    const parts = [seg(0, r.L, C.L), seg(r.L, r.other, C.M), seg(r.L + r.other, r.unknown, "transparent"), seg(r.L + r.other + r.unknown, r.R, C.R)];
    d3.select(this).selectAll("rect.s").data(parts).join("rect").attr("class", "s")
      .attr("x", 0).attr("width", x.bandwidth()).attr("y", (p) => y(p.y0 + p.n)).attr("height", (p) => Math.max(0, y(p.y0) - y(p.y0 + p.n) - (p.n ? 1 : 0)))
      .attr("fill", (p) => p.fill).attr("stroke", (p) => (p.fill === "transparent" && p.n ? cssVar("--text-3") : null)).attr("stroke-dasharray", "2 2").attr("opacity", (p) => (p.fill === C.M ? 0.5 : 1));
    const win = r.L >= need ? "L" : r.R >= need ? "R" : null;
    if (win) d3.select(this).append("circle").attr("cx", x.bandwidth() / 2).attr("cy", win === "L" ? y(r.L) + 6 : y(r.L + r.other + r.unknown) - 6).attr("r", 2.5).attr("fill", "#fff");
  });
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(need)).attr("y2", y(need)).attr("stroke", cssVar("--text")).attr("stroke-dasharray", "4 3");
  svg.append("text").attr("class", "annot").attr("x", m.l + 4).attr("y", m.t - 4).text(`Stiplet linje: flertall (${need})`);
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${label(r.id)}</div>
      ${ttRow(`${swatchHtml(C.L)}Rød blokk`, `${r.L} mandater · ${fmt.pct(r.vL)} av stemmene`)}${ttRow(`${swatchHtml(C.R)}Blå blokk`, `${r.R} mandater · ${fmt.pct(r.vR)}`)}
      ${r.other ? ttRow("Utenfor blokkene", r.other) : ""}${r.unknown ? ttRow("Ukjent (Grønland 2026)", r.unknown) : ""}${ttRow("Flertall", need)}`, ev))
    .on("pointerleave", () => tip.hide());
  // Valg der en blokk har flertall (90) med de nordatlantiske mandatene, men ikke uten dem.
  const dk = (e, side) => Object.entries(e.seats).filter(([k]) => state.bloc[k] === side).reduce((n, [, v]) => n + v, 0);
  const decided = state.na ? rows.filter((r) => {
    const e = A.get(r.id).e;
    return (r.L >= need && dk(e, "L") < need) || (r.R >= need && dk(e, "R") < need);
  }).map((r) => label(r.id)) : [];
  document.getElementById("bloc-summary").innerHTML = `<span class="legend-row" style="display:inline-flex;margin:0 0 6px"><span>${swatchHtml(C.L)}Rød blokk</span><span>${swatchHtml(C.R)}Blå blokk</span><span>${swatchHtml(C.M)}Utenfor blokkene</span><span>● = blokken har flertall</span></span><br>`
    + (state.na ? (decided.length ? `Med denne inndelingen fikk en blokk flertall bare takket være de nordatlantiske mandatene i <strong>${decided.join(", ")}</strong>.` : "Med denne inndelingen avgjorde de nordatlantiske mandatene aldri flertallet alene.") : "Uten de nordatlantiske mandatene trengs 88 av 175.");
}

// ---------- kommuner ----------
let komMap = null;
function krow(code, y) {
  const r = K.valg[y]?.[code];
  if (!r) return null;
  const fams = {};
  K.kolonner.slice(2).forEach((p, i) => { if (r[i + 2]) fams[p] = r[i + 2]; });
  return { electorate: r[0], valid: r[1], fams };
}
const kshare = (r, p) => (r ? ((r.fams[p] || 0) / r.valid) * 100 : null);
const klargest = (r) => Object.entries(r.fams).filter(([p]) => p !== "andre").sort((a, b) => b[1] - a[1])[0][0];
const kyears = () => Object.keys(K.valg);
const kprev = (y) => { const ys = kyears(); const i = ys.indexOf(y); return i > 0 ? ys[i - 1] : null; };
const kturn = (r) => Math.min(100, (r.valid / r.electorate) * 100);

function komFill(code) {
  const y = state.kom.year;
  const r = krow(code, y);
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (!r) return isDark() ? "#202124" : "#f7f6f3";
  if (state.kom.metric === "largest") return color(klargest(r));
  if (state.kom.metric === "share") return d3.interpolateRgb(neutral, color(state.kom.party))(Math.min(1, kshare(r, state.kom.party) / komMap.scaleMax));
  if (state.kom.metric === "change") {
    const p = kprev(y);
    const rp = p && krow(code, p);
    if (!rp) return isDark() ? "#202124" : "#f7f6f3";
    const t = Math.max(-1, Math.min(1, (kshare(r, state.kom.party) - kshare(rp, state.kom.party)) / komMap.changeMax));
    return t >= 0 ? d3.interpolateRgb(neutral, isDark() ? "#519ced" : "#1b64be")(t) : d3.interpolateRgb(neutral, isDark() ? "#e76624" : "#c4540f")(-t);
  }
  return (isDark() ? d3.interpolateRgb("#1d2a3a", "#84b9f3") : d3.interpolateRgb("#cce3fd", "#0f4a96"))(Math.max(0, Math.min(1, (kturn(r) - 75) / 17)));
}
function komScales() {
  const y = state.kom.year;
  const codes = Object.keys(K.kommuner);
  const vals = codes.map((c) => kshare(krow(c, y), state.kom.party)).filter((v) => v != null).sort(d3.ascending);
  komMap.scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
  const p = kprev(y);
  const ds = p ? codes.map((c) => { const a = krow(c, y); const b = krow(c, p); return a && b ? Math.abs(kshare(a, state.kom.party) - kshare(b, state.kom.party)) : null; }).filter((v) => v != null).sort(d3.ascending) : [];
  komMap.changeMax = Math.max(2, Math.ceil((d3.quantile(ds, 0.95) || 5) / 2) * 2);
}
function buildKomMap() {
  const host = document.getElementById("kom-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 560;
  const height = Math.round(rect.height) || 450;
  const features = topojson.feature(topo, topo.objects.kommuner).features;
  const main = features.filter((f) => !["400", "411"].includes(f.id)); // Bornholm vises uten å strekke kartet
  const projection = d3.geoTransverseMercator().rotate([-10, 0]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: main });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over danske kommuner");
  const g = svg.append("g");
  const paths = g.selectAll("path.kommune").data(features).join("path").attr("class", "kommune")
    .attr("d", path)
    .attr("transform", (f) => (["400", "411"].includes(f.id) ? bornholmShift(projection, f, width) : null))
    .on("pointerenter pointermove", (ev, f) => komTip(ev, f.id)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.kom.sel = f.id; komRecolor(); });
  const mesh = g.append("path").attr("class", "distrikt");
  const zoom = d3.zoom().scaleExtent([1, 25]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  komMap = { svg, g, paths, mesh, path, zoom, features, width, height, projection, scaleMax: 40, changeMax: 10 };
  komRecolor();
}
// Bornholm flyttes inn i kartrammen (som vanlig på danske kart), markert med en ramme.
function bornholmShift(projection, f, width) {
  const [cx, cy] = projection(d3.geoCentroid(f));
  const dx = width - 70 - cx;
  const dy = 70 - cy;
  return `translate(${dx},${dy})`;
}
function zoomTo(codes) {
  const fs = komMap.features.filter((f) => codes.includes(f.id) && !["400", "411"].includes(f.id));
  if (!fs.length) return;
  const [[x0, y0], [x1, y1]] = komMap.path.bounds({ type: "FeatureCollection", features: fs });
  const k = Math.min(25, 0.85 / Math.max((x1 - x0) / komMap.width, (y1 - y0) / komMap.height));
  komMap.svg.transition().duration(600).call(komMap.zoom.transform, d3.zoomIdentity.translate(komMap.width / 2, komMap.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
}
function komRecolor() {
  if (!komMap) return;
  sync();
  komScales();
  komMap.paths.attr("fill", (f) => komFill(f.id)).classed("selected", (f) => f.id === state.kom.sel);
  komMap.paths.filter((f) => f.id === state.kom.sel).raise();
  const sk = (id) => K.kommuner[id]?.storkreds;
  const mesh = topojson.mesh(topo, topo.objects.kommuner, (a, b) => a !== b && sk(a.id) && sk(b.id) && sk(a.id) !== sk(b.id) && !["400", "411"].includes(a.id) && !["400", "411"].includes(b.id));
  komMap.mesh.attr("d", komMap.path(mesh)).raise();
  komLegend();
  komDetail();
}
function komTip(ev, code) {
  const k = K.kommuner[code];
  const r = krow(code, state.kom.year);
  if (!k || !r) { tip.show(`<div class="tt-title">${escapeHtml(k?.navn ?? code)}</div><div class="muted">Ingen egne tall (Christiansø stemmer på Bornholm)</div>`, ev); return; }
  const top = Object.entries(r.fams).filter(([p]) => p !== "andre").sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p, n]) => ttRow(`${swatch(p)}${info(p).short}`, fmt.pct((n / r.valid) * 100))).join("");
  tip.show(`<div class="tt-title">${escapeHtml(k.navn)} ${state.kom.year}</div>${top}${ttRow("Valgdeltakelse", fmt.pct(kturn(r)))}<div class="small muted">${escapeHtml(D.areas[k.storkreds] ?? "")}</div>`, ev);
}
function komLegend() {
  const lg = document.getElementById("kom-legend");
  const y = state.kom.year;
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (state.kom.metric === "largest") {
    const counts = {};
    for (const c of Object.keys(K.kommuner)) { const r = krow(c, y); if (r) { const l = klargest(r); counts[l] = (counts[l] || 0) + 1; } }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((p) => `<span>${swatch(p)}${info(p).short} (${counts[p]})</span>`).join("")}</div><p class="small muted" style="margin:4px 0 0">Antall kommuner der partiet er størst. Bornholm er flyttet inn øverst til høyre.</p>`;
  } else if (state.kom.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral},${color(state.kom.party)})"></div><div class="grad-labels"><span>0 %</span><span>${komMap.scaleMax} % eller mer</span></div>`;
  } else if (state.kom.metric === "change") {
    const p = kprev(y);
    lg.innerHTML = p ? `<div class="grad" style="background:linear-gradient(90deg,${isDark() ? "#e76624" : "#c4540f"},${neutral},${isDark() ? "#519ced" : "#1b64be"})"></div><div class="grad-labels"><span>−${komMap.changeMax} pp</span><span>uendret</span><span>+${komMap.changeMax} pp</span></div><p class="small muted" style="margin:4px 0 0">Endring for ${escapeHtml(info(state.kom.party).short)} fra ${p} til ${y}.</p>` : '<p class="small muted">2007 er første valg med dagens kommuner.</p>';
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${isDark() ? "#1d2a3a" : "#cce3fd"},${isDark() ? "#84b9f3" : "#0f4a96"})"></div><div class="grad-labels"><span>75 % eller lavere</span><span>92 % eller høyere</span></div><p class="small muted" style="margin:4px 0 0">Gyldige stemmer i prosent av vælgere.</p>`;
  }
}
function komDetail() {
  const code = state.kom.sel;
  const k = K.kommuner[code];
  const y = state.kom.year;
  const r = krow(code, y);
  document.getElementById("kom-name").textContent = `${k?.navn ?? code} ${y}`;
  const bars = document.getElementById("kom-bars");
  if (!r) { document.getElementById("kom-sub").textContent = "Ingen egne tall."; bars.innerHTML = ""; return; }
  document.getElementById("kom-sub").textContent = `${D.areas[k.storkreds]} · ${fmt.int(r.valid)} gyldige stemmer · valgdeltakelse ${fmt.pct(kturn(r))}`;
  const rows = Object.entries(r.fams).map(([p, n]) => ({ p, s: (n / r.valid) * 100 })).filter((d) => d.s >= 0.5).sort((a, b) => (a.p === "andre") - (b.p === "andre") || b.s - a.s);
  const w = widthOf(bars);
  const rowH = 22;
  const m = { l: 52, r: 64 };
  const svg = svgIn(bars, w, rows.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.s)]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 15).attr("text-anchor", "end").text((d) => info(d.p).short);
  g.append("path").attr("d", (d) => roundedBar(x(0), 4, x(d.s) - x(0), 13)).attr("fill", (d) => color(d.p));
  g.append("text").attr("class", "label tabular").attr("x", (d) => x(d.s) + 6).attr("y", 15).text((d) => fmt.pct(d.s));
  const parts = MAIN.filter((p) => kyears().some((yy) => (kshare(krow(code, yy), p) || 0) >= 4));
  lineChart(document.getElementById("kom-chart"), {
    xs: kyears(), tip, height: 220, yDomain: [0, null], yFormat: (v, t) => (t ? fmt.pct(v) : `${Math.round(v)} %`),
    series: parts.map((p) => ({ name: info(p).short, color: color(p), values: kyears().map((yy) => { const rr = krow(code, yy); return { x: yy, y: rr && rr.fams[p] ? kshare(rr, p) : null }; }) })),
  });
}
function renderKomChips() {
  const host = document.getElementById("kom-party-chips");
  host.hidden = !["share", "change"].includes(state.kom.metric);
  host.innerHTML = MAIN.filter((p) => !["CD", "K", "Z"].includes(p)).map((p) => `<button type="button" class="chip" data-k="${p}" aria-pressed="${p === state.kom.party}">${swatch(p)}${info(p).short}</button>`).join("");
}
async function initKommuner() {
  [K, topo] = await Promise.all([fetch("data/kommuner.json").then((r) => r.json()), fetch("data/kommunekart.json").then((r) => r.json())]);
  buildPickers();
  sync();
  document.querySelector('[data-picker="kom"]').addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    state.kom.year = b.dataset.year;
    komRecolor();
  });
  document.getElementById("kom-list").innerHTML = Object.values(K.kommuner).map((k) => `<option value="${escapeHtml(k.navn)}"></option>`).join("");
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
    const hit = Object.entries(K.kommuner).find(([, k]) => k.navn.toLowerCase() === q) || Object.entries(K.kommuner).find(([, k]) => k.navn.toLowerCase().startsWith(q));
    if (hit) { state.kom.sel = hit[0]; ev.target.value = ""; komRecolor(); zoomTo([hit[0]]); }
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !komMap) return;
    const z = b.dataset.zoom;
    if (z === "in") komMap.svg.transition().duration(300).call(komMap.zoom.scaleBy, 2);
    if (z === "out") komMap.svg.transition().duration(300).call(komMap.zoom.scaleBy, 0.5);
    if (z === "reset") komMap.svg.transition().duration(500).call(komMap.zoom.transform, d3.zoomIdentity);
    if (z === "kbh") zoomTo(Object.keys(K.kommuner).filter((c) => ["10", "11", "12"].includes(K.kommuner[c].storkreds)));
  });
  buildKomMap();
}

// ---------- simulator ----------
const sim = {};
function renderSim() {
  const a = A.get(sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  const rules = { ...historicRules(e), method: sim.method.value, threshold: +sim.thr.value / 100 };
  const res = simulate(e, rules);
  const moved = d3.sum(Object.keys({ ...res, ...e.seats }), (k) => Math.max(0, (res[k] || 0) - (e.seats[k] || 0)));
  const parties = Object.keys(res).filter((k) => k !== "andre").length;
  sim.kpis.innerHTML = [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.votes, res)), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi("Mandater som bytter parti", moved, "av 175 mot faktisk resultat"),
    kpi("Partier i Folketinget", parties, `faktisk: ${a.parties}`),
  ].join("");
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(res), ...Object.keys(a.votes).filter((k) => a.votes[k] / a.total >= 0.003)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Endring</th></tr></thead><tbody>
    ${keys.map((k) => { const d = (res[k] || 0) - (e.seats[k] || 0); return `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(((a.votes[k] || 0) / a.total) * 100)}</td><td>${e.seats[k] || 0}</td><td><strong>${res[k] || 0}</strong></td><td class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d === 0 ? "±0" : fmt.signed(d)}</td></tr>`; }).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), xLabel: label, axisLabel: (id) => id.slice(0, 4), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((x) => ({ x: x.e.id, y: x.gallagher })) },
      { name: "Simulert", color: cssVar("--accent"), values: [...A.values()].map((x) => ({ x: x.e.id, y: gallagher(x.votes, simulate(x.e, { ...historicRules(x.e), method: rules.method, threshold: rules.threshold })) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "method", "thr", "kpis", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...E].reverse().map((e) => `<option value="${e.id}">${e.label}</option>`).join("");
  for (const el of [sim.year, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.method.value = "hare"; sim.thr.value = 2; renderSim(); });
}
function renderValidation() {
  document.getElementById("validation-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Kilde</th><th>Avvik (mandater)</th></tr></thead><tbody>${E.map((e) => {
    const s = simulate(e, historicRules(e));
    const miss = d3.sum(Object.keys({ ...s, ...e.seats }), (k) => Math.max(0, (e.seats[k] || 0) - (s[k] || 0)));
    return `<tr><td>${e.label}</td><td>${e.exact ? "Danmarks Statistik" : "ParlGov"}</td><td>${miss}</td></tr>`;
  }).join("")}</tbody></table>`;
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderStrength(); renderBlocs(); renderSim();
}
async function main() {
  D = await fetch("data/danmark.json").then((r) => r.json());
  E = D.elections;
  for (const e of E) A.set(e.id, analyze(e));
  state.id = E.at(-1).id;
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("na", (v) => { state.na = v === "med"; renderBlocs(); });
  initBloc();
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
  document.addEventListener("themechange", () => { renderBlocChips(); renderKomChips(); renderAll(); komRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
