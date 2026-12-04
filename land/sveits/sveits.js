// Sveits-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, nationalVotes, allianceEffect } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { FDP: "#3d7fd0", LEGA: "#8a78c0", NR: "#b05050", EDU: "#a5824a", ALT: "#d0404a" };
const MAIN = ["SVP", "SP", "FDP", "MITTE", "GRUNE", "GLP", "EVP", "BDP", "LEGA", "LPS", "LDU", "ALT", "NR", "EDU"];
const LANGS = { D: "Tyskspråklige kantoner", F: "Fransktalende kantoner", I: "Ticino (italiensk)" };
const state = { year: 2023, kt: "2023", lf: "2023", mapYear: "2023", dispro: "gallagher", strength: "votes", lang: "D", map: { metric: "winner", party: "SVP", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const ktYears = () => Object.keys(D.byCanton);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const kname = (c) => D.cantons[c];
const LANGCOL = () => ({ D: cssVar("--accent"), F: isDark() ? "#e0a050" : "#b8620a", I: isDark() ? "#5fc0a0" : "#1d8a6a" });
const CURRENT = { system: "cantons", method: "dhondt", threshold: 0 };

// ---------- analyse ----------
function ktLost(d) {
  if (d.tacit) return null;
  const V = sum(d.votes);
  return (d3.sum(Object.entries(d.votes).filter(([k]) => !d.seats[k]), ([, v]) => v) / V) * 100;
}
function natLost(y) {
  const bc = D.byCanton[y];
  if (!bc) return null;
  let lost = 0; let tot = 0;
  for (const d of Object.values(bc)) {
    if (d.tacit) continue;
    for (const [k, v] of Object.entries(d.fict)) { tot += v; if (!d.seats[k]) lost += v; }
  }
  return (lost / tot) * 100;
}
function analyze(e) {
  const votes = e.votes;
  const forPure = { ...votes };
  delete forPure.OTH;
  const S = e.seatsTotal;
  const pure = highestAverages(forPure, S, { method: "dhondt", firstDivisor: 1 });
  const top = Object.keys(e.seats).filter((k) => k !== "OTH").sort((a, b) => e.seats[b] - e.seats[a])[0];
  const total = sum(votes);
  const enp = 1 / d3.sum(Object.values(e.seats), (s) => (s / S) ** 2);
  const topK = Object.entries(votes).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0][0];
  return { e, S, votes, total, pure, top, topK, enp, topV: (votes[topK] / total) * 100, lost: natLost(String(e.year)), gallagher: gallagher(votes, e.seats), turnout: e.turnout, invalid: e.invalid };
}
const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;

// ---------- årvelgere ----------
const PICKERS = {
  main: { ys: () => years(), get: () => String(state.year), set: (y) => setYear(+y) },
  kt: { ys: () => ktYears(), get: () => state.kt, set: (y) => { state.kt = y; sync(); renderCantons(); } },
  lf: { ys: () => ktYears(), get: () => state.lf, set: (y) => { state.lf = y; sync(); renderLfTable(); } },
  map: { ys: () => ktYears(), get: () => state.mapYear, set: (y) => { state.mapYear = y; sync(); drawMap(); } },
};
function buildPickers() {
  for (const [name, p] of Object.entries(PICKERS)) {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = p.ys().map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) p.set(b.dataset.year); });
  }
}
function sync() {
  for (const [name, p] of Object.entries(PICKERS)) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === p.get()));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (D.byCanton[String(y)]) { state.mapYear = String(y); drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a = A.get(2023);
  const mean = (f) => fmt.dec1(d3.mean(list.filter((x) => f(x.e.year)), (x) => x.gallagher));
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt fra 1919", mean((y) => y >= 1919), `flertallsvalg 1902–1917: ${mean((y) => y < 1919)}`),
    kpi("Stemmer uten sete i kantonen 2023", `${fmt.dec1(a.lost)} %`, `1971: ${fmt.dec1(A.get(1971).lost)} %`),
    kpi("Effektivt antall partier 2023", fmt.dec1(a.enp), `toppen 1991: ${fmt.dec1(A.get(1991).enp)}`),
    kpi("Valgdeltakelse 2023", `${fmt.dec1(a.turnout)} %`, `1919: ${fmt.dec1(A.get(1919).turnout)} %`),
  ]);
}

// ---------- ett valg ----------
function rulesText(y, S) {
  if (y < 1919) return `${y}: ${S} seter · flertallsvalg i 49 flermannskretser · absolutt flertall i første runde, relativt flertall i andre · bare menn har stemmerett.`;
  const base = `${y}: ${S} seter fordelt på kantonene etter folketall · forholdsvalg i hver kanton (Hagenbach-Bischoff) · listeforbindelser · ingen sperregrense`;
  if (y < 1971) return `${base} · bare menn har stemmerett.`;
  if (y === 1971) return `${base} · første valg med stemmerett for kvinner.`;
  return `${base}.`;
}
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const S = a.S;
  document.getElementById("rules-note").textContent = rulesText(e.year, S);
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 2.5 ? "lav skjevhet" : a.gallagher < 5 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / S) * 100)} %`, `${e.seats[largest]} seter · hele landet: ${a.pure[largest] || 0}`),
    a.lost != null
      ? kpi("Stemmer uten sete i kantonen", `${fmt.dec1(a.lost)} %`, `${Object.values(e.seats).filter((n) => n).length} partier med seter`)
      : kpi("Effektivt antall partier", fmt.dec1(a.enp), `${Object.values(e.seats).filter((n) => n).length} partier med seter`),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", a.invalid != null ? `${fmt.dec1(a.invalid)} % blanke og ugyldige` : ""),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Hele landet" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / hele landet)</span>';
  const rows = order(Object.keys(a.votes)).filter((k) => pct(a, k) >= 0.3 || e.seats[k]).map((k) => ({ k, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 92, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / S) * 100));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.s / S) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "OTH" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / S) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Hele landet, d'Hondt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const tbl = document.getElementById("year-table");
  if (e.parties) {
    tbl.innerHTML = `<table class="data"><thead><tr><th>Parti (ParlGov)</th><th>Stemmer %</th><th>Seter</th></tr></thead><tbody>${e.parties.map(([s, n, v, st]) => `<tr><td>${escapeHtml(s)}${n !== s ? ` <span class="muted">${escapeHtml(n)}</span>` : ""}</td><td>${v == null ? "–" : fmt.dec1(v)}</td><td>${st}</td></tr>`).join("")}</tbody></table>`;
  } else {
    const ks = order(Object.keys(a.votes));
    tbl.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Partistyrke %</th><th>Seter</th><th>Hele landet</th></tr></thead><tbody>${ks.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td>${k === "OTH" ? "–" : a.pure[k] || 0}</td></tr>`).join("")}</tbody></table><p class="small muted">Partistyrke fra BFS. «Hele landet» er d'Hondt på partistyrken uten sperregrense.</p>`;
  }
}

// ---------- over tid ----------
const ANN = [{ x: 1919, text: "Forholdsvalg" }, { x: 1971, text: "Kvinner stemmer" }];
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter i hele landet. 0 betyr at seteandelene speiler stemmene perfekt. Flertallsvalgene fram til 1917 ga FDP flertall i Nationalrat med 41–56 prosent av stemmene. I 1914 og 1939, ved krigsutbruddene, ble mange kretser og kantoner avgjort uten avstemning.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 18], ann: ANN },
  lost: { t: "Stemmer uten sete i kantonen", d: "Andelen av partistyrken (fiktive velgere) som gikk til partier som ikke fikk sete i kantonen der stemmen ble avgitt. Kantoner med stille valg er utelatt. Kantontallene finnes bare fra 1971.", get: (a) => a.lost, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 15] },
  enp: { t: "Effektivt antall partier", d: "Laakso–Taagepera-indeksen regnet på setene i Nationalrat: hvor mange like store partier setefordelingen tilsvarer. Toppen kom i 1991, med mange små partier fra nasjonal høyre, de grønne og Autopartei.", get: (a) => a.enp, f: (v) => fmt.dec1(v), dom: [0, 7], ann: ANN },
  top: { t: "Største parti", d: "Stemmeandelen til det største partiet: FDP fram til 1928, SP fra 1931 til 1979 og i 1995, FDP igjen 1983–1991 og SVP fra 1999. Før 1919 er det ParlGovs stemmeandeler.", get: (a) => a.topV, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 60] },
  turnout: { t: "Valgdeltakelse", d: "Avgitte stemmesedler delt på stemmeberettigede. Før 1919 er det gyldige stemmer. Fra 1971 har kvinner stemmerett, og velgertallet økte fra 1,55 til 3,55 millioner. Bunnen var 42,2 prosent i 1995. Schaffhausen har stemmeplikt.", get: (a) => a.turnout, f: (v) => `${fmt.dec1(v)} %`, dom: [30, 90], ann: ANN },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: years(), tip, yFormat: c.f, yDomain: c.dom, annotations: c.ann || [],
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.year, y: c.get(a) ?? null })) }],
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function stackChart(el, { xs, keys, rows, colorOf, nameOf, unit, height = 340 }) {
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = height;
  const m = { l: 40, r: w > 560 ? 96 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(xs).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => colorOf(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const every = xs.length > 12 ? (w < 520 ? 6 : 3) : (w < 400 ? 2 : 1);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(xs.filter((_, i) => i % every === 0 || i === xs.length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 3).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => nameOf(s.k));
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${unit}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatchHtml(colorOf(k))}${escapeHtml(nameOf(k))}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
}
function renderStrength() {
  const useSeats = state.strength === "seats";
  const keys = D.order.filter((k) => [...A.values()].some((a) => (a.e.seats[k] || 0) > 0 || pct(a, k) >= 1));
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.year };
    for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / a.S) * 100 : pct(a, k);
    return o;
  });
  stackChart(document.getElementById("strength-chart"), { xs: years(), keys, rows, colorOf: color, nameOf: (k) => info(k).short, unit: useSeats ? "seter" : "stemmer" });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- kantonene ----------
function renderCantons() {
  const y = state.kt;
  const bc = D.byCanton[y];
  document.getElementById("kt-year").textContent = y;
  const LC = LANGCOL();
  const pts = Object.entries(bc).map(([c, d]) => ({ c, n: sum(d.seats), lost: ktLost(d), d })).filter((p) => p.lost != null);
  // spredning
  {
    const el = document.getElementById("kt-scatter");
    const w = widthOf(el);
    const h = Math.min(380, Math.max(280, w * 0.7));
    const m = { l: 44, r: 14, t: 10, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLog().domain([0.85, 42]).range([m.l, w - m.r]);
    const yS = d3.scaleLinear().domain([0, Math.max(60, Math.ceil(d3.max(pts, (p) => p.lost) / 10) * 10)]).range([h - m.b, m.t]);
    const tv = [1, 2, 3, 5, 10, 20, 36];
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yS).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yS).ticks(5).tickFormat((v) => `${v} %`)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(tv).tickFormat((v) => v));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("seter i kantonen");
    const curve = d3.range(1, 40.01, 0.25).map((n) => [x(n), yS(100 / (n + 1))]);
    svg.append("path").attr("d", d3.line()(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    const jitter = (p) => x(p.n) + (pts.filter((q) => q.n === p.n).indexOf(p) - (pts.filter((q) => q.n === p.n).length - 1) / 2) * 5;
    const g = svg.append("g").selectAll("g").data(pts).join("g").attr("transform", (p) => `translate(${jitter(p)},${yS(p.lost)})`);
    g.append("circle").attr("r", 5).attr("fill", (p) => LC[D.lang[p.c]]).attr("fill-opacity", 0.85).attr("stroke", cssVar("--surface"));
    g.filter((p) => p.lost > 25 || p.n >= 12).append("text").attr("class", "label").attr("x", 7).attr("y", 4).style("font-size", "11px").text((p) => p.c);
    g.append("circle").attr("r", 10).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, p) => tip.show(`<div class="tt-title">${escapeHtml(kname(p.c))} · ${y}</div>${ttRow("Seter", p.n)}${ttRow("Stemmer uten sete", fmt.pct(p.lost))}${ttRow("Omtrentlig terskel", fmt.pct(100 / (p.n + 1)))}`, ev))
      .on("pointerleave", () => tip.hide());
    const lg = svg.append("g").attr("transform", `translate(${w - m.r - 150},${m.t + 6})`);
    Object.entries(LANGS).forEach(([l, n], i) => {
      lg.append("circle").attr("cx", 5).attr("cy", i * 16).attr("r", 4.5).attr("fill", LC[l]);
      lg.append("text").attr("class", "label").attr("x", 14).attr("y", i * 16 + 4).style("font-size", "11px").text(n.replace(" kantoner", "").replace(" (italiensk)", ""));
    });
  }
  // stemmeberettigede per sete
  {
    const el = document.getElementById("kt-price");
    const rows = Object.entries(bc).map(([c, d]) => ({ c, n: sum(d.seats), v: d.eligible / sum(d.seats), d })).sort((p, q) => q.v - p.v);
    const avg = d3.sum(rows, (r) => r.d.eligible) / d3.sum(rows, (r) => r.n);
    const w = widthOf(el);
    const rowH = 17;
    const m = { l: 34, r: 58, t: 4, b: 22 };
    const h = m.t + m.b + rows.length * rowH;
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.v) * 1.02]).range([m.l, w - m.r]);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((v) => fmt.int(v))).call((g) => g.select(".domain").remove());
    const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
    g.append("text").attr("class", "label").attr("x", m.l - 6).attr("y", 12).attr("text-anchor", "end").style("font-size", "11px").text((r) => r.c);
    g.append("path").attr("d", (r) => roundedBar(x(0), 3, x(r.v) - x(0), 11)).attr("fill", (r) => LC[D.lang[r.c]]).attr("opacity", 0.8);
    g.append("text").attr("class", "label tabular").attr("x", (r) => x(r.v) + 5).attr("y", 12).style("font-size", "11px").text((r) => fmt.int(Math.round(r.v / 100) * 100));
    svg.append("line").attr("x1", x(avg)).attr("x2", x(avg)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(kname(r.c))} · ${y}</div>${ttRow("Seter", r.n)}${ttRow("Stemmeberettigede", fmt.int(r.d.eligible))}${ttRow("Per sete", fmt.int(Math.round(r.v)))}${ttRow("Snitt i landet", fmt.int(Math.round(avg)))}${r.d.voters ? ttRow("Valgdeltakelse", fmt.pct((r.d.voters / r.d.eligible) * 100)) : ttRow("Valgdeltakelse", "stille valg")}`, ev))
      .on("pointerleave", () => tip.hide());
  }
  // kort per kanton
  const host = document.getElementById("kt-grid");
  host.innerHTML = "";
  for (const [c, d] of Object.entries(bc)) {
    const n = sum(d.seats);
    const card = document.createElement("div");
    card.className = "card region-card";
    if (d.tacit) {
      card.innerHTML = `<h3>${escapeHtml(kname(c))}</h3><div class="sub">${n} ${n === 1 ? "sete" : "seter"} · stille valg, ingen avstemning</div><p class="small muted">${order(Object.keys(d.seats)).map((k) => `${swatch(k)}${info(k).short} ${d.seats[k]}`).join(" · ")}</p>`;
      host.appendChild(card);
      continue;
    }
    const V = sum(d.votes);
    const keys = order(Object.keys(d.votes)).filter((k) => d.seats[k] || d.votes[k] / V >= 0.03);
    card.innerHTML = `<h3>${escapeHtml(kname(c))}</h3><div class="sub">${n} ${n === 1 ? "sete" : "seter"} · terskel ca. ${fmt.dec1(100 / (n + 1))} % · ${fmt.dec1(ktLost(d))} % uten sete · deltakelse ${fmt.dec1((d.voters / d.eligible) * 100)} %</div>`;
    host.appendChild(card);
    const cw = widthOf(card, 240) - 28;
    const rh = 20;
    const mm = { l: 54, r: 26 };
    const s = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rh + 2}`);
    const xx = d3.scaleLinear().domain([0, 100]).range([mm.l, cw - mm.r]);
    const gg = s.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rh})`);
    gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 3, xx((d.votes[k] / V) * 100) - xx(0), 6)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 10, xx(((d.seats[k] || 0) / n) * 100) - xx(0), 6)).attr("fill", (k) => color(k));
    gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((k) => d.seats[k] || 0);
    gg.append("rect").attr("width", cw).attr("height", rh).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).short)} · ${escapeHtml(kname(c))}</div>${ttRow("Stemmer", fmt.pct((d.votes[k] / V) * 100))}${ttRow("Seter", `${d.seats[k] || 0} av ${n}`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}
function renderLang() {
  const l = state.lang;
  document.getElementById("lang-title").textContent = LANGS[l];
  const ys = ktYears();
  const shares = ys.map((y) => {
    const v = {};
    for (const [c, d] of Object.entries(D.byCanton[y])) if (D.lang[c] === l) for (const [k, n] of Object.entries(d.fict)) v[k] = (v[k] || 0) + n;
    const t = sum(v) || 1;
    return { y: +y, ...Object.fromEntries(Object.entries(v).map(([k, n]) => [k, (n / t) * 100])) };
  });
  const keys = D.order.filter((k) => shares.some((r) => (r[k] || 0) >= 1));
  for (const r of shares) for (const k of keys) r[k] = r[k] || 0;
  stackChart(document.getElementById("lang-chart"), { xs: ys.map(Number), keys, rows: shares, colorOf: color, nameOf: (k) => info(k).short, unit: LANGS[l], height: 300 });
  document.getElementById("lang-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}

// ---------- listeforbindelser ----------
let LF;
function renderLf() {
  const ys = ktYears();
  LF = Object.fromEntries(ys.map((y) => [y, allianceEffect(D.byCanton[y])]));
  const keys = order(new Set(ys.flatMap((y) => Object.keys(LF[y])))).filter((k) => k !== "OTH" && ys.some((y) => Math.abs(LF[y][k] || 0) >= 2));
  lineChart(document.getElementById("lf-chart"), {
    xs: ys.map(Number), tip, height: 300, zero: true, yFormat: (v) => fmt.signed(v),
    series: keys.map((k) => ({ name: info(k).short, color: color(k), values: ys.map((y) => ({ x: +y, y: LF[y][k] || 0 })) })),
    onClick: (y) => { state.lf = String(y); sync(); renderLfTable(); },
  });
  document.getElementById("lf-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
}
function renderLfTable() {
  const y = state.lf;
  document.getElementById("lf-year").textContent = y;
  const rows = Object.entries(D.byCanton[y]).map(([c, d]) => ({ c, d, eff: allianceEffect({ [c]: d }) })).filter((r) => Object.keys(r.eff).length);
  const tot = LF[y];
  const cell = (eff) => order(Object.keys(eff)).sort((a, b) => eff[b] - eff[a]).map((k) => `<span style="white-space:nowrap">${swatch(k)}${info(k).short} ${fmt.signed(eff[k])}</span>`).join(" ");
  document.getElementById("lf-table").innerHTML = rows.length
    ? `<table class="data"><thead><tr><th>Kanton</th><th>Seter</th><th style="text-align:left">Flyttede seter</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escapeHtml(kname(r.c))}</td><td>${sum(r.d.seats)}</td><td style="text-align:left;white-space:normal">${cell(r.eff)}</td></tr>`).join("")}<tr class="total"><td>Hele landet</td><td>200</td><td style="text-align:left;white-space:normal">${cell(tot)}</td></tr></tbody></table><p class="small muted">${rows.length} av ${Object.values(D.byCanton[y]).filter((d) => !d.tacit).length} kantoner med avstemning fikk en annen fordeling enn d'Hondt på partienes samlede stemmer.</p>`
    : '<p class="muted">Ingen kantoner fikk en annen fordeling.</p>';
}

// ---------- kart ----------
let mp = null;
function md(id) {
  const Y = K.years[state.mapYear];
  const r = Y.d[id];
  if (!r) return null;
  const v = {};
  Y.p.forEach((k, i) => { if (r[i + 2]) v[k] = r[i + 2] / 10; });
  return { el: r[0], vo: r[1], v };
}
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
const muniName = (f) => K.names[f.id]?.[0] ?? f.properties.n;
function mapValue(d) {
  if (state.map.metric === "turnout") return d.el ? (d.vo / d.el) * 100 : null;
  return d.v[state.map.party] || 0;
}
function mapFill(f) {
  const d = md(String(f.id));
  if (!d || !sum(d.v)) return neutral();
  if (state.map.metric === "winner") return color(topParty(d.v));
  const v = mapValue(d);
  if (v == null) return neutral();
  const target = state.map.metric === "turnout" ? cssVar("--accent") : color(state.map.party);
  return d3.interpolateRgb(neutral(), target)(Math.max(0, Math.min(1, (v - mp.scaleMin) / (mp.scaleMax - mp.scaleMin))));
}
function buildMap() {
  const host = document.getElementById("ch-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 600;
  const height = Math.round(rect.height) || 375;
  const land = topojson.feature(topo, topo.objects.k);
  const projection = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 8]], land);
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Sveits");
  const g = svg.append("g");
  const layer = g.append("g");
  g.append("g").selectAll("path").data(topojson.feature(topo, topo.objects.sjo).features).join("path").attr("class", "sjo").attr("d", path);
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.k, (a, b) => a === b || a.properties.kt !== b.properties.kt)));
  const zoom = d3.zoom().scaleExtent([1, 16]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  const feats = land.features;
  const paths = layer.selectAll("path.kommune").data(feats, (f) => f.id).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = String(f.id); mapRecolor(); });
  mesh.raise();
  mp = { svg, g, layer, mesh, path, zoom, width, height, scaleMin: 0, scaleMax: 30, feats, paths };
  document.getElementById("kom-list").innerHTML = feats.map(muniName).sort((a, b) => a.localeCompare(b, "de")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  drawMap();
}
function drawMap() {
  if (!mp) return;
  renderMapChips();
  mapRecolor();
}
function mapRecolor() {
  if (!mp) return;
  if (state.map.metric !== "winner") {
    const vals = Object.keys(K.years[state.mapYear].d).map((id) => md(id)).filter((d) => d && sum(d.v)).map(mapValue).filter((v) => v != null).sort(d3.ascending);
    if (state.map.metric === "turnout") {
      mp.scaleMin = Math.floor((d3.quantile(vals, 0.03) || 20) / 5) * 5;
      mp.scaleMax = Math.ceil((d3.quantile(vals, 0.97) || 80) / 5) * 5;
    } else {
      mp.scaleMin = 0;
      mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
    }
  }
  mp.paths.attr("fill", mapFill).classed("selected", (f) => String(f.id) === state.map.sel);
  mp.paths.filter((f) => String(f.id) === state.map.sel).raise();
  mp.mesh.raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const d = md(String(f.id));
  if (!d || !sum(d.v)) return tip.show(`<div class="tt-title">${escapeHtml(muniName(f))}</div>Ingen data`, ev);
  const [a, b] = Object.entries(d.v).filter(([k]) => k !== "OTH").sort((p, q) => q[1] - p[1]);
  const extra = state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(d.v[state.map.party] || 0)) : "";
  tip.show(`<div class="tt-title">${escapeHtml(muniName(f))} · ${state.mapYear}</div>${ttRow(`${swatch(a[0])}${info(a[0]).short}`, fmt.pct(a[1]))}${b ? ttRow(`${swatch(b[0])}${info(b[0]).short}`, fmt.pct(b[1])) : ""}${extra}${d.el ? ttRow("Valgdeltakelse", fmt.pct((d.vo / d.el) * 100)) : ""}${ttRow("Stemmeberettigede", fmt.int(d.el))}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  if (state.map.metric === "winner") {
    const counts = {};
    for (const id of Object.keys(K.years[state.mapYear].d)) { const d = md(id); if (!d || !sum(d.v)) continue; const t = topParty(d.v); counts[t] = (counts[t] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else {
    const target = state.map.metric === "turnout" ? cssVar("--accent") : color(state.map.party);
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${target})"></div><div class="grad-labels"><span>${mp.scaleMin} % eller mindre</span><span>${mp.scaleMax} % eller mer</span></div>`;
  }
}
function mapDetail() {
  const id = state.map.sel;
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  const d = id && md(id);
  if (!d || !sum(d.v)) { name.textContent = "Velg en kommune"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const v = d.v;
  const [nm, kt] = K.names[id] || [id, ""];
  name.textContent = `${nm} · ${state.mapYear}`;
  sub.textContent = `${kname(kt) || kt} · ${fmt.int(d.el)} stemmeberettigede · valgdeltakelse ${d.el ? fmt.dec1((d.vo / d.el) * 100) : "–"} %`;
  const nat = A.get(+state.mapYear);
  const keys = order(Object.keys(v)).filter((k) => v[k] >= 1.5 && k !== "OTH");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 84, r: 64 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k], pct(nat, k)))]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x(v[k]) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1(v[k])} %`);
  note.textContent = "Tykk stolpe: andelen av partistemmene her. Tynn stolpe: partistyrken i hele landet.";
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  const present = new Set(K.years[state.mapYear].p);
  if (!present.has(state.map.party)) state.map.party = "SVP";
  host.innerHTML = MAIN.filter((k) => present.has(k)).map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initMap() {
  [topo, K] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/kommuner.json").then((r) => r.json())]);
  bindSeg("mapmetric", (v) => { state.map.metric = v; drawMap(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    const f = mp.feats.find((x) => muniName(x).toLowerCase() === q) || mp.feats.find((x) => muniName(x).toLowerCase().includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = String(f.id);
    mapRecolor();
    const [[x0, y0], [x1, y1]] = mp.path.bounds(f);
    const k = Math.min(12, 0.25 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
function renderSim() {
  const y = sim.year.value;
  sim.thrOut.textContent = +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const bc = D.byCanton[y];
  const v = nationalVotes(bc);
  const V = sum(v);
  const act = A.get(+y).e.seats;
  const res = simulate(bc, simRules());
  const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(v, res)), `faktisk: ${fmt.dec1(gallagher(v, act))}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `faktisk ${act[top] || 0}`),
    kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(v).filter((k) => v[k] / V >= 0.005)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Partistyrke %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td title="${escapeHtml(info(k).name)}">${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(((v[k] || 0) / V) * 100)}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  const rules = simRules();
  const ys = ktYears();
  const g = (yy, r) => { const b = D.byCanton[yy]; return gallagher(nationalVotes(b), r ? simulate(b, r) : A.get(+yy).e.seats); };
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ys.map(Number), tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 8],
    series: [
      { name: "Faktisk", color: cssVar("--text-2"), values: ys.map((yy) => ({ x: +yy, y: g(yy) })) },
      { name: "D'Hondt per kanton uten forbindelser", color: cssVar("--text-3"), dashed: true, values: ys.map((yy) => ({ x: +yy, y: g(yy, CURRENT) })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: ys.map((yy) => ({ x: +yy, y: g(yy, rules) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...ktYears()].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "cantons"; sim.method.value = "dhondt"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderCantons(); renderLang(); renderLf(); renderLfTable(); renderSim(); }
async function main() {
  D = await fetch("data/sveits.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("lang", (v) => { state.lang = v; renderLang(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("ch-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
