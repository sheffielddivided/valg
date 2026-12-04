// Østerrike-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, tiers } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { FPO: "#3d8bd9", KPO: "#c94040", NAT: "#a67c52", HB: "#6f9a4c" };
const MAP_YEARS = [2013, 2017, 2019, 2024];
const SIM_YEARS = ["1999", "2002", "2006", "2008", "2013", "2017", "2019", "2024"];
const MAIN = ["FPO", "OVP", "SPO", "NEOS", "GRUNE", "KPO", "BIER", "BZO", "TS", "JETZT"];
const state = { year: 2024, mapYear: 2024, dispro: "gallagher", strength: "votes", st: "9", map: { metric: "winner", party: "FPO", sel: null } };
let D; let K; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const years = () => D.elections.map((e) => e.year);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const sname = (s) => D.states[s];
const simData = (y) => ({ byState: D.byState[y], byRegion: D.byRegion[y], stateSeats: D.stateSeats, regionSeats: D.regionSeats });
const CURRENT = { system: "national", method: "dhondt", threshold: 0.04, grundmandat: true };

function analyze(e) {
  const votes = e.votes;
  const forPure = { ...votes };
  delete forPure.OTH;
  const S = e.seatsTotal;
  const pure = highestAverages(forPure, S, { method: "dhondt", firstDivisor: 1 });
  const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
  const total = sum(votes);
  const enp = 1 / d3.sum(Object.values(e.seats), (s) => (s / S) ** 2);
  const topV = (d3.max(Object.entries(votes).filter(([k]) => k !== "OTH"), ([, v]) => v) / total) * 100;
  const lost = (d3.sum(Object.entries(votes).filter(([k]) => !e.seats[k]), ([, v]) => v) / total) * 100;
  const big2 = (((votes.SPO || 0) + (votes.OVP || 0)) / total) * 100;
  return { e, S, votes, total, pure, top, enp, topV, lost, big2, gallagher: gallagher(votes, e.seats), turnout: e.turnout, invalid: e.invalid };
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
  mk("map", MAP_YEARS, (y) => { state.mapYear = +y; sync(); drawMap(); });
}
function sync() {
  for (const [name, val] of [["main", String(state.year)], ["map", String(state.mapYear)]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  if (MAP_YEARS.includes(y)) { state.mapYear = y; drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a24 = A.get(2024);
  const mean = (f) => fmt.dec1(d3.mean(list.filter((a) => f(a.e.year)), (a) => a.gallagher));
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt fra 1994", mean((y) => y >= 1994), `1923–1970: ${mean((y) => y >= 1923 && y <= 1970)} · 1971–1990: ${mean((y) => y >= 1971 && y <= 1990)}`),
    kpi("Tapte stemmer 2024", `${fmt.dec1(a24.lost)} %`, "til partier under sperregrensen på 4 %"),
    kpi("Effektivt antall partier 2024", fmt.dec1(a24.enp), `1975: ${fmt.dec1(A.get(1975).enp)}`),
    kpi("Valgdeltakelse 2024", `${fmt.dec1(a24.turnout)} %`, `1949: ${fmt.dec1(A.get(1949).turnout)} %`),
  ]);
}

// ---------- ett valg ----------
function rulesText(y, S) {
  if (y >= 1994) return `${y}: ${S} seter · tre nivåer (${y >= 2013 ? 39 : 43} regionalkretser, 9 delstater, hele landet) · d'Hondt i hele landet · 4 % sperregrense eller et direkte mandat.`;
  if (y >= 1971) return `${y}: ${S} seter · 9 valgkretser (delstatene) med Hare-kvote · restmandater med d'Hondt i to valgkretsforbund (øst og vest) · partiet må ha et direkte mandat.`;
  if (y >= 1923) return `${y}: ${S} seter · 25 valgkretser med kvote (Hagenbach-Bischoff) · restmandater i fire valgkretsforbund · partiet må ha et direkte mandat.`;
  return `${y}: ${S} seter · forholdsvalg i valgkretser · Den første republikk.`;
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
    kpi("Tapte stemmer", `${fmt.dec1(a.lost)} %`, `${Object.values(e.seats).filter((n) => n).length} partier med seter`),
    kpi("Valgdeltakelse", a.turnout ? `${fmt.dec1(a.turnout)} %` : "–", a.invalid != null ? `${fmt.dec1(a.invalid)} % ugyldige` : ""),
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
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / S) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Hele landet uten sperregrense", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const head = e.source === "BMI" ? "Liste (BMI)" : "Parti (ParlGov)";
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>${head}</th><th>Stemmer %</th><th>Seter</th></tr></thead><tbody>${e.parties.map(([s, n, v, st]) => `<tr><td>${escapeHtml(s)}${n !== s ? ` <span class="muted">${escapeHtml(n)}</span>` : ""}</td><td>${v == null ? "–" : fmt.dec1(v)}</td><td>${st}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter nasjonalt. 0 betyr at seteandelene speiler stemmene perfekt. Valgreformen i 1970 og den nye valgloven i 1992 (brukt fra 1994) står som brudd i serien.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 6] },
  lost: { t: "Tapte stemmer", d: "Andelen av stemmene som gikk til partier uten sete. Toppene er LIF i 1999 (3,7 %), LIF og Fritz Dinkhauser i 2008, BZÖ i 2013, De grønne i 2017 (3,8 %) og KPÖ og Bierpartei i 2024.", get: (a) => a.lost, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 8] },
  enp: { t: "Effektivt antall partier", d: "Laakso–Taagepera-indeksen regnet på setene i Nationalrat: hvor mange like store partier setefordelingen tilsvarer.", get: (a) => a.enp, f: (v) => fmt.dec1(v), dom: [0, 5] },
  big2: { t: "SPÖ og ÖVP til sammen", d: "Stemmeandelen til de to gamle store partiene. I 1927 er felleslisten med Großdeutsche regnet med.", get: (a) => a.big2, f: (v) => `${Math.round(v)} %`, dom: [0, 100] },
  turnout: { t: "Valgdeltakelse", d: "Avgitte stemmer delt på stemmeberettigede. I 1945 var tidligere nazister utestengt. Noen delstater hadde stemmeplikt ved nasjonalvalg fram til 1992. Fra 2007 har 16-åringer stemmerett, og alle kan stemme med brevstemme.", get: (a) => a.turnout, f: (v) => `${fmt.dec1(v)} %`, dom: [70, 100] },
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

// ---------- tre nivåer ----------
function renderTiers() {
  const t = tiers(simData(2024));
  const reg = {};
  for (const r of Object.values(t.region)) for (const [k, n] of Object.entries(r)) reg[k] = (reg[k] || 0) + n;
  const lower = {};
  for (const s of Object.values(t.state)) for (const [k, n] of Object.entries(s)) lower[k] = (lower[k] || 0) + n;
  const keys = Object.keys(t.total).sort((a, b) => t.total[b] - t.total[a]);
  const rows = keys.map((k) => ({ k, r: reg[k] || 0, s: (lower[k] || 0) - (reg[k] || 0), f: t.federal[k] || 0, n: t.total[k] }));
  const el = document.getElementById("tier-bars");
  const w = widthOf(el);
  const rowH = 34;
  const m = { l: 64, r: 40, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, 60]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 21).attr("text-anchor", "end").text((r) => info(r.k).short);
  const seg = [["r", 1], ["s", 0.55], ["f", 0.22]];
  for (const [key, op] of seg) {
    g.append("rect").attr("x", (r) => x(seg.slice(0, seg.findIndex((q) => q[0] === key)).reduce((a, [kk]) => a + r[kk], 0))).attr("y", 7)
      .attr("width", (r) => x(r[key]) - x(0)).attr("height", 20).attr("fill", (r) => color(r.k)).attr("opacity", op);
  }
  g.append("text").attr("class", "label tabular").attr("x", (r) => x(r.n) + 6).attr("y", 21).text((r) => r.n);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)} · 2024</div>${ttRow("Regionalkretser", r.r)}${ttRow("Delstatsnivå", r.s)}${ttRow("Forbundsnivå", r.f)}${ttRow("Totalt", r.n)}`, ev))
    .on("pointerleave", () => tip.hide());
  // delstatene
  const sk = Object.keys(D.states);
  document.getElementById("tier-table").innerHTML = `<table class="data tier-table"><thead><tr><th>Delstat</th><th>Kvote</th>${keys.map((k) => `<th>${info(k).short}</th>`).join("")}</tr></thead><tbody>${sk.map((s) => {
    const inReg = {};
    for (const [rk, r] of Object.entries(t.region)) if (rk[0] === s) for (const [k, n] of Object.entries(r)) inReg[k] = (inReg[k] || 0) + n;
    return `<tr><td>${escapeHtml(s === "3" ? "Niederöst." : s === "4" ? "Oberöst." : sname(s))}</td><td>${D.stateSeats[s]}</td>${keys.map((k) => `<td>${t.state[s][k] || 0}${inReg[k] ? ` <span class="muted">(${inReg[k]})</span>` : ""}</td>`).join("")}</tr>`;
  }).join("")}<tr class="total"><td>Forbundsnivå</td><td></td>${keys.map((k) => `<td>${t.federal[k] || 0}</td>`).join("")}</tr></tbody></table><p class="small muted">Tallet i parentes er direkte mandater i regionalkretsene, som er med i delstatstallet.</p>`;
  const rk = Object.keys(D.regions);
  document.getElementById("rwk-table").innerHTML = `<table class="data"><thead><tr><th>Regionalkrets</th><th>Kvote</th><th>Direkte</th>${keys.map((k) => `<th>${info(k).short} %</th>`).join("")}</tr></thead><tbody>${rk.map((c) => {
    const d = D.byRegion[2024][c];
    const r = t.region[c] || {};
    return `<tr><td>${c} ${escapeHtml(D.regions[c])}</td><td>${D.regionSeats[c]}</td><td>${sum(r)}</td>${keys.map((k) => `<td>${fmt.dec1(((d.votes[k] || 0) / d.valid) * 100)}${r[k] ? ` <strong>(${r[k]})</strong>` : ""}</td>`).join("")}</tr>`;
  }).join("")}</tbody></table><p class="small muted">«Direkte» er seter fordelt i kretsen. Tallet i parentes er partiets direkte mandater der. Av 183 seter ble ${d3.sum(Object.values(t.region), sum)} fordelt i regionalkretsene i 2024.</p>`;
}

// ---------- delstater ----------
function renderStates() {
  const ys = Object.keys(D.byState);
  const s = state.st;
  const keys = D.order.filter((k) => ys.some((y) => (D.byState[y][s].votes[k] || 0) / D.byState[y][s].valid >= 0.01));
  const rows = ys.map((y) => { const d = D.byState[y][s]; return { y: +y, ...Object.fromEntries(keys.map((k) => [k, ((d.votes[k] || 0) / d.valid) * 100])) }; });
  document.getElementById("state-title").textContent = sname(s);
  stackChart(document.getElementById("state-chart"), { xs: ys.map(Number), keys, rows, colorOf: color, nameOf: (k) => info(k).short, unit: sname(s), height: 300 });
  document.getElementById("state-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
  const sk = Object.keys(D.states);
  const cell = (y, st) => {
    const d = D.byState[y][st];
    const [k, n] = Object.entries(d.votes).filter(([q]) => q !== "OTH").sort((a, b) => b[1] - a[1])[0];
    const c = d3.color(color(k));
    const lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
    return `<td class="cell" style="background:${color(k)};color:${lum > 0.6 ? "#111" : "#fff"}" title="${escapeHtml(sname(st))} ${y}: ${escapeHtml(info(k).short)} ${fmt.dec1((n / d.valid) * 100)} %">${info(k).short}<br>${Math.round((n / d.valid) * 100)}</td>`;
  };
  document.getElementById("state-heat").innerHTML = `<table class="data heat"><thead><tr><th>Delstat</th>${ys.map((y) => `<th>${y}</th>`).join("")}</tr></thead><tbody>${sk.map((st) => `<tr><td>${escapeHtml(sname(st))}</td>${ys.map((y) => cell(y, st)).join("")}</tr>`).join("")}</tbody></table>`;
}

// ---------- kart ----------
let mp = null;
const md = (id) => K[String(state.mapYear)][id];
const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
const muniName = (f) => K["2024"][f.id]?.n ?? f.properties.n;
function mapFill(f) {
  const d = md(f.id);
  if (!d || !sum(d.v)) return neutral();
  if (state.map.metric === "winner") return color(topParty(d.v));
  return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / sum(d.v)) * 100) / mp.scaleMax));
}
function buildMap() {
  const host = document.getElementById("at-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 600;
  const height = Math.round(rect.height) || 300;
  const land = topojson.feature(topo, topo.objects.land);
  const projection = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 8]], land);
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Østerrike");
  const g = svg.append("g");
  const layer = g.append("g");
  const mesh = g.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.land, (a, b) => a !== b)));
  const zoom = d3.zoom().scaleExtent([1, 16]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  const feats = topojson.feature(topo, topo.objects.k).features;
  const paths = layer.selectAll("path.kommune").data(feats, (f) => f.id).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  mesh.raise();
  mp = { svg, g, layer, mesh, path, zoom, width, height, scaleMax: 30, feats, paths };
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
  const vals = Object.values(K[String(state.mapYear)]).filter((d) => sum(d.v)).map((d) => ((d.v[state.map.party] || 0) / sum(d.v)) * 100).sort(d3.ascending);
  mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
  mp.paths.attr("fill", mapFill).classed("selected", (f) => f.id === state.map.sel);
  mp.paths.filter((f) => f.id === state.map.sel).raise();
  mp.mesh.raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const d = md(f.id);
  if (!d || !sum(d.v)) return tip.show(`<div class="tt-title">${escapeHtml(muniName(f))}</div>Ingen data`, ev);
  const tot = sum(d.v);
  const [a, b] = Object.entries(d.v).filter(([k]) => k !== "OTH").sort((p, q) => q[1] - p[1]);
  tip.show(`<div class="tt-title">${escapeHtml(muniName(f))} · ${state.mapYear}</div>${ttRow(`${swatch(a[0])}${info(a[0]).short}`, fmt.pct((a[1] / tot) * 100))}${b ? ttRow(`${swatch(b[0])}${info(b[0]).short}`, fmt.pct((b[1] / tot) * 100)) : ""}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${ttRow("Stemmer i kommunen", fmt.int(tot))}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  if (state.map.metric === "winner") {
    const counts = {};
    for (const d of Object.values(K[String(state.mapYear)])) { if (!sum(d.v)) continue; const t = topParty(d.v); counts[t] = (counts[t] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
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
  const tot = sum(v);
  name.textContent = `${K["2024"][id]?.n ?? id} · ${state.mapYear}`;
  sub.textContent = `${fmt.int(tot)} stemmer avgitt i kommunen · ${sname(d.l)}${d.k ? ` · summert fra ${d.k} kommuner` : ""}`;
  const nat = A.get(state.mapYear);
  const keys = order(Object.keys(v)).filter((k) => v[k] / tot >= 0.015 && k !== "OTH");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 84, r: 64 };
  const svg = svgIn(el, w, keys.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k] / tot, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
  g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((v[k] / tot) * 100) - x(0), 10)).attr("fill", (k) => color(k));
  g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((v[k] / tot) * 100)} %`);
  note.textContent = "Tykk stolpe: andelen her. Tynn stolpe: andelen i hele landet (inkludert forhåndsstemmer).";
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  const present = new Set(Object.values(K[String(state.mapYear)]).flatMap((d) => Object.keys(d.v)));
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
    state.map.sel = f.id;
    mapRecolor();
    const [[x0, y0], [x1, y1]] = mp.path.bounds(f);
    const k = Math.min(12, 0.25 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, grundmandat: sim.grund.checked });
const regionsOk = (y) => !!D.byRegion[y];
function renderSim() {
  const y = sim.year.value;
  sim.system.querySelector('option[value="regions"]').disabled = !regionsOk(y);
  if (sim.system.value === "regions" && !regionsOk(y)) sim.system.value = "states";
  sim.thrOut.textContent = +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const v = D.votes[y];
  const V = sum(v);
  const act = A.get(+y).e.seats;
  const res = simulate(simData(y), simRules());
  const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(v, res)), `faktisk: ${fmt.dec1(gallagher(v, act))}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `faktisk ${act[top] || 0}`),
    kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(v).filter((k) => v[k] / V >= 0.005)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td title="${escapeHtml(info(k).name)}">${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(((v[k] || 0) / V) * 100)}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  const rules = simRules();
  lineChart(document.getElementById("sim-all-chart"), {
    xs: SIM_YEARS, tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 12],
    series: [
      { name: "Dagens regler", color: cssVar("--text-3"), dashed: true, values: SIM_YEARS.map((yy) => ({ x: yy, y: gallagher(D.votes[yy], simulate(simData(yy), CURRENT)) })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: SIM_YEARS.map((yy) => ({ x: yy, y: rules.system === "regions" && !regionsOk(yy) ? null : gallagher(D.votes[yy], simulate(simData(yy), rules)) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table", "grund"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...SIM_YEARS].reverse().map((y) => `<option value="${y}">${y}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr, sim.grund]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "national"; sim.method.value = "dhondt"; sim.thr.value = 4; sim.grund.checked = true; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderTiers(); renderStates(); renderSim(); }
async function main() {
  D = await fetch("data/osterrike.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.year, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  const sel = document.getElementById("state-select");
  sel.innerHTML = Object.entries(D.states).map(([c, n]) => `<option value="${c}"${c === state.st ? " selected" : ""}>${escapeHtml(n)}</option>`).join("");
  sel.addEventListener("input", () => { state.st = sel.value; renderStates(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("at-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
