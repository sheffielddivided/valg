// Norgesstudien: henter data, beregner mål og tegner alle figurene.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import {
  simulate, historicRules, groupedResult, nationalResult, listKey,
} from "./valgsystem.js";
import { initKommuner } from "./kommuner.js";

initTheme();
const tip = tooltip();

// ---------------------------------------------------------------------------
// Konstanter
// ---------------------------------------------------------------------------

// Farger i mørk modus der lysmodusfargen blir for mørk mot bakgrunnen.
const DARK_COLORS = {
  R: "#a8323a", NKP: "#8a5a5a", SV: "#e0678a", A: "#f0504a", MDG: "#82b84a", SP: "#2fa863",
  V: "#2bbfb2", KRF: "#f2c230", DLF: "#8fc9b9", H: "#78aeee", FRP: "#4f73c4", PP: "#a99ac9",
  KYST: "#6fb0c9", DEM: "#a08860", KONS: "#7b8ab0", INP: "#a8988a", FL: "#9aa0a6", andre: "#8a8a8a",
};

// Rutekart: (kolonne, rad) som grovt følger Norgeskartet.
const TILES = {
  v20: [5, 0, "Finnm."], v19: [4, 1, "Troms"], v18: [3, 2, "Nordl."], v17: [3, 3, "N-Tr."],
  v16: [2, 4, "S-Tr."], v15: [1, 4, "M&R"], v14: [1, 5, "S&Fj"], v05: [2, 5, "Oppl."],
  v04: [3, 5, "Hedm."], v13: [0, 6, "Bergen"], v12: [1, 6, "Hord."], v06: [2, 6, "Busk."],
  v03: [3, 6, "Oslo"], v02: [4, 6, "Ak."], v11: [1, 7, "Rog."], v08: [2, 7, "Tel."],
  v07: [3, 7, "Vestf."], v01: [4, 7, "Østf."], v10: [1, 8, "V-Ag."], v09: [2, 8, "A-Ag."],
};

const RULE_CHANGES = [
  { year: 1953, text: "Sainte-Laguë, byer og land slått sammen" },
  { year: 1989, text: "8 utjevningsmandater" },
  { year: 2005, text: "19 utjevningsmandater" },
];

const BLOC_PRESETS = {
  klassisk: { names: ["Sosialistisk", "Borgerlig"], L: ["R", "NKP", "SV", "A"], R: ["SP", "V", "KRF", "DLF", "H", "FRP", "FL"] },
  moderne: { names: ["Rødgrønn", "Borgerlig"], L: ["R", "SV", "A", "SP", "MDG"], R: ["V", "KRF", "H", "FRP", "DLF", "FL"] },
};

// ---------------------------------------------------------------------------
// Tilstand
// ---------------------------------------------------------------------------
const state = {
  year: 2025,
  district: "v03",
  dispro: "gallagher",
  strength: "votes",
  distMetric: "weight",
  bonus: new Set(["A", "H", "SP", "FRP", "V"]),
  blocPreset: "klassisk",
  bloc: {},
};

let DATA;
let P; // partier
let A = new Map(); // år -> analyse
let kom = null; // kommunekartet

// ---------------------------------------------------------------------------
// Analyse
// ---------------------------------------------------------------------------
function natVotes(e) {
  const v = {};
  for (const d of e.districts) {
    for (const [code, n] of Object.entries(e.votes[d])) {
      const k = listKey(code, P) ?? "x92";
      v[k] = (v[k] || 0) + n;
    }
  }
  return v;
}

function analyze(e) {
  const all = natVotes(e);
  const votes = { ...all };
  delete votes.FL; // borgerlige felleslister 1981: mandatene står på partiene
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const seats = nationalResult(e, P);
  const forPure = { ...votes };
  delete forPure.x92;
  const pure = highestAverages(forPure, e.seats, { method: "sainte-lague", firstDivisor: 1 });
  let moved = 0;
  for (const k of new Set([...Object.keys(seats), ...Object.keys(pure)])) moved += Math.max(0, (seats[k] || 0) - (pure[k] || 0));
  const wastedVotes = Object.entries(votes).filter(([k]) => !seats[k]).reduce((a, [, n]) => a + n, 0);

  // Stemmevekt per distrikt
  const natRatio = e.seats / e.eligible["0"];
  const weight = {};
  for (const d of e.districts) weight[d] = (e.totalSeats[d] / e.eligible[d]) / natRatio;

  return {
    e, votes, allVotes: all, total, seats, pure,
    gallagher: gallagher(votes, seats),
    moved,
    wasted: (wastedVotes / total) * 100,
    weight,
  };
}

const famIndex = (k) => {
  const i = DATA.familyOrder.indexOf(k);
  return i >= 0 ? i : DATA.familyOrder.length - 1.5; // småpartier like før «andre»
};
const sortKeys = (keys) => [...keys].sort((a, b) => famIndex(a) - famIndex(b));

function info(k) {
  if (DATA.families[k]) return DATA.families[k];
  const code = k.slice(1);
  const name = code === "92" ? "Andre lister" : (P[code]?.name ?? k);
  return { name, short: name, color: DATA.families.andre.color };
}
function color(k) {
  const fam = DATA.families[k] ? k : "andre";
  return isDark() ? DARK_COLORS[fam] : DATA.families[fam].color;
}

/** Slår sammen små partier til «andre» for visning. */
function displayGroups(an, minShare = 0.8) {
  const out = [];
  const other = { key: "andre", votes: 0, seats: 0, pure: 0 };
  for (const k of sortKeys(new Set([...Object.keys(an.votes), ...Object.keys(an.seats)]))) {
    const v = an.votes[k] || 0;
    const s = an.seats[k] || 0;
    const row = { key: k, votes: v, seats: s, pure: an.pure[k] || 0 };
    if (k === "andre" || k.startsWith("x") || (s === 0 && (v / an.total) * 100 < minShare)) {
      if (s > 0 && k.startsWith("x")) { out.push(row); continue; }
      other.votes += v; other.seats += s; other.pure += row.pure;
    } else out.push(row);
  }
  if (other.votes > 0 || other.seats > 0) out.push(other);
  return out;
}

// ---------------------------------------------------------------------------
// Små hjelpere for SVG
// ---------------------------------------------------------------------------
function widthOf(el, fallback = 600) {
  return Math.max(260, Math.floor(el.getBoundingClientRect().width) || fallback);
}
function svgIn(el, w, h) {
  el.innerHTML = "";
  return d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h);
}
function textOn(bg) {
  const c = d3.color(bg);
  if (!c) return "#000";
  const { r, g, b } = c.rgb();
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? "#161616" : "#ffffff";
}
const yearTicks = (years, w) => years.filter((yy) => (w < 520 ? (yy - 1945) % 16 === 0 : yy % 8 === 1 || yy === 2025));
const ttRow = (label, value) => `<div class="tt-row"><span>${label}</span><span>${value}</span></div>`;
const swatch = (k) => `<span class="swatch" style="background:${color(k)}"></span>`;

// ---------------------------------------------------------------------------
// Årvelger
// ---------------------------------------------------------------------------
function buildYearPickers() {
  document.querySelectorAll("[data-picker]").forEach((host) => {
    host.innerHTML = "";
    for (const e of DATA.elections) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = e.year;
      b.setAttribute("role", "tab");
      b.dataset.year = e.year;
      b.addEventListener("click", () => setYear(e.year));
      b.addEventListener("keydown", (ev) => {
        const i = DATA.elections.findIndex((x) => x.year === state.year);
        if (ev.key === "ArrowRight" && i < DATA.elections.length - 1) { setYear(DATA.elections[i + 1].year); host.querySelector(`[data-year="${state.year}"]`).focus(); }
        if (ev.key === "ArrowLeft" && i > 0) { setYear(DATA.elections[i - 1].year); host.querySelector(`[data-year="${state.year}"]`).focus(); }
      });
      host.appendChild(b);
    }
  });
}
function syncYearPickers() {
  document.querySelectorAll("[data-picker] button").forEach((b) => {
    const on = +b.dataset.year === state.year;
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll("[data-picker]").forEach((host) => {
    const b = host.querySelector(`[data-year="${state.year}"]`);
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  });
}
function setYear(y) {
  state.year = y;
  const e = A.get(y).e;
  if (!e.districts.includes(state.district)) state.district = "v12";
  syncYearPickers();
  renderYear();
  renderDistricts();
  kom?.update();
}

// ---------------------------------------------------------------------------
// Segmenterte knapper
// ---------------------------------------------------------------------------
function bindSeg(name, onChange) {
  const host = document.querySelector(`[data-seg="${name}"]`);
  host.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    host.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    onChange(b.dataset.v);
  });
}

// ---------------------------------------------------------------------------
// KPI-fliser
// ---------------------------------------------------------------------------
function kpi(label, value, sub = "") {
  return `<div class="kpi"><div class="k-label">${label}</div><div class="k-value">${value}</div><div class="k-sub">${sub}</div></div>`;
}

function renderHeroKpis() {
  const list = [...A.values()];
  const modern = list.filter((a) => a.e.year >= 2005);
  const avgModern = d3.mean(modern, (a) => a.gallagher);
  const worst = d3.greatest(list, (a) => a.gallagher);
  const last = A.get(2025);
  const fin = d3.greatest(list.filter((a) => a.e.districtResultComplete), (a) => a.weight.v20);
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks, snitt 2005–2025", fmt.dec1(avgModern), "0 = mandatene speiler stemmene perfekt"),
    kpi("Mest skjeve valg", worst.e.year, `Gallagher ${fmt.dec1(worst.gallagher)} med d'Hondt-metoden`),
    kpi("Omfordelte mandater i 2025", `${last.moved} av ${last.e.seats}`, "i forhold til ren proporsjonal fordeling"),
    kpi("Høyeste stemmevekt", `${fmt.dec1(fin.weight.v20)}×`, `Finnmark i ${fin.e.year}, mot landsgjennomsnittet`),
  ].join("");
}

// ---------------------------------------------------------------------------
// Seksjon: ett valg
// ---------------------------------------------------------------------------
function rulesText(e) {
  const r = e.rules;
  const m = r.method === "dhondt" ? "d'Hondts metode" : "modifisert Sainte-Laguë (1,4)";
  const lev = r.levelling ? `${r.levelling} utjevningsmandater med ${fmt.dec1(r.threshold * 100).replace(",0", "")} % sperregrense` : "ingen utjevningsmandater";
  return `${e.seats} mandater · ${e.districts.length} valgdistrikter${e.year <= 1949 ? " (+ egne bydistrikter)" : ""} · ${m} · ${lev}.`;
}

function renderYear() {
  const an = A.get(state.year);
  const e = an.e;
  document.getElementById("rules-note").textContent = `Regler i ${e.year}: ${rulesText(e)}`;
  const largest = sortKeys(Object.keys(an.votes)).reduce((a, k) => (an.votes[k] > (an.votes[a] || 0) ? k : a), "A");
  const lv = (an.votes[largest] / an.total) * 100;
  const ls = (an.seats[largest] / e.seats) * 100;
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(an.gallagher), an.gallagher < 3 ? "lav skjevhet" : an.gallagher < 5 ? "moderat skjevhet" : "høy skjevhet"),
    kpi("Omfordelte mandater", `${an.moved}`, `av ${e.seats} sammenlignet med ren proporsjonalitet`),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(lv)} → ${fmt.dec1(ls)} %`, "stemmeandel → mandatandel"),
    kpi("Valgdeltakelse", fmt.pct(e.turnout["0"]), `${fmt.dec1(an.wasted)} % stemte på partier uten mandat`),
  ].join("");
  renderHemis(an);
  renderBars(an);
  renderYearTable(an);
}

function hemicycleLayout(n) {
  const rows = Math.max(3, Math.round(Math.sqrt(n / 3.2)));
  const r0 = 0.38;
  const radii = d3.range(rows).map((i) => r0 + ((1 - r0) * i) / (rows - 1));
  const totalLen = d3.sum(radii, (r) => Math.PI * r);
  let perRow = radii.map((r) => Math.max(1, Math.round((Math.PI * r / totalLen) * n)));
  let diff = n - d3.sum(perRow);
  for (let i = rows - 1; diff !== 0; i = (i - 1 + rows) % rows) { perRow[i] += Math.sign(diff); diff -= Math.sign(diff); }
  const pts = [];
  radii.forEach((r, i) => {
    const m = perRow[i];
    for (let j = 0; j < m; j++) {
      const a = m === 1 ? Math.PI / 2 : Math.PI - (Math.PI * j) / (m - 1);
      pts.push({ x: r * Math.cos(a), y: r * Math.sin(a), a, r });
    }
  });
  pts.sort((p, q) => q.a - p.a || p.r - q.r);
  const spacing = totalLen / n;
  return { pts, dot: spacing * 0.42 };
}

function drawHemicycle(el, seatsByKey, n, caption) {
  const w = widthOf(el, 280);
  const h = w / 2 + 6;
  el.innerHTML = "";
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`);
  const { pts, dot } = hemicycleLayout(n);
  const R = w / 2 - 4;
  const seq = [];
  for (const k of sortKeys(Object.keys(seatsByKey))) for (let i = 0; i < seatsByKey[k]; i++) seq.push(k);
  svg.append("g").attr("transform", `translate(${w / 2},${h - 3})`)
    .selectAll("circle").data(pts).join("circle")
    .attr("cx", (p) => p.x * R).attr("cy", (p) => -p.y * R).attr("r", dot * R)
    .attr("fill", (_, i) => color(seq[i]))
    .on("pointerenter pointermove", (ev, p) => {
      const k = seq[pts.indexOf(p)];
      tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)}</div>${ttRow("Mandater", seatsByKey[k])}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  svg.append("text").attr("x", w / 2).attr("y", h - 8).attr("text-anchor", "middle").attr("class", "label-strong")
    .style("font-size", "20px").text(n);
  const cap = document.createElement("div");
  cap.className = "hemi-cap";
  cap.textContent = caption;
  el.appendChild(cap);
}

function renderHemis(an) {
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  drawHemicycle(document.getElementById("hemi-a"), an.seats, an.e.seats, "Faktisk");
  drawHemicycle(document.getElementById("hemi-b"), an.pure, an.e.seats, "Rent proporsjonalt");
  const keys = sortKeys(new Set([...Object.keys(an.seats), ...Object.keys(an.pure)]))
    .filter((k) => (an.seats[k] || 0) + (an.pure[k] || 0) > 0);
  document.getElementById("hemi-legend").innerHTML = keys
    .map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)} ${an.seats[k] || 0} / ${an.pure[k] || 0}</span>`).join("")
    + '<span class="muted">(faktisk / rent proporsjonalt)</span>';
}

function renderBars(an) {
  const el = document.getElementById("bars");
  const rows = displayGroups(an);
  const w = widthOf(el);
  const rowH = 30;
  const m = { l: 56, r: 74, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const maxV = d3.max(rows, (r) => Math.max(r.votes / an.total, r.seats / an.e.seats)) * 100;
  const x = d3.scaleLinear().domain([0, Math.max(10, Math.ceil(maxV / 10) * 10)]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label")
    .text((r) => (r.key === "andre" ? "Andre" : info(r.key).short));
  const bar = (sel, val, y, hgt, op) => sel.append("path")
    .attr("d", (r) => roundedBar(x(0), m.t ? y : y, Math.max(0, x(val(r)) - x(0)), hgt))
    .attr("fill", (r) => color(r.key)).attr("opacity", op);
  bar(g, (r) => (r.votes / an.total) * 100, 5, 9, 0.42);
  bar(g, (r) => (r.seats / an.e.seats) * 100, 16, 9, 1);
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => { const d = r.seats - r.pure; return d === 0 ? "±0" : fmt.signed(d); })
    .attr("fill", (r) => (r.seats - r.pure > 0 ? cssVar("--good") : r.seats - r.pure < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("x", 0).attr("y", 0).attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => {
      tip.show(`<div class="tt-title">${swatch(r.key)}${escapeHtml(r.key === "andre" ? "Andre partier" : info(r.key).name)}</div>
        ${ttRow("Stemmer", `${fmt.int(r.votes)} (${fmt.pct((r.votes / an.total) * 100)})`)}
        ${ttRow("Mandater", `${r.seats} (${fmt.pct((r.seats / an.e.seats) * 100)})`)}
        ${ttRow("Rent proporsjonalt", r.pure)}`, ev);
    })
    .on("pointerleave", () => tip.hide());
}

function roundedBar(x, y, w, h) {
  const r = Math.min(4, w / 2, h / 2);
  if (w <= 0) return "";
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

function renderYearTable(an) {
  const rows = sortKeys(new Set([...Object.keys(an.votes), ...Object.keys(an.seats)]))
    .map((k) => ({ k, v: an.votes[k] || 0, s: an.seats[k] || 0, p: an.pure[k] || 0 }))
    .sort((a, b) => b.s - a.s || b.v - a.v);
  const body = rows.map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1((r.v / an.total) * 100)}</td>
    <td>${r.s}</td><td>${fmt.dec1((r.s / an.e.seats) * 100)}</td><td>${r.p}</td><td class="${r.s - r.p > 0 ? "pos" : r.s - r.p < 0 ? "neg" : ""}">${r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)}</td></tr>`).join("");
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer</th><th>%</th><th>Mandater</th><th>%</th><th>Rent prop.</th><th>Diff.</th></tr></thead>
    <tbody>${body}<tr class="total"><td>Sum</td><td>${fmt.int(an.total)}</td><td>100</td><td>${an.e.seats}</td><td>100</td><td>${an.e.seats}</td><td></td></tr></tbody></table>
    ${an.e.year === 1981 ? '<p class="small muted">Borgerlige felleslister (87 163 stemmer) er holdt utenfor. Mandatene deres står på partiene.</p>' : ""}`;
}

// ---------------------------------------------------------------------------
// Generell linjefigur med krysshår
// ---------------------------------------------------------------------------
function lineChart(el, { series, yFormat = (d) => d, yDomain, height = 300, annotations = [], zero = false, onClick, yTitle = "" }) {
  const w = widthOf(el);
  const h = height;
  const m = { l: 44, r: 16, t: annotations.length ? 30 : 10, b: 26 };
  const svg = svgIn(el, w, h);
  const years = DATA.elections.map((e) => e.year);
  const x = d3.scaleLinear().domain(d3.extent(years)).range([m.l, w - m.r]);
  const allY = series.flatMap((s) => s.values.map((v) => v.y)).filter((v) => v != null);
  const dom = yDomain ? [yDomain[0] ?? Math.min(0, d3.min(allY)), yDomain[1] ?? d3.max(allY)] : [Math.min(0, d3.min(allY)), d3.max(allY)];
  const y = d3.scaleLinear().domain(dom).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(yFormat)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(yearTicks(years, w)).tickFormat(d3.format("d")));
  if (yTitle) svg.append("text").attr("class", "annot").attr("x", m.l).attr("y", m.t - 16).text(yTitle);
  if (zero) svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", cssVar("--text-3"));
  const an = svg.append("g").attr("class", "annot");
  for (const a of annotations) {
    const ax = x(a.year - 2);
    an.append("line").attr("x1", ax).attr("x2", ax).attr("y1", m.t - 4).attr("y2", h - m.b);
    if (w > 520) an.append("text").attr("x", ax + 4).attr("y", m.t - 8).text(a.text);
  }
  const line = d3.line().defined((v) => v.y != null).x((v) => x(v.x)).y((v) => y(v.y));
  for (const s of series) {
    svg.append("path").attr("d", line(s.values)).attr("fill", "none").attr("stroke", s.color)
      .attr("stroke-width", s.width ?? 2).attr("stroke-dasharray", s.dashed ? "5 4" : null).attr("opacity", s.opacity ?? 1)
      .attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
    if (s.dots !== false) {
      svg.append("g").selectAll("circle").data(s.values.filter((v) => v.y != null)).join("circle")
        .attr("cx", (v) => x(v.x)).attr("cy", (v) => y(v.y)).attr("r", 4)
        .attr("fill", s.color).attr("stroke", cssVar("--surface")).attr("stroke-width", 2).attr("opacity", s.opacity ?? 1);
    }
  }
  // Direkte etiketter ved siste punkt for inntil fire serier.
  const labelled = series.filter((s) => s.label);
  if (labelled.length && labelled.length <= 4 && w > 480) {
    m.r = 16;
  }
  // Krysshår
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b)
    .attr("fill", "transparent").style("cursor", onClick ? "pointer" : null)
    .on("pointermove", (ev) => {
      const [px] = d3.pointer(ev);
      const yr = years.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a));
      hl.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 1);
      const rows = series.filter((s) => !s.noTip).map((s) => {
        const v = s.values.find((q) => q.x === yr);
        return v && v.y != null ? ttRow(`<span class="swatch" style="background:${s.color}"></span>${escapeHtml(s.name)}`, yFormat(v.y, true)) : "";
      }).join("");
      tip.show(`<div class="tt-title">${yr}</div>${rows}${onClick ? '<div class="small muted">Klikk for å se valget</div>' : ""}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); })
    .on("click", (ev) => {
      if (!onClick) return;
      const [px] = d3.pointer(ev);
      onClick(years.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)));
    });
}

// ---------------------------------------------------------------------------
// Seksjon: over tid
// ---------------------------------------------------------------------------
const DISPRO = {
  gallagher: { title: "Gallagher-indeksen", desc: "Lavere er mer proporsjonalt. Indeksen veier store avvik tyngre enn mange små.", get: (a) => a.gallagher, f: (d) => fmt.dec1(d) },
  moved: { title: "Omfordelte mandater", desc: "Antall mandater som havnet hos et annet parti enn ved ren proporsjonal fordeling (Sainte-Laguë, hele landet som én krets, ingen sperregrense).", get: (a) => a.moved, f: (d) => fmt.int(d) },
  wasted: { title: "Stemmer uten uttelling", desc: "Andelen av stemmene som gikk til partier som ikke fikk noe mandat.", get: (a) => a.wasted, f: (d) => `${fmt.dec1(d)} %` },
};

function renderDispro() {
  const cfg = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = cfg.title;
  document.getElementById("dispro-desc").textContent = cfg.desc;
  const vals = [...A.values()].map((a) => ({ x: a.e.year, y: cfg.get(a) }));
  lineChart(document.getElementById("dispro-chart"), {
    series: [{ name: cfg.title, color: cssVar("--accent"), values: vals }],
    yFormat: cfg.f, yDomain: [0, d3.max(vals, (v) => v.y) * 1.1], annotations: RULE_CHANGES,
    onClick: (yr) => { setYear(yr); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}

const BONUS_FAMS = ["R", "NKP", "SV", "A", "MDG", "SP", "V", "KRF", "H", "FRP"];
function renderBonusChips() {
  const host = document.getElementById("bonus-chips");
  host.innerHTML = BONUS_FAMS.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${state.bonus.has(k)}">${swatch(k)}${info(k).short}</button>`).join("");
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
  const series = BONUS_FAMS.filter((k) => state.bonus.has(k)).map((k) => ({
    name: info(k).short, color: color(k),
    values: [...A.values()].map((a) => {
      const v = a.votes[k] || 0;
      return { x: a.e.year, y: v > 0 ? ((a.seats[k] || 0) / a.e.seats - v / a.total) * 100 : null };
    }),
  }));
  lineChart(document.getElementById("bonus-chart"), {
    series, zero: true, height: 320,
    yFormat: (d, tt) => (tt ? `${fmt.pp(d)} pp` : `${d > 0 ? "+" : ""}${fmt.int(d)}`),
  });
}

const STRENGTH_FAMS = ["R", "NKP", "SV", "A", "MDG", "SP", "V", "KRF", "DLF", "H", "FRP"];
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const rows = [...A.values()].map((a) => {
    const src = useSeats ? a.seats : a.votes;
    const tot = useSeats ? a.e.seats : a.total;
    const o = { year: a.e.year };
    let rest = 100;
    for (const k of STRENGTH_FAMS) { o[k] = ((src[k] || 0) / tot) * 100; rest -= o[k]; }
    o.andre = Math.max(0, rest);
    return o;
  });
  const keys = [...STRENGTH_FAMS, "andre"];
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 46 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain(d3.extent(rows, (r) => r.year)).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  const area = d3.area().x((d) => x(d.data.year)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX);
  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", area).attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(yearTicks(rows.map((r) => r.year), w)).tickFormat(d3.format("d")));
  // Direkte etiketter til høyre for de største lagene i 2025.
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] }))
      .filter((s) => s.size > 2.5).sort((a, b) => b.pos - a.pos);
    // Skyv etiketter fra hverandre (minst 13 px).
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label")
      .attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => (s.k === "andre" ? "Andre" : info(s.k).short));
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const [px] = d3.pointer(ev);
      const r = rows.reduce((a, b) => (Math.abs(x(b.year) - px) < Math.abs(x(a.year) - px) ? b : a));
      hl.attr("x1", x(r.year)).attr("x2", x(r.year)).style("opacity", 1);
      const lines = [...keys].reverse().filter((k) => r[k] >= 0.5)
        .map((k) => ttRow(`${swatch(k)}${k === "andre" ? "Andre" : info(k).short}`, fmt.pct(r[k]))).join("");
      tip.show(`<div class="tt-title">${r.year} · ${useSeats ? "mandater" : "stemmer"}</div>${lines}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys
    .map((k) => `<span>${swatch(k)}${k === "andre" ? "Andre" : escapeHtml(info(k).short)}</span>`).join("");
}

// ---------------------------------------------------------------------------
// Seksjon: distrikter
// ---------------------------------------------------------------------------
function divergingColor(v) {
  const neutral = isDark() ? "#383838" : "#efefef";
  const blue = isDark() ? "#519ced" : "#1b64be";
  const red = isDark() ? "#eb6263" : "#c8382f";
  const t = Math.max(-1, Math.min(1, Math.log2(v))); // 0,5 → −1, 2 → +1
  return t >= 0 ? d3.interpolateRgb(neutral, blue)(t) : d3.interpolateRgb(neutral, red)(-t);
}
function seqColor(t) {
  return isDark() ? d3.interpolateRgb("#1d2a3a", "#84b9f3")(t) : d3.interpolateRgb("#cce3fd", "#0f4a96")(t);
}

function districtLargest(e, d) {
  const g = {};
  for (const [code, n] of Object.entries(e.votes[d])) {
    const k = listKey(code, P) ?? "x92";
    g[k] = (g[k] || 0) + n;
  }
  return Object.entries(g).sort((a, b) => b[1] - a[1])[0][0];
}

function renderDistricts() {
  const an = A.get(state.year);
  const e = an.e;
  const el = document.getElementById("tilemap");
  const cell = 64;
  const gap = 4;
  const cols = 6;
  const rowsN = 9;
  const w = cols * cell;
  const h = rowsN * cell;
  el.innerHTML = "";
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "group").attr("aria-label", "Valgdistrikter");
  const turnoutExt = d3.extent(e.districts, (d) => e.turnout[d]);
  const fill = (d) => {
    if (state.distMetric === "weight") return divergingColor(an.weight[d]);
    if (state.distMetric === "largest") return color(districtLargest(e, d));
    const t = (e.turnout[d] - turnoutExt[0]) / (turnoutExt[1] - turnoutExt[0] || 1);
    return seqColor(t);
  };
  const value = (d) => {
    if (state.distMetric === "weight") return `${fmt.dec2(an.weight[d])}×`;
    if (state.distMetric === "largest") return info(districtLargest(e, d)).short;
    return `${fmt.dec1(e.turnout[d])}`;
  };
  const g = svg.selectAll("g").data(e.districts).join("g")
    .attr("class", (d) => `tile${d === state.district ? " selected" : ""}`)
    .attr("transform", (d) => `translate(${TILES[d][0] * cell},${TILES[d][1] * cell})`)
    .attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", (d) => `${DATA.districts[d]}: ${value(d)}`)
    .on("click", (_, d) => { state.district = d; renderDistricts(); })
    .on("keydown", (ev, d) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); state.district = d; renderDistricts(); } })
    .on("pointerenter pointermove", (ev, d) => {
      tip.show(`<div class="tt-title">${escapeHtml(DATA.districts[d])}</div>
        ${ttRow("Mandater", `${e.totalSeats[d]}${e.levellingByDistrict?.[d] ? ` (${e.levellingByDistrict[d]} utjevning)` : ""}`)}
        ${ttRow("Stemmeberettigede", fmt.int(e.eligible[d]))}
        ${ttRow("Stemmevekt", `${fmt.dec2(an.weight[d])}×`)}
        ${ttRow("Valgdeltakelse", fmt.pct(e.turnout[d]))}
        ${ttRow("Største parti", info(districtLargest(e, d)).short)}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  g.append("rect").attr("x", gap / 2).attr("y", gap / 2).attr("width", cell - gap).attr("height", cell - gap).attr("rx", 7)
    .attr("fill", fill);
  g.append("text").attr("x", cell / 2).attr("y", cell / 2 - 3).attr("text-anchor", "middle").style("font-size", "11.5px")
    .attr("fill", (d) => textOn(fill(d))).text((d) => TILES[d][2]);
  g.append("text").attr("x", cell / 2).attr("y", cell / 2 + 13).attr("text-anchor", "middle").style("font-size", "12.5px").style("font-weight", 600)
    .attr("fill", (d) => textOn(fill(d))).text(value);

  // Forklaring
  const lg = document.getElementById("tile-legend");
  if (state.distMetric === "weight") {
    const stops = d3.range(-1, 1.01, 0.1).map((t) => divergingColor(2 ** t)).join(",");
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${stops})"></div><div class="grad-labels"><span>0,5× (svakere)</span><span>1×</span><span>2× (sterkere)</span></div>`;
  } else if (state.distMetric === "turnout") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${seqColor(0)},${seqColor(1)})"></div><div class="grad-labels"><span>${fmt.pct(turnoutExt[0])}</span><span>${fmt.pct(turnoutExt[1])}</span></div>`;
  } else {
    const ks = sortKeys(new Set(e.districts.map((d) => districtLargest(e, d))));
    lg.innerHTML = `<div class="legend-row">${ks.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("")}</div>`;
  }
  if (!e.districtResultComplete) {
    lg.insertAdjacentHTML("beforeend", '<p class="small muted">1945 og 1949: Byene var egne valgdistrikter. Mandattallene her er en tilnærming (1953-fordelingen).</p>');
  }
  renderDistrictDetail();
}

function renderDistrictDetail() {
  const an = A.get(state.year);
  const e = an.e;
  const d = state.district;
  const votes = {};
  for (const [code, n] of Object.entries(e.votes[d])) {
    const k = listKey(code, P) ?? "x92";
    votes[k] = (votes[k] || 0) + n;
  }
  const result = groupedResult(e, P)[d];
  const tot = Object.values(votes).reduce((a, b) => a + b, 0);
  document.getElementById("dist-name").textContent = `${DATA.districts[d].replace(" - Finnmárku", "")} ${e.year}`;
  const lev = e.levellingByDistrict?.[d];
  document.getElementById("dist-sub").textContent = `${e.totalSeats[d]} mandater${lev ? ` (${lev} utjevningsmandat)` : ""} · ${fmt.int(e.eligible[d])} stemmeberettigede · stemmevekt ${fmt.dec2(an.weight[d])}×`;

  const rows = sortKeys(Object.keys(votes)).map((k) => ({ k, v: votes[k], s: e.districtResultComplete ? (result[k] || 0) : null }))
    .filter((r) => r.v / tot >= 0.01 || r.s);
  const el = document.getElementById("dist-bars");
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: 50, r: 112, t: 2, b: 4 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.v / tot) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 5, x((r.v / tot) * 100) - x(0), 14)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", (r) => x((r.v / tot) * 100) + 6).attr("y", 16).attr("class", "label tabular")
    .text((r) => `${fmt.dec1((r.v / tot) * 100)} %${r.s ? ` · ${r.s} mand.` : ""}`);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.int(r.v))}${ttRow("Mandater", r.s ?? "ukjent")}`, ev))
    .on("pointerleave", () => tip.hide());

  // Stemmevekt over tid: valgt distrikt uthevet, de andre svakt.
  const series = Object.keys(DATA.districts).filter((dd) => dd !== d).map((dd) => ({
    name: DATA.districts[dd], color: cssVar("--text-3"), opacity: 0.22, width: 1, dots: false, noTip: true,
    values: [...A.values()].map((a) => ({ x: a.e.year, y: a.weight[dd] ?? null })),
  }));
  series.push({
    name: DATA.districts[d], color: cssVar("--accent"),
    values: [...A.values()].map((a) => ({ x: a.e.year, y: a.weight[d] ?? null })),
  });
  lineChart(document.getElementById("dist-weight-chart"), {
    series, height: 220, yFormat: (v) => `${fmt.dec1(v)}×`, yDomain: [0.4, 2.2],
  });
}

// ---------------------------------------------------------------------------
// Seksjon: blokker
// ---------------------------------------------------------------------------
const BLOC_FAMS = ["R", "NKP", "SV", "A", "MDG", "SP", "V", "KRF", "DLF", "H", "FRP"];
function applyBlocPreset(name) {
  const p = BLOC_PRESETS[name];
  state.blocPreset = name;
  state.bloc = {};
  for (const k of p.L) state.bloc[k] = "L";
  for (const k of p.R) state.bloc[k] = "R";
}
function blocNames() { return BLOC_PRESETS[state.blocPreset].names; }

function renderBlocChips() {
  const [nl, nr] = blocNames();
  const host = document.getElementById("bloc-chips");
  host.innerHTML = BLOC_FAMS.map((k) => {
    const side = state.bloc[k];
    const label = side === "L" ? nl : side === "R" ? nr : "Utenfor";
    return `<button type="button" class="chip" data-k="${k}" aria-pressed="${!!side}" title="Klikk for å flytte">${swatch(k)}${info(k).short} <span class="side">${label}</span></button>`;
  }).join("");
  host.onclick = (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    const k = b.dataset.k;
    state.bloc[k] = state.bloc[k] === "L" ? "R" : state.bloc[k] === "R" ? undefined : "L";
    renderBlocChips();
    renderBlocs();
  };
}

function blocColors() {
  return isDark() ? { L: "#f0504a", R: "#78aeee" } : { L: "#d42a2a", R: "#2a64b8" };
}

function renderBlocs() {
  const [nl, nr] = blocNames();
  const C = blocColors();
  const rows = [...A.values()].map((a) => {
    const sum = (src, side) => Object.entries(src).filter(([k]) => state.bloc[k] === side).reduce((s, [, n]) => s + n, 0);
    const votes = { L: (sum(a.allVotes, "L") / (a.total + (a.allVotes.FL || 0))) * 100, R: (sum(a.allVotes, "R") / (a.total + (a.allVotes.FL || 0))) * 100 };
    const seats = { L: (sum(a.seats, "L") / a.e.seats) * 100, R: (sum(a.seats, "R") / a.e.seats) * 100 };
    const seatsN = { L: sum(a.seats, "L"), R: sum(a.seats, "R") };
    const voteWinner = votes.L > votes.R ? "L" : "R";
    const seatWinner = seatsN.L > seatsN.R ? "L" : seatsN.R > seatsN.L ? "R" : null;
    return { year: a.e.year, votes, seats, seatsN, total: a.e.seats, flip: seatWinner && seatWinner !== voteWinner };
  });
  const el = document.getElementById("bloc-chart");
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: 12, t: 24, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(rows.map((r) => r.year)).range([m.l, w - m.r]).padding(0.2);
  const lo = Math.min(25, d3.min(rows, (r) => Math.min(r.votes.L, r.votes.R, r.seats.L, r.seats.R)));
  const hi = Math.max(75, d3.max(rows, (r) => Math.max(r.votes.L, r.votes.R, r.seats.L, r.seats.R)));
  const y = d3.scaleLinear().domain([Math.floor(lo / 5) * 5, Math.ceil(hi / 5) * 5]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(rows.map((r) => r.year).filter((_, i) => w > 640 || i % (w < 420 ? 4 : 2) === 0)).tickFormat(d3.format("d")));
  // Markér «feil vinner»
  svg.append("g").selectAll("rect").data(rows.filter((r) => r.flip)).join("rect")
    .attr("x", (r) => x(r.year) - x.step() * x.padding() / 2).attr("width", x.step()).attr("y", m.t).attr("height", h - m.t - m.b)
    .attr("fill", cssVar("--warn")).attr("opacity", 0.12);
  svg.append("g").selectAll("text").data(rows.filter((r) => r.flip)).join("text").attr("class", "annot")
    .attr("x", (r) => x(r.year) + x.bandwidth() / 2).attr("y", m.t - 8).attr("text-anchor", "middle").text("!");
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.year)},0)`);
  for (const [side, off] of [["L", 0.32], ["R", 0.68]]) {
    const cx = x.bandwidth() * off;
    g.append("line").attr("x1", cx).attr("x2", cx).attr("y1", (r) => y(r.votes[side])).attr("y2", (r) => y(r.seats[side]))
      .attr("stroke", C[side]).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.votes[side])).attr("r", 4.5)
      .attr("fill", cssVar("--surface")).attr("stroke", C[side]).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.seats[side])).attr("r", 4.5)
      .attr("fill", C[side]).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  }
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => {
      tip.show(`<div class="tt-title">${r.year}</div>
        ${ttRow(`<span class="swatch" style="background:${C.L}"></span>${nl}`, `${fmt.pct(r.votes.L)} → ${r.seatsN.L} mand.`)}
        ${ttRow(`<span class="swatch" style="background:${C.R}"></span>${nr}`, `${fmt.pct(r.votes.R)} → ${r.seatsN.R} mand.`)}
        ${ttRow("Flertall", Math.floor(r.total / 2) + 1)}
        ${r.flip ? '<div style="margin-top:4px">Blokken med flest stemmer fikk færrest mandater.</div>' : ""}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  const flips = rows.filter((r) => r.flip);
  document.getElementById("bloc-summary").innerHTML = `<span class="legend-row" style="display:inline-flex;margin:0 0 6px">
      <span><span class="swatch" style="background:${C.L}"></span>${nl}</span><span><span class="swatch" style="background:${C.R}"></span>${nr}</span>
      <span>○ stemmeandel</span><span>● mandatandel</span></span><br>` +
    (flips.length
      ? `Med denne inndelingen fikk blokken med flest stemmer færrest mandater i <strong>${flips.map((r) => r.year).join(", ")}</strong>.`
      : "Med denne inndelingen fikk blokken med flest stemmer også flest mandater i alle valgene.");
}

// ---------------------------------------------------------------------------
// Seksjon: simulator
// ---------------------------------------------------------------------------
const simEls = {};
function simRules(e) {
  const method = simEls.method.value;
  const districts = simEls.districts.value;
  return {
    method: method === "dhondt" ? "dhondt" : "sainte-lague",
    firstDivisor: method === "msl" ? 1.4 : 1,
    threshold: +simEls.thr.value / 100,
    levelling: districts === "nasjonal" ? 0 : +simEls.lev.value,
    levellingCap: undefined,
    levellingFirstDivisor: e.year >= 2005 ? 1 : 1.4,
    apportionment: districts === "velgere" ? "velgere" : "historisk",
    national: districts === "nasjonal",
  };
}
function setSimToHistoric() {
  const e = A.get(+simEls.year.value).e;
  simEls.method.value = e.rules.method === "dhondt" ? "dhondt" : "msl";
  simEls.districts.value = "historisk";
  simEls.lev.value = e.rules.levelling;
  simEls.thr.value = e.rules.threshold * 100;
}
function isHistoricSetting(e) {
  return simEls.districts.value === "historisk"
    && simEls.method.value === (e.rules.method === "dhondt" ? "dhondt" : "msl")
    && +simEls.lev.value === e.rules.levelling
    && +simEls.thr.value === e.rules.threshold * 100;
}
function runSim(e) {
  const rules = isHistoricSetting(e) ? historicRules(e) : simRules(e);
  const res = simulate(e, P, rules).national;
  // Felleslister 1981 føres ikke som eget parti i mandatene.
  delete res.FL;
  return res;
}

function renderSim() {
  const e = A.get(+simEls.year.value).e;
  const an = A.get(e.year);
  simEls.levOut.textContent = simEls.lev.value;
  simEls.thrOut.textContent = `${fmt.dec1(+simEls.thr.value)} %`;
  const nat = simEls.districts.value === "nasjonal";
  simEls.lev.disabled = nat;
  simEls.hint.textContent = nat
    ? "Med én landsdekkende krets gjelder sperregrensen alle mandater."
    : "Sperregrensen gjelder bare utjevningsmandatene. Partier under grensen kan fortsatt vinne distriktsmandater, som i dag.";

  const sim = runSim(e);
  const keys = sortKeys(new Set([...Object.keys(an.seats), ...Object.keys(sim), ...Object.keys(an.votes).filter((k) => an.votes[k] / an.total > 0.01)]));
  const simTotal = d3.sum(Object.values(sim));
  const g = gallagher(an.votes, sim);
  const moved = d3.sum(keys, (k) => Math.max(0, (sim[k] || 0) - (an.seats[k] || 0)));
  simEls.kpis.innerHTML = [
    kpi("Gallagher, simulert", fmt.dec1(g), `faktisk: ${fmt.dec1(an.gallagher)}`),
    kpi("Mandater som bytter parti", moved, `av ${simTotal} mot faktisk resultat`),
    kpi("Største parti", `${fmt.dec1(((d3.max(keys, (k) => sim[k] || 0)) / simTotal) * 100)} %`, "av mandatene i simuleringen"),
  ].join("");
  const body = keys.map((k) => {
    const s = sim[k] || 0;
    const a = an.seats[k] || 0;
    const d = s - a;
    return `<tr><td>${swatch(k)}${escapeHtml(info(k).short === info(k).name ? info(k).name : `${info(k).short} – ${info(k).name}`)}</td>
      <td>${fmt.dec1(((an.votes[k] || 0) / an.total) * 100)}</td><td>${a}</td><td><strong>${s}</strong></td>
      <td class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d === 0 ? "±0" : fmt.signed(d)}</td><td>${an.pure[k] || 0}</td></tr>`;
  }).join("");
  simEls.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Endring</th><th>Rent prop.</th></tr></thead><tbody>${body}</tbody></table>`;
  renderSimAll();
}

function renderSimAll() {
  const actual = [...A.values()].map((a) => ({ x: a.e.year, y: a.gallagher }));
  const simulated = [...A.values()].map((a) => {
    const res = simulate(a.e, P, simRules(a.e)).national;
    delete res.FL;
    return { x: a.e.year, y: gallagher(a.votes, res) };
  });
  lineChart(document.getElementById("sim-all-chart"), {
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: actual },
      { name: "Simulert", color: cssVar("--accent"), values: simulated },
    ],
    height: 260, yFormat: (d) => fmt.dec1(d), yDomain: [0, Math.max(10, d3.max([...actual, ...simulated], (v) => v.y) * 1.1)],
  });
}

function initSim() {
  Object.assign(simEls, {
    year: document.getElementById("sim-year"), method: document.getElementById("sim-method"),
    districts: document.getElementById("sim-districts"), lev: document.getElementById("sim-lev"),
    thr: document.getElementById("sim-thr"), levOut: document.getElementById("sim-lev-out"),
    thrOut: document.getElementById("sim-thr-out"), hint: document.getElementById("sim-hint"),
    kpis: document.getElementById("sim-kpis"), table: document.getElementById("sim-table"),
  });
  simEls.year.innerHTML = [...DATA.elections].reverse().map((e) => `<option value="${e.year}">${e.year}</option>`).join("");
  simEls.year.value = "2025";
  setSimToHistoric();
  for (const k of ["method", "districts", "lev", "thr"]) simEls[k].addEventListener("input", renderSim);
  simEls.year.addEventListener("change", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { setSimToHistoric(); renderSim(); });
  renderSim();
}

// ---------------------------------------------------------------------------
// Validering (metodedelen)
// ---------------------------------------------------------------------------
function renderValidation() {
  const rows = DATA.elections.map((e) => {
    const sim = simulate(e, P, historicRules(e));
    const nat = nationalResult(e, P);
    delete sim.national.FL;
    const keys = new Set([...Object.keys(nat), ...Object.keys(sim.national)]);
    const natMiss = d3.sum([...keys], (k) => Math.max(0, (nat[k] || 0) - (sim.national[k] || 0)));
    let distMiss = null;
    if (e.districtResultComplete) {
      const act = groupedResult(e, P);
      distMiss = 0;
      for (const d of e.districts) {
        const ks = new Set([...Object.keys(act[d]), ...Object.keys(sim.byDistrict[d])]);
        for (const k of ks) distMiss += Math.abs((act[d][k] || 0) - (sim.byDistrict[d][k] || 0));
      }
      distMiss /= 2;
    }
    return `<tr><td>${e.year}</td><td>${natMiss}</td><td>${distMiss ?? "–"}</td></tr>`;
  }).join("");
  document.getElementById("validation-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Avvik nasjonalt (mandater)</th><th>Avvik summert over distrikter</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------------------------------------------------------------------------
// Oppstart
// ---------------------------------------------------------------------------
function renderAll() {
  renderHeroKpis();
  renderYear();
  renderDispro();
  renderBonus();
  renderStrength();
  renderDistricts();
  renderBlocs();
  renderSimAll();
}

async function main() {
  DATA = await fetch("data/norge.json").then((r) => r.json());
  P = DATA.parties;
  for (const e of DATA.elections) A.set(e.year, analyze(e));
  buildYearPickers();
  syncYearPickers();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("distmetric", (v) => { state.distMetric = v; renderDistricts(); });
  bindSeg("blocpreset", (v) => { applyBlocPreset(v); renderBlocChips(); renderBlocs(); });
  applyBlocPreset("klassisk");
  renderBonusChips();
  renderBlocChips();
  initSim();
  renderValidation();
  renderAll();
  kom = initKommuner({
    state, info, color, tip, fmt, escapeHtml, lineChart, isDark, cssVar, ttRow, swatch, bindSeg,
    years: DATA.elections.map((e) => e.year),
    districtName: (d) => DATA.districts[d].replace(" - Finnmárku", ""),
  });

  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (window.innerWidth === lastW) return; // mobil: adresselinjen endrer bare høyden
      lastW = window.innerWidth;
      renderAll(); renderSim(); kom?.rebuild();
    }, 150);
  });
  document.addEventListener("themechange", () => { renderBonusChips(); renderBlocChips(); renderAll(); renderSim(); kom?.update(); });
}

main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
