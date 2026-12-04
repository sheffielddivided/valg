// Belgia-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, REGION } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { VB: "#c9a82a", FN: "#9a9a9a", MR: "#5b88d6", PTB: "#d6334d", REX: "#b07a45" };
const MAP_YEARS = [2014, 2019, 2024];
const DIST_YEARS = ["2003", "2007", "2010", "2014", "2019", "2024"];
const MAIN = ["NVA", "VB", "MR", "PS", "PTB", "CDH", "VOORUIT", "CDV", "VLD", "GROEN", "ECOLO", "DEFI"];
const FAM = { PTB: "Kommunister og PVDA-PTB", SOC: "Sosialister", GRN: "Grønne", DEFI: "Franskspråklige regionalister", OTH: "Andre", CHR: "Kristendemokrater", LIB: "Liberale", NVA: "Flamske nasjonalister", VB: "Vlaams Belang", REX: "Rex" };
const REGNAME = { F: "Flandern", W: "Wallonia", B: "Brussel-Halle-Vilvoorde" };
const state = { year: 2024, distYear: "2024", mapYear: 2024, dispro: "gallagher", strength: "votes", region: "F", map: { metric: "winner", party: "NVA", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999", fam: "OTH" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const dname = (c) => D.districts[c] ?? c;
const famOf = (k) => info(k).fam || "OTH";
const lostShare = (d) => (sum(Object.fromEntries(Object.entries(d.votes).filter(([k]) => !d.seats[k]))) / sum(d.votes)) * 100;
const mapObj = (y) => (y === 2014 ? "k2014" : "k2024");

function analyze(e) {
  const votes = e.votesAbs || e.votes;
  const forPure = { ...votes };
  delete forPure.OTH;
  const S = e.seatsTotal;
  const pure = highestAverages(forPure, S, { method: "dhondt", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  const total = sum(votes);
  const enp = 1 / d3.sum(Object.values(e.seats), (s) => (s / S) ** 2);
  const topV = (d3.max(Object.entries(votes).filter(([k]) => k !== "OTH"), ([, v]) => v) / total) * 100;
  return { e, S, votes, total, pure, top, enp, topV, gallagher: gallagher(votes, e.seats), turnout: e.turnout, blank: e.blank };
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
  mk("map", MAP_YEARS, (y) => { const was = mapObj(state.mapYear); state.mapYear = +y; sync(); if (was !== mapObj(state.mapYear) && state.map.metric !== "lost") state.map.sel = null; drawMap(); });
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
function pricePerSeat(y) {
  const a = {};
  for (const [c, d] of Object.entries(D.byDistrict[y])) { const r = (a[REGION[c]] ||= { v: 0, s: 0 }); r.v += sum(d.votes); r.s += sum(d.seats); }
  return Object.fromEntries(Object.entries(a).map(([r, x]) => [r, x.v / x.s]));
}
function renderHero() {
  const list = [...A.values()];
  const a24 = A.get(2024);
  const p = pricePerSeat("2024");
  const r100 = (v) => fmt.int(Math.round(v / 100) * 100);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1919–2024", fmt.dec1(d3.mean(list, (a) => a.gallagher)), `${fmt.dec1(d3.mean(list.filter((a) => a.e.year >= 2003), (a) => a.gallagher))} etter 2003 · Nederland 1,4`),
    kpi("Effektivt antall partier 2024", fmt.dec1(a24.enp), `største parti fikk ${fmt.dec1(a24.topV)} % av stemmene`),
    kpi("Stemmer per sete 2024", `${r100(p.B)} / ${r100(p.F)}`, "Brussel / Flandern"),
    kpi("Valgdeltakelse 2024", `${fmt.dec1(a24.turnout)} %`, `stemmeplikt · ${fmt.dec1(a24.blank)} % blanke og ugyldige`),
  ]);
}

// ---------- ett valg ----------
function rulesText(y, S) {
  if (y >= 2003) return `${y}: ${S} seter · d'Hondt i 11 provinskretser · 5 % sperregrense i hver krets · ingen utjevningsmandater.`;
  if (y >= 1995) return `${y}: ${S} seter · 20 valgkretser · kvote i kretsen og restmandater med d'Hondt samlet i provinsen (apparentement).`;
  return `${y}: ${S} seter · 30 arrondissementer · kvote i arrondissementet og restmandater med d'Hondt samlet i provinsen (apparentement).`;
}
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const S = a.S;
  document.getElementById("rules-note").textContent = rulesText(e.year, S);
  const largest = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 2.5 ? "lav skjevhet" : a.gallagher < 5 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / S) * 100)} %`, `${e.seats[largest]} seter · landsdekkende: ${a.pure[largest] || 0}`),
    kpi("Effektivt antall partier", fmt.dec1(a.enp), `${Object.values(e.seats).filter((n) => n).length} partier med seter`),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", a.blank ? `${fmt.dec1(a.blank)} % blanke og ugyldige` : "stemmeplikt"),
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
  const m = { l: 84, r: 52, t: 6, b: 22 };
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
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / S) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Hele landet (d'Hondt)", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const head = e.source === "ParlGov" ? "Parti (ParlGov)" : "Liste i valgkretsene";
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>${head}</th><th>Stemmer %</th><th>Seter</th></tr></thead><tbody>${e.parties.map(([s, n, v, st]) => `<tr><td>${escapeHtml(s)} <span class="muted">${escapeHtml(n)}</span></td><td>${fmt.dec1(v)}</td><td>${st}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter nasjonalt. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 8] },
  enp: { t: "Effektivt antall partier", d: "Laakso–Taagepera-indeksen regnet på setene i Kammeret: hvor mange like store partier setefordelingen tilsvarer.", get: (a) => a.enp, f: (v) => fmt.dec1(v), dom: [0, 10] },
  top: { t: "Største parti", d: "Stemmeandelen til partiet med flest stemmer. De gamle nasjonale partiene fikk 35–48 prosent, dagens største under 21.", get: (a) => a.topV, f: (v) => `${Math.round(v)} %`, dom: [0, 50] },
  turnout: { t: "Valgdeltakelse", d: "Gyldige, blanke og ugyldige stemmer delt på stemmeberettigede. Det har vært stemmeplikt siden 1893. Kvinner fikk stemmerett ved parlamentsvalg i 1948.", get: (a) => a.turnout, f: (v) => `${fmt.dec1(v)} %`, dom: [80, 100] },
  blank: { t: "Blanke og ugyldige", d: "Andelen av de avgitte stemmene som var blanke eller ugyldige. Med stemmeplikt er dette en måte å la være å stemme på.", get: (a) => a.blank, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 10] },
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
function stackChart(el, { xs, keys, rows, colorOf, nameOf, unit }) {
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 96 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(xs).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => colorOf(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(xs.filter((_, i) => i % (w < 520 ? 6 : 3) === 0 || i === xs.length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 3).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => nameOf(s.k, true));
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${unit}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatchHtml(colorOf(k))}${escapeHtml(nameOf(k, true))}`, fmt.pct(r[k]))).join("")}`, ev);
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

// ---------- regioner ----------
const famColor = (f) => color(f === "GRN" ? "GRN" : f);
function regionShares(y, r) {
  const v = D.regions[y][r];
  const t = sum(v);
  const o = {};
  for (const [k, n] of Object.entries(v)) o[famOf(k)] = (o[famOf(k)] || 0) + (n / t) * 100;
  return o;
}
function renderRegions() {
  const ys = Object.keys(D.regions);
  const keys = D.families;
  const rows = ys.map((y) => ({ y: +y, ...Object.fromEntries(keys.map((f) => [f, regionShares(y, state.region)[f] || 0])) }));
  document.getElementById("reg-title").textContent = REGNAME[state.region];
  stackChart(document.getElementById("region-chart"), { xs: ys.map(Number), keys, rows, colorOf: famColor, nameOf: (f) => FAM[f], unit: REGNAME[state.region] });
  document.getElementById("region-legend").innerHTML = keys.map((f) => `<span>${swatchHtml(famColor(f))}${escapeHtml(FAM[f])}</span>`).join("");
  const gap = ys.map((y) => {
    const a = regionShares(y, "F");
    const b = regionShares(y, "W");
    return { x: +y, y: d3.sum(keys, (f) => Math.abs((a[f] || 0) - (b[f] || 0))) / 2 };
  });
  lineChart(document.getElementById("region-gap"), {
    xs: ys.map(Number), tip, height: 240, yFormat: (v) => fmt.int(Math.round(v)), yDomain: [0, 60],
    series: [{ name: "Flandern mot Wallonia", color: cssVar("--accent"), values: gap }],
  });
}

// ---------- valgkretser ----------
function renderDistricts() {
  const bd = D.byDistrict[state.distYear];
  const rows = Object.entries(bd).map(([c, d]) => ({ c, n: sum(d.seats), lost: lostShare(d), d }));
  const el = document.getElementById("dist-scatter");
  const w = widthOf(el);
  const h = Math.min(340, Math.max(260, w * 0.7));
  const m = { l: 44, r: 16, t: 12, b: 36 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, 26]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 32]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6));
  svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Seter i valgkretsen");
  const curve = d3.range(3, 26.5, 0.5).map((n) => [n, Math.max(5, 75 / (n + 1))]);
  svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => y(Math.min(32, d[1])))(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3"));
  svg.append("line").attr("x1", x(0)).attr("x2", x(26)).attr("y1", y(5)).attr("y2", y(5)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.n)},${y(Math.min(32, r.lost))})`);
  g.append("circle").attr("r", 6).attr("fill", cssVar("--accent"));
  // enkel plassering av etiketter: flytt ned når den kolliderer med en etikett som allerede er plassert
  const placed = [];
  for (const r of [...rows].sort((p, q) => q.lost - p.lost)) {
    const px0 = x(r.n);
    const right = px0 + 9 + dname(r.c).length * 6 < w - m.r;
    const lw = dname(r.c).length * 6;
    let ly = y(Math.min(32, r.lost)) + 4;
    const box = () => (right ? [px0 + 9, px0 + 9 + lw] : [px0 - 9 - lw, px0 - 9]);
    while (placed.some((b) => Math.abs(b.y - ly) < 11 && b.x0 < box()[1] && box()[0] < b.x1)) ly += 11;
    const [x0, x1] = box();
    placed.push({ x0, x1, y: ly });
    r.lx = right ? 9 : -9;
    r.ly = ly - y(Math.min(32, r.lost));
    r.anchor = right ? "start" : "end";
  }
  g.append("text").attr("class", "label").style("font-size", "10.5px").attr("x", (r) => r.lx).attr("text-anchor", (r) => r.anchor).attr("y", (r) => r.ly).text((r) => dname(r.c));
  g.on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(dname(r.c))} · ${state.distYear}</div>${ttRow("Seter", r.n)}${ttRow("Stemmer uten uttelling", fmt.pct(r.lost))}${ttRow("Omtrentlig terskel", fmt.pct(Math.max(5, 75 / (r.n + 1))))}`, ev)).on("pointerleave", () => tip.hide());
  // stemmer per sete
  const pr = rows.map((r) => ({ ...r, p: sum(r.d.votes) / r.n })).sort((p, q) => q.p - p.p);
  const pe = document.getElementById("dist-price");
  const pw = widthOf(pe);
  const rowH = 24;
  const pm = { l: 150, r: 64, t: 4, b: 22 };
  const ph = pm.t + pm.b + pr.length * rowH;
  const ps = svgIn(pe, pw, ph);
  const px = d3.scaleLinear().domain([0, 60000]).range([pm.l, pw - pm.r]);
  ps.append("g").attr("class", "grid").attr("transform", `translate(0,${ph - pm.b})`).call(d3.axisBottom(px).ticks(pw < 500 ? 2 : 4).tickSize(-(ph - pm.t - pm.b)).tickFormat(""));
  ps.append("g").attr("class", "axis").attr("transform", `translate(0,${ph - pm.b})`).call(d3.axisBottom(px).ticks(pw < 500 ? 2 : 4).tickFormat((d) => fmt.int(d))).call((gg) => gg.select(".domain").remove());
  const rc = { F: "#e0b400", W: "#d2232a", B: "#4a6fb5" };
  const pg = ps.append("g").selectAll("g").data(pr).join("g").attr("transform", (_, i) => `translate(0,${pm.t + i * rowH})`);
  pg.append("text").attr("class", "label").attr("x", pm.l - 8).attr("y", 16).attr("text-anchor", "end").text((r) => dname(r.c));
  pg.append("path").attr("d", (r) => roundedBar(px(0), 5, px(r.p) - px(0), 13)).attr("fill", (r) => rc[REGION[r.c]]);
  pg.append("text").attr("class", "label tabular").attr("x", (r) => px(r.p) + 6).attr("y", 16).text((r) => fmt.int(Math.round(r.p / 100) * 100));
  pg.append("rect").attr("width", pw).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(dname(r.c))} · ${state.distYear}</div>${ttRow("Gyldige stemmer", fmt.int(sum(r.d.votes)))}${ttRow("Seter", r.n)}${ttRow("Stemmer per sete", fmt.int(Math.round(r.p)))}${r.d.eligible ? ttRow("Valgdeltakelse", fmt.pct((r.d.voters / r.d.eligible) * 100)) : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  // kort per krets
  const host = document.getElementById("dist-grid");
  host.innerHTML = "";
  for (const [c, d] of Object.entries(bd).sort((p, q) => sum(q[1].seats) - sum(p[1].seats))) {
    const n = sum(d.seats);
    const V = sum(d.votes);
    const keys = order(Object.keys(d.votes)).filter((k) => k !== "OTH" && (d.votes[k] / V >= 0.02 || d.seats[k]));
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(dname(c))}</h3><div class="sub">${n} seter · terskel ca. ${fmt.dec1(Math.max(5, 75 / (n + 1)))} % · ${fmt.dec1(lostShare(d))} % tapt</div>`;
    host.appendChild(card);
    const cw = widthOf(card, 240) - 28;
    const rh = 20;
    const mm = { l: 74, r: 26 };
    const s = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rh + 2}`);
    const xx = d3.scaleLinear().domain([0, 50]).range([mm.l, cw - mm.r]);
    const gg = s.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rh})`);
    gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 3, xx(Math.min(50, (d.votes[k] / V) * 100)) - xx(0), 6)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    gg.append("path").attr("d", (k) => roundedBar(xx(0), 10, xx(Math.min(50, ((d.seats[k] || 0) / n) * 100)) - xx(0), 6)).attr("fill", (k) => color(k));
    gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((k) => d.seats[k] || 0);
    gg.append("rect").attr("width", cw).attr("height", rh).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${escapeHtml(dname(c))}</div>${ttRow("Stemmer", fmt.pct((d.votes[k] / V) * 100))}${ttRow("Seter", `${d.seats[k] || 0} av ${n}`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- kart ----------
let mp = null;
const md = (id) => K[String(state.mapYear)][id];
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
const muniFeatures = () => topojson.feature(topo, topo.objects[mapObj(state.mapYear)]).features;
const muniName = (f) => md(f.id)?.n ?? f.properties.n;
function mapFill(f) {
  if (state.map.metric === "lost") {
    const d = D.byDistrict[String(state.mapYear)][f.id];
    return d ? d3.interpolateRgb(neutral(), cssVar("--warn"))(Math.min(1, lostShare(d) / 30)) : neutral();
  }
  const d = md(f.id);
  if (!d) return neutral();
  const tot = sum(d.v);
  if (state.map.metric === "winner") return color(topParty(d.v));
  if (state.map.metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / tot) * 100) / mp.scaleMax));
  return d.el ? d3.interpolateViridis(Math.max(0, Math.min(1, ((d.vo / d.el) * 100 - 75) / 20))) : neutral();
}
function buildMap() {
  const host = document.getElementById("be-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 420;
  const kr = topojson.feature(topo, topo.objects.kr).features;
  const projection = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features: kr });
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Belgia");
  const g = svg.append("g");
  const layer = g.append("g");
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.kr, (a, b) => a !== b)));
  const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, layer, mesh, path, zoom, width, height, scaleMax: 30, kr };
  drawMap();
}
function drawMap() {
  if (!mp) return;
  const isKr = state.map.metric === "lost";
  const feats = isKr ? mp.kr : muniFeatures();
  mp.paths = mp.layer.selectAll("path.kommune").data(feats, (f) => `${isKr ? "kr" : mapObj(state.mapYear)}${f.id}`).join("path").attr("class", "kommune").attr("d", mp.path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  mp.mesh.raise();
  document.getElementById("kom-list").innerHTML = Object.values(K[String(state.mapYear)]).map((d) => d.n).sort((a, b) => a.localeCompare(b, "nl")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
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
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>75 %</span><span>85 %</span><span>95 %</span></div>`;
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
  const isKr = state.map.metric === "lost";
  const d = id && (isKr ? D.byDistrict[String(state.mapYear)][id] : md(id));
  if (!d) { name.textContent = isKr ? "Velg en valgkrets" : "Velg en kommune"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const v = isKr ? d.votes : d.v;
  const tot = sum(v);
  name.textContent = `${isKr ? dname(id) : d.n} · ${state.mapYear}`;
  sub.textContent = isKr ? `${sum(d.seats)} seter · ${fmt.dec1(lostShare(d))} % av stemmene ga ikke sete` : `${fmt.int(tot)} stemmer${d.el ? ` · valgdeltakelse ${fmt.dec1((d.vo / d.el) * 100)} %` : ""} · valgkrets ${dname(d.d)}`;
  const nat = A.get(state.mapYear);
  const keys = order(Object.keys(v)).filter((k) => v[k] / tot >= 0.015 && k !== "OTH");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 84, r: 76 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k] / tot, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((v[k] / tot) * 100) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((v[k] / tot) * 100)} %${isKr ? ` · ${d.seats[k] || 0}` : ""}`);
  note.textContent = `Tykk stolpe: andelen her${isKr ? " (og seter)" : ""}. Tynn stolpe: andelen i hele landet.`;
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = MAIN.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initMap() {
  [topo, K] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/kommuner.json").then((r) => r.json())]);
  bindSeg("mapmetric", (v) => { const was = state.map.metric === "lost"; state.map.metric = v; if (was !== (v === "lost")) { state.map.sel = null; drawMap(); } else { renderMapChips(); mapRecolor(); } });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    if (state.map.metric === "lost") { state.map.metric = "winner"; document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner")); drawMap(); }
    const feats = muniFeatures();
    const f = feats.find((x) => muniName(x).toLowerCase() === q) || feats.find((x) => muniName(x).toLowerCase().includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = f.id;
    mapRecolor();
    const [[x0, y0], [x1, y1]] = mp.path.bounds(f);
    const k = Math.min(10, 0.25 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
const distVotes = (y) => { const v = {}; for (const d of Object.values(D.byDistrict[y])) for (const [k, n] of Object.entries(d.votes)) v[k] = (v[k] || 0) + n; return v; };
const CURRENT = { system: "district", method: "dhondt", threshold: 0.05 };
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
    kpi("Gallagher, simulert", fmt.dec1(gallagher(v, res)), `faktisk: ${fmt.dec1(gallagher(v, act))}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `faktisk ${act[top] || 0}`),
    kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(v).filter((k) => v[k] / V >= 0.01)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(((v[k] || 0) / V) * 100)}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: DIST_YEARS, tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 8],
    series: [
      { name: "Dagens regler", color: cssVar("--text-3"), dashed: true, values: DIST_YEARS.map((yy) => ({ x: yy, y: gallagher(distVotes(yy), simulate(D.byDistrict[yy], CURRENT)) })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: DIST_YEARS.map((yy) => ({ x: yy, y: gallagher(distVotes(yy), simulate(D.byDistrict[yy], simRules())) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...DIST_YEARS].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "district"; sim.method.value = "dhondt"; sim.thr.value = 5; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderRegions(); renderDistricts(); renderSim(); }
async function main() {
  D = await fetch("data/belgia.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("region", (v) => { state.region = v; renderRegions(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("be-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
