// Irland-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, transferEffect, contested, topM } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { SF: "#3f9a7c", PBP: "#c2475a", PD: "#6f72e0", FG: "#5b8ff0", AON: "#97ab4c" };
const MAP_YEARS = ["2016", "2020", "2024"];
const MAIN = ["FF", "FG", "SF", "LAB", "SD", "GRN", "PBP", "AON", "II", "IND"];
const state = { year: "2024", distYear: "2024", mapYear: "2024", dispro: "gallagher", strength: "votes", tryear: "2024", trkind: "uten", map: { metric: "winner", party: "SF", sel: null } };
let D; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (k === "NT" ? cssVar("--text-3") : (isDark() && DARK[k]) || info(k).color);
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const ids = () => D.elections.map((e) => e.id);
const E = (id) => A.get(id).e;
const label = (id) => E(id).label;
const yearOf = (id) => id.slice(0, 4);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const seatsWord = (n) => `${n} ${n === 1 ? "sete" : "seter"}`;
const norm = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Førstepreferanser per «liste» i en krets: partiene samlet, hver uavhengig og hvert småparti for seg.
function consLists(k) {
  const v = {}; const s = {}; const g = {};
  k.c.forEach((c, i) => {
    const key = c[1] === "IND" || c[1] === "OTH" ? `${c[1]}:${i}` : c[1];
    g[key] = c[1];
    if (c[2]) v[key] = (v[key] || 0) + c[2];
    if (c[3]) s[key] = (s[key] || 0) + 1;
  });
  return { v, s, g };
}
const groupVotes = (k) => { const o = {}; for (const c of k.c) if (c[2]) o[c[1]] = (o[c[1]] || 0) + c[2]; return o; };
const groupSeats = (k) => { const o = {}; for (const c of k.c) if (c[3]) o[c[1]] = (o[c[1]] || 0) + 1; return o; };
const lostShare = (k) => { const { v, s } = consLists(k); const t = sum(v); return t ? (sum(Object.fromEntries(Object.entries(v).filter(([key]) => !s[key]))) / t) * 100 : 0; };
const turnoutOf = (k) => (k.v && k.el ? ((k.v + (k.sp || 0)) / k.el) * 100 : null);

function analyze(e) {
  const cons = D.cons[e.id];
  const total = sum(e.votes);
  const pure = simulate(cons, { system: "national", method: "dhondt" });
  const parties = Object.keys(e.seats).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((a, b) => e.seats[b] - e.seats[a] || (e.votes[b] || 0) - (e.votes[a] || 0))[0];
  const te = transferEffect(cons);
  const mags = Object.values(cons).map((k) => k.m);
  return {
    e, cons, total, pure, top, S: e.seatsTotal, te, mags,
    gallagher: gallagher(e.votes, e.seats),
    bonus: (e.seats[top] / e.seatsTotal) * 100 - ((e.votes[top] || 0) / total) * 100,
    majority: e.seats[top] * 2 > e.seatsTotal,
    changedPct: (te.changed / te.contestedSeats) * 100,
  };
}
const pct = (a, k) => ((a.e.votes[k] || 0) / a.total) * 100;
const seatPct = (a, k) => ((a.e.seats[k] || 0) / a.S) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, list, on) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = list.map((id) => `<button type="button" role="tab" data-year="${id}">${escapeHtml(label(id))}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(b.dataset.year); });
  };
  mk("main", ids(), (y) => setYear(y));
  mk("dist", ids(), (y) => { state.distYear = y; sync(); renderDistricts(); });
  mk("map", MAP_YEARS, (y) => { state.mapYear = y; state.map.sel = null; sync(); drawMap(); });
}
function sync() {
  for (const [name, val] of [["main", state.year], ["dist", state.distYear], ["map", state.mapYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = label(state.year); });
  document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = label(state.distYear); });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.distYear = y;
  renderDistricts();
  renderGains();
  if (MAP_YEARS.includes(y)) { state.mapYear = y; drawMap(); }
  if (D.transfers[y]) { state.tryear = y; document.querySelectorAll('[data-seg="tryear"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === y)); renderHeat(); }
  sync();
  renderYear();
}

// ---------- toppen og kort svar ----------
function renderHero() {
  const list = [...A.values()];
  const last = A.get(ids().at(-1));
  const since48 = list.filter((a) => a.e.year >= 1948);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt 1923–2024", fmt.dec1(d3.mean(list, (a) => a.gallagher)), `${fmt.dec1(last.gallagher)} i 2024, regnet på førstepreferansene`),
    kpi("Seter per valgkrets 2024", `${d3.min(last.mags)}–${d3.max(last.mags)}`, `${last.mags.length} kretser, ${last.S} seter, snitt ${fmt.dec1(last.S / last.mags.length)}`),
    kpi("Uavhengige i Dáil 2024", last.e.seats.IND || 0, `${fmt.dec1(pct(last, "IND"))} % av førstepreferansene`),
    kpi("Seter snudd av overføringer", `${fmt.dec1(last.changedPct)} %`, `i 2024 · snitt ${fmt.dec1(d3.mean(since48, (a) => a.changedPct))} % fra 1948`),
  ]);
}
function renderSvar() {
  const list = [...A.values()];
  const last = A.get("2024");
  const g20 = A.get("2020");
  const ffMaj = list.filter((a) => a.majority && a.top === "FF");
  const ffLastMaj = ffMaj.at(-1);
  const sfTe = g20.te.byGroup.SF || 0;
  const sfCand20 = D.cons["2020"] && Object.values(D.cons["2020"]).reduce((n, k) => n + k.c.filter((c) => c[1] === "SF").length, 0);
  const meanG = d3.mean(list, (a) => a.gallagher);
  const w24 = last.e.womenTD / last.S * 100;
  const w11 = A.get("2011").e.womenTD / A.get("2011").S * 100;
  const indMax = list.reduce((p, q) => ((q.e.seats.IND || 0) > (p.e.seats.IND || 0) ? q : p));
  document.getElementById("svar").innerHTML = `
    <div><h3>Ganske proporsjonalt med små kretser</h3><p>Gallagher-indeksen har i snitt vært ${fmt.dec1(meanG)}, regnet på førstepreferansene, og ${fmt.dec1(last.gallagher)} i 2024. Det er lavere enn i Spania og Portugal, som bruker d'Hondt i større kretser, men høyere enn i Sverige, Danmark og Nederland, som har utjevning eller ett landsdekkende valg. Overføringene gjør at seteandelene ofte følger velgernes samlede rangering bedre enn førstepreferansene alene.</p></div>
    <div><h3>Overføringene avgjør hvert tiende sete</h3><p>Fra 1948 ble i snitt ${fmt.dec1(d3.mean(list.filter((a) => a.e.year >= 1948), (a) => a.changedPct))} prosent av setene vunnet av en kandidat som ikke var blant de M med flest førstepreferanser i kretsen. I 2020 ble Sinn Féin største parti på førstepreferanser, men stilte bare ${sfCand20} kandidater og fikk ${sfTe < 0 ? `${-sfTe} seter færre` : `${sfTe} seter flere`} enn uten overføringer. Partier som mange velgere setter som nummer to, tjener på systemet: Fine Gael og Labour før, og Labour, Social Democrats, De grønne og uavhengige etter 2011. Fianna Fáil har tapt flest seter på overføringene.</p></div>
    <div><h3>Ingen ettpartiflertall siden 1977</h3><p>Fianna Fáil fikk rent flertall ${ffMaj.length} ganger, sist i ${ffLastMaj.e.label} med ${fmt.dec1(pct(ffLastMaj, "FF"))} prosent av førstepreferansene. Siden har ingen parti hatt flertall. I 2024 fikk de tre største partiene mellom ${fmt.dec1(Math.min(...["FF", "FG", "SF"].map((k) => pct(last, k))))} og ${fmt.dec1(Math.max(...["FF", "FG", "SF"].map((k) => pct(last, k))))} prosent hver.</p></div>
    <div><h3>Mange uavhengige, få kvinner</h3><p>Med kandidatvalg kan uavhengige vinne seter på lokal oppslutning. ${last.e.seats.IND} uavhengige ble valgt i 2024, og flest var det i ${indMax.e.label} med ${indMax.e.seats.IND}. Andelen kvinner i Dáil var ${fmt.dec1(w11)} prosent i 2011. Etter at kandidatkvoten kom i 2016, har den steget til ${fmt.dec1(w24)} prosent i 2024.</p></div>`;
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const mn = d3.min(a.mags); const mx = d3.max(a.mags);
  document.getElementById("rules-note").textContent = `${e.label}: ${a.S} seter i ${e.cons} valgkretser med ${mn === mx ? mn : `${mn}–${mx}`} seter · STV med Droop-kvote${e.uncontested ? ` · ${e.uncontested} seter uten motkandidater` : ""}${e.year >= 1927 && e.id !== "1927a" ? " · formannen gjenvalgt automatisk" : ""}.`;
  const t = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 4 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(t).short})`, `${fmt.dec1(pct(a, t))} → ${fmt.dec1(seatPct(a, t))} %`, `${e.seats[t]} av ${a.S} seter${a.majority ? " · rent flertall" : ""} · hele landet: ${a.pure[t] || 0}`),
    kpi("Uavhengige", `${e.seats.IND || 0} seter`, `${fmt.dec1(pct(a, "IND"))} % av førstepreferansene`),
    kpi("Valgdeltakelse", e.turnout ? `${fmt.dec1(e.turnout)} %` : "–", `${fmt.int(e.candidates)} kandidater · ${a.te.changed} seter snudd av overføringer`),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Hele landet" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / hele landet)</span>';
  const rows = order(Object.keys({ ...e.votes, ...e.seats })).filter((k) => pct(a, k) >= 0.3 || e.seats[k]).map((k) => ({ k, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const m = { l: 66, r: 52, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), seatPct(a, r.k)));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x(seatPct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Førstepreferanser", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct(seatPct(a, r.k))})`)}${ttRow("Hele landet (d'Hondt)", r.p)}${ttRow("Overføringene", fmt.signed(a.te.byGroup[r.k] || 0))}`, ev))
    .on("pointerleave", () => tip.hide());
  // Tabell per parti.
  const cand = {}; const won = {}; const women = {};
  for (const k of Object.values(a.cons)) for (const c of k.c) { if (c[5] === "CC") continue; cand[c[1]] = (cand[c[1]] || 0) + 1; women[c[1]] = (women[c[1]] || 0) + (c[4] & 1); }
  for (const k of Object.values(a.cons)) for (const c of k.c) if (c[3]) won[c[1]] = (won[c[1]] || 0) + 1;
  const tk = order(Object.keys({ ...cand, ...won }));
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Kandidater</th><th>Kvinner</th><th>Valgt</th><th>Førstepreferanser</th><th>%</th><th>Seter %</th></tr></thead><tbody>${tk.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${cand[k] || 0}</td><td>${women[k] || 0}</td><td>${won[k] || 0}</td><td>${fmt.int(e.votes[k] || 0)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${fmt.dec1(seatPct(a, k))}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom partienes andel av førstepreferansene og setene. 0 betyr at seteandelene speiler førstepreferansene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 10] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn førstepreferanser for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [-2, 12] },
  ind: { t: "Uavhengige", d: "Uavhengige kandidaters andel av førstepreferansene (stiplet) og av setene (heltrukket).", get: (a) => seatPct(a, "IND"), get2: (a) => pct(a, "IND"), f: (v) => `${fmt.dec1(v)} %`, dom: [0, 15] },
  turnout: { t: "Valgdeltakelse", d: "Avgitte stemmer delt på registrerte velgere i de bestridte kretsene. Før 1992 mangler manntallet hos ElectionsIreland, og tallet er hentet fra Wikipedia-artikkelen om valget.", get: (a) => a.e.turnout, f: (v) => `${Math.round(v)} %`, dom: [50, 90] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const series = [{ name: state.dispro === "ind" ? "Seter" : c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }];
  if (c.get2) series.push({ name: "Førstepreferanser", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((a) => ({ x: a.e.id, y: c.get2(a) })) });
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), xLabel: label, axisLabel: yearOf, tip, yFormat: c.f, yDomain: c.dom, zero: state.dispro === "bonus",
    series,
    onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => {
    const o = { y: a.e.id };
    for (const k of keys) o[k] = useSeats ? seatPct(a, k) : pct(a, k);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 70 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(ids()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--surface")).attr("stroke-dasharray", "4 3").attr("opacity", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 6 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)).tickFormat(yearOf));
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
      tip.show(`<div class="tt-title">${escapeHtml(label(r.y))} · ${useSeats ? "seter" : "førstepreferanser"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
}

// ---------- overføringene ----------
function renderChanged() {
  lineChart(document.getElementById("changed-chart"), {
    xs: ids(), xLabel: label, axisLabel: yearOf, tip, height: 260, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 20],
    series: [{ name: "Seter snudd av overføringer", color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: a.changedPct })) }],
    onClick: (y) => setYear(y),
  });
}
function renderGains() {
  const a = A.get(state.year);
  const rows = order(Object.keys(a.te.byGroup)).filter((k) => a.te.byGroup[k]).map((k) => ({ k, d: a.te.byGroup[k] }));
  const el = document.getElementById("gain-bars");
  if (!rows.length) { el.innerHTML = '<p class="muted small">Overføringene endret ingen seter.</p>'; return; }
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 66, r: 40, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const ext = Math.max(3, d3.max(rows, (r) => Math.abs(r.d)));
  // Plass til tallet ved enden av negative stolper mellom partinavnet og stolpen.
  const x = d3.scaleLinear().domain([-ext, ext]).range([m.l + 28, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((d) => (d > 0 ? `+${d}` : d))).call((g) => g.select(".domain").remove());
  svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3"));
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(Math.min(x(0), x(r.d)), 6, Math.abs(x(r.d) - x(0)), 14)).attr("fill", (r) => color(r.k));
  g.append("text").attr("class", "label tabular").attr("y", 17).attr("x", (r) => (r.d > 0 ? x(r.d) + 5 : x(r.d) - 5)).attr("text-anchor", (r) => (r.d > 0 ? "start" : "end")).text((r) => fmt.signed(r.d));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)} · ${escapeHtml(a.e.label)}</div>${ttRow("Faktiske seter", a.e.seats[r.k] || 0)}${ttRow("Uten overføringer", (a.e.seats[r.k] || 0) - r.d)}`, ev))
    .on("pointerleave", () => tip.hide());
}
function renderHeat() {
  const T = D.transfers[state.tryear];
  const M = T[state.trkind];
  document.getElementById("tr-year").textContent = state.tryear;
  const nCons = Object.keys(D.cons[state.tryear]).length;
  document.getElementById("tr-desc").textContent = `Hver rad viser hvor stemmene fra partiets kandidater gikk da de ble slått ut eller hadde overskudd, i prosent av stemmene som ble overført fra partiet. ${state.trkind === "uten" ? "Bare overføringer der ingen kandidat fra samme parti var igjen i tellingen." : "Alle overføringer, også til partifeller."} ${T.cons.length} av ${nCons} kretser.`;
  const tot = (r) => sum(M[r]);
  const rowsK = order(Object.keys(M)).filter((k) => tot(k) >= 2000);
  const colsK = [...order(new Set(Object.values(M).flatMap((r) => Object.keys(r)).filter((k) => k !== "NT"))), "NT"]
    .filter((c) => c === "NT" || rowsK.some((r) => (M[r][c] || 0) / tot(r) >= 0.01));
  const el = document.getElementById("heat");
  const w0 = widthOf(el);
  const cw = Math.max(30, Math.min(64, (w0 - 92) / colsK.length));
  const ch = 30;
  const m = { l: 86, t: 46, r: 6, b: 6 };
  const w = m.l + cw * colsK.length + m.r;
  const h = m.t + ch * rowsK.length + m.b;
  const svg = svgIn(el, w, h);
  const base = cssVar("--accent");
  const scale = (p) => d3.interpolateRgb(neutral(), base)(Math.min(1, p / 60));
  const cname = (c) => (c === "NT" ? "Ikke overf." : info(c).short);
  svg.append("g").selectAll("text").data(colsK).join("text").attr("class", "label").style("font-size", "11px")
    .attr("transform", (c, i) => `translate(${m.l + i * cw + cw / 2},${m.t - 8}) rotate(-35)`).text(cname);
  const rows = svg.append("g").selectAll("g").data(rowsK).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * ch})`);
  rows.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", ch / 2 + 4).attr("text-anchor", "end").text((r) => info(r).short);
  rows.append("rect").attr("x", m.l - 80).attr("y", ch / 2 - 5).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", (r) => color(r));
  rows.each(function (r) {
    const t = tot(r);
    const cells = d3.select(this).selectAll("g").data(colsK).join("g").attr("transform", (_, i) => `translate(${m.l + i * cw},0)`);
    cells.append("rect").attr("x", 1).attr("y", 1).attr("width", cw - 2).attr("height", ch - 2).attr("rx", 3)
      .attr("fill", (c) => scale(((M[r][c] || 0) / t) * 100))
      .attr("stroke", (c) => (c === r ? cssVar("--text-3") : "none"));
    cells.append("text").attr("class", "cell-label").attr("x", cw / 2).attr("y", ch / 2 + 4).attr("text-anchor", "middle")
      .attr("fill", (c) => (((M[r][c] || 0) / t) * 100 > 35 ? "#fff" : cssVar("--text-2")))
      .text((c) => { const p = ((M[r][c] || 0) / t) * 100; return p >= 0.5 ? Math.round(p) : ""; });
    cells.append("rect").attr("width", cw).attr("height", ch).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, c) => tip.show(`<div class="tt-title">${swatch(r)}${escapeHtml(info(r).short)} → ${c === "NT" ? "ikke overførbare" : `${swatch(c)}${escapeHtml(info(c).short)}`}</div>${ttRow("Andel", fmt.pct(((M[r][c] || 0) / t) * 100))}${ttRow("Stemmer", fmt.int(M[r][c] || 0))}${ttRow(`Overført fra ${info(r).short}`, fmt.int(t))}`, ev))
      .on("pointerleave", () => tip.hide());
  });
}

// ---------- valgkretser ----------
function renderMagnitude() {
  const el = document.getElementById("mag-chart");
  const mags = d3.range(1, 10).filter((mm) => [...A.values()].some((a) => a.mags.includes(mm)));
  const rows = [...A.values()].map((a) => { const o = { y: a.e.id }; for (const mm of mags) o[mm] = a.mags.filter((x) => x === mm).length * mm; return o; });
  const w = widthOf(el);
  const h = 280;
  const m = { l: 40, r: 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ids()).range([m.l, w - m.r]).padding(0.18);
  const y = d3.scaleLinear().domain([0, 180]).range([h - m.b, m.t]);
  const col = (mm) => d3.interpolateRgb(isDark() ? "#3a5a8a" : "#c7d7f2", isDark() ? "#e6eefc" : "#1d3f7a")((mm - 1) / 8);
  const stack = d3.stack().keys(mags)(rows);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 6 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)).tickFormat(yearOf));
  svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => col(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
    .attr("x", (d) => x(d.data.y)).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => y(d[0]) - y(d[1]))
    .on("pointerenter pointermove", (ev, d) => {
      const a = A.get(d.data.y);
      tip.show(`<div class="tt-title">${escapeHtml(a.e.label)}</div>${mags.filter((mm) => d.data[mm]).map((mm) => ttRow(`${mm} seter`, `${d.data[mm] / mm} kretser`)).join("")}${ttRow("Snitt", `${fmt.dec1(a.S / a.mags.length)} seter`)}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  document.getElementById("mag-legend").innerHTML = mags.map((mm) => `<span>${swatchHtml(col(mm))}${mm === 1 ? "1 sete" : `${mm} seter`}</span>`).join("");
}
function renderDistricts() {
  const y = state.distYear;
  const cons = D.cons[y];
  const rows = Object.entries(cons).filter(([, k]) => contested(k)).map(([id, k]) => ({ id, k, n: k.m, lost: lostShare(k), perSeat: k.el ? k.el / k.m : null }));
  {
    const el = document.getElementById("dist-scatter");
    const w = widthOf(el);
    const h = Math.min(340, w * 0.62);
    const m = { l: 44, r: 16, t: 12, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([1.5, Math.max(5.5, d3.max(rows, (r) => r.n) + 0.5)]).range([m.l, w - m.r]);
    const yMax = Math.max(30, Math.ceil(d3.max(rows, (r) => r.lost) / 10) * 10);
    const yy = d3.scaleLinear().domain([0, yMax]).range([h - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickFormat((d) => `${d} %`)).call((s) => s.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(Math.round(x.domain()[1] - x.domain()[0])).tickFormat(d3.format("d")));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Seter i valgkretsen");
    const curve = d3.range(x.domain()[0], x.domain()[1] + 0.05, 0.1).map((n) => [n, 100 / (n + 1)]);
    svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => yy(Math.min(yMax, d[1])))(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    // Spre punktene litt sideveis, siden mange kretser har like mange seter.
    const jitter = (r) => ((parseInt(r.id, 10) * 37) % 100) / 100 - 0.5;
    const gg = svg.append("g").selectAll("circle").data(rows).join("circle").attr("cx", (r) => x(r.n + jitter(r) * 0.5)).attr("cy", (r) => yy(Math.min(yMax, r.lost))).attr("r", 5)
      .attr("fill", cssVar("--accent")).attr("opacity", 0.8);
    gg.on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(r.k.n)} · ${escapeHtml(label(y))}</div>${ttRow("Seter", r.n)}${ttRow("Førstepref. uten sete", fmt.pct(r.lost))}${ttRow("Droop-kvote", fmt.pct(100 / (r.n + 1)))}`, ev)).on("pointerleave", () => tip.hide());
  }
  {
    const el = document.getElementById("dist-perseat");
    const rs = rows.filter((r) => r.perSeat).sort((p, q) => q.perSeat - p.perSeat);
    const avg = d3.sum(rs, (r) => r.k.el) / d3.sum(rs, (r) => r.n);
    const w = widthOf(el);
    const rowH = 17;
    const m = { l: 140, r: 58, t: 6, b: 22 };
    const h = m.t + m.b + rs.length * rowH;
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, d3.max(rs, (r) => r.perSeat)]).nice().range([m.l, w - m.r]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickSize(-(h - m.t - m.b)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((d) => `${fmt.int(d / 1000)}k`)).call((s) => s.select(".domain").remove());
    const gg = svg.append("g").selectAll("g").data(rs).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
    gg.append("text").attr("class", "label").style("font-size", "11px").attr("x", m.l - 6).attr("y", 12).attr("text-anchor", "end").text((r) => r.k.n);
    gg.append("path").attr("d", (r) => roundedBar(x(0), 3, x(r.perSeat) - x(0), 11)).attr("fill", cssVar("--accent"));
    gg.append("text").attr("class", "label tabular").style("font-size", "11px").attr("x", (r) => x(r.perSeat) + 5).attr("y", 12).text((r) => fmt.int(Math.round(r.perSeat)));
    svg.append("line").attr("x1", x(avg)).attr("x2", x(avg)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    gg.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(r.k.n)} · ${escapeHtml(label(y))}</div>${ttRow("Registrerte velgere", fmt.int(r.k.el))}${ttRow("Seter", r.n)}${ttRow("Velgere per sete", fmt.int(Math.round(r.perSeat)))}${turnoutOf(r.k) ? ttRow("Valgdeltakelse", fmt.pct(turnoutOf(r.k))) : ""}`, ev))
      .on("pointerleave", () => tip.hide());
  }
  const host = document.getElementById("dist-grid");
  host.innerHTML = "";
  for (const [, k] of Object.entries(cons).sort((p, q) => q[1].m - p[1].m || p[1].n.localeCompare(q[1].n))) {
    const v = groupVotes(k); const s = groupSeats(k);
    const V = sum(v);
    const keys = order(Object.keys({ ...v, ...s })).filter((g) => (V && v[g] / V >= 0.025) || s[g]);
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(k.n)}</h3><div class="sub">${seatsWord(k.m)}${contested(k) ? ` · kvote ${fmt.int(k.q || 0)} (${fmt.dec1(100 / (k.m + 1))} %) · ${fmt.dec1(lostShare(k))} % uten sete` : " · ingen motkandidater"}</div>`;
    host.appendChild(card);
    const cw = widthOf(card, 240) - 28;
    const rowH = 20;
    const mm = { l: 50, r: 26 };
    const sv = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rowH + 2}`);
    const xx = d3.scaleLinear().domain([0, 70]).range([mm.l, cw - mm.r]);
    const gg = sv.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((g) => info(g).short);
    gg.append("path").attr("d", (g) => roundedBar(xx(0), 3, xx(Math.min(70, V ? ((v[g] || 0) / V) * 100 : 0)) - xx(0), 6)).attr("fill", (g) => color(g)).attr("opacity", 0.42);
    gg.append("path").attr("d", (g) => roundedBar(xx(0), 10, xx(Math.min(70, ((s[g] || 0) / k.m) * 100)) - xx(0), 6)).attr("fill", (g) => color(g));
    gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((g) => s[g] || 0);
    gg.append("rect").attr("width", cw).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, g) => tip.show(`<div class="tt-title">${swatch(g)}${escapeHtml(info(g).name)} · ${escapeHtml(k.n)}</div>${V ? ttRow("Førstepreferanser", `${fmt.int(v[g] || 0)} (${fmt.pct(((v[g] || 0) / V) * 100)})`) : ""}${ttRow("Seter", `${s[g] || 0} av ${k.m}`)}${ttRow("Kandidater", k.c.filter((c) => c[1] === g && c[5] !== "CC").length)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

// ---------- kart ----------
let mp = null;
const isDublin = (n) => /^(dublin|d[uú]n laoghaire)/i.test(n);
const kc = (id) => D.cons[state.mapYear][id];
const topGroup = (k) => Object.entries(groupVotes(k)).sort((a, b) => b[1] - a[1])[0]?.[0];
const changedIn = (k) => { const te = transferEffect({ x: k }); return te.changed; };
function mapFill(f) {
  const k = kc(f.id);
  if (!k) return neutral();
  const metric = state.map.metric;
  if (metric === "winner") return color(topGroup(k));
  if (metric === "share") { const v = groupVotes(k); return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((v[state.map.party] || 0) / sum(v)) * 100) / mp.scaleMax)); }
  if (metric === "seats") { const s = groupSeats(k)[state.map.party] || 0; return s ? d3.interpolateRgb(neutral(), color(state.map.party))(0.25 + 0.75 * Math.min(1, s / 3)) : neutral(); }
  if (metric === "changed") { const n = changedIn(k); return n ? d3.interpolateRgb(neutral(), cssVar("--warn"))(0.35 + 0.65 * Math.min(1, n / 2)) : neutral(); }
  const t = turnoutOf(k);
  return t ? d3.interpolateViridis(Math.max(0, Math.min(1, (t - 45) / 30))) : neutral();
}
function buildMap() {
  const host = document.getElementById("ie-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 400;
  const height = Math.round(rect.height) || 500;
  const feats = topojson.feature(topo, topo.objects[`k${state.mapYear}`]).features;
  const dub = { type: "FeatureCollection", features: feats.filter((f) => isDublin(f.properties.n)) };
  const all = { type: "FeatureCollection", features: feats };
  // Hele landet til venstre, Dublin forstørret i en ramme til høyre.
  const pMain = d3.geoTransverseMercator().rotate([8, 0]).fitExtent([[8, 8], [width * 0.66, height - 8]], all);
  const pDub = d3.geoTransverseMercator().rotate([8, 0]).fitExtent([[width * 0.62, height * 0.08], [width - 10, height * 0.52]], dub);
  const path = d3.geoPath(pMain);
  const pathD = d3.geoPath(pDub);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Irland med valgkretsene");
  const g = svg.append("g");
  const [[x0, y0], [x1, y1]] = pathD.bounds(dub);
  g.append("rect").attr("x", x0 - 6).attr("y", y0 - 18).attr("width", x1 - x0 + 12).attr("height", y1 - y0 + 24).attr("rx", 6).attr("fill", "none").attr("stroke", cssVar("--line"));
  g.append("text").attr("class", "label").style("font-size", "11px").attr("x", x0 - 1).attr("y", y0 - 6).text("Dublin");
  const layer = g.append("g");
  const data = [...feats.map((f) => ({ f, p: path })), ...dub.features.map((f) => ({ f, p: pathD, inset: true }))];
  const zoom = d3.zoom().scaleExtent([1, 8]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, zoom, width, height, scaleMax: 30, feats };
  mp.paths = layer.selectAll("path").data(data).join("path").attr("class", "kommune").attr("d", (d) => d.p(d.f))
    .on("pointerenter pointermove", (ev, d) => mapTip(ev, d.f)).on("pointerleave", () => tip.hide())
    .on("click", (_, d) => { state.map.sel = d.f.id; mapRecolor(); });
  document.getElementById("kom-list").innerHTML = feats.map((f) => f.properties.n).sort((a, b) => a.localeCompare(b, "en")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  renderMapChips();
  mapRecolor();
}
const drawMap = () => { if (topo) buildMap(); };
function mapRecolor() {
  if (!mp) return;
  const vals = Object.values(D.cons[state.mapYear]).map((k) => { const v = groupVotes(k); return ((v[state.map.party] || 0) / sum(v)) * 100; }).sort(d3.ascending);
  mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
  mp.paths.attr("fill", (d) => mapFill(d.f)).classed("selected", (d) => d.f.id === state.map.sel);
  mp.paths.filter((d) => d.f.id === state.map.sel).raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const k = kc(f.id);
  const v = groupVotes(k); const s = groupSeats(k); const tot = sum(v);
  const top = order(Object.keys(s));
  tip.show(`<div class="tt-title">${escapeHtml(k.n)} · ${state.mapYear}</div><div class="muted small">${seatsWord(k.m)}</div>${top.map((g) => ttRow(`${swatch(g)}${info(g).short}`, `${s[g]} · ${fmt.pct((v[g] / tot) * 100)}`)).join("")}${state.map.metric === "share" || state.map.metric === "seats" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((v[state.map.party] || 0) / tot) * 100)) : ""}${turnoutOf(k) ? ttRow("Valgdeltakelse", fmt.pct(turnoutOf(k))) : ""}${ttRow("Snudd av overføringer", changedIn(k))}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  const metric = state.map.metric;
  if (metric === "winner") {
    const counts = {};
    for (const k of Object.values(D.cons[state.mapYear])) { const t = topGroup(k); counts[t] = (counts[t] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div><div class="muted">Flest førstepreferanser i kretsen. Uavhengige regnes samlet.</div>`;
  } else if (metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
  } else if (metric === "seats") {
    const tot = d3.sum(Object.values(D.cons[state.mapYear]), (k) => groupSeats(k)[state.map.party] || 0);
    lg.innerHTML = `<div class="legend-row">${[1, 2, 3].map((n) => `<span>${swatchHtml(d3.interpolateRgb(neutral(), color(state.map.party))(0.25 + 0.75 * Math.min(1, n / 3)))}${n}${n === 3 ? " eller flere" : ""}</span>`).join("")}</div><div class="muted">${escapeHtml(info(state.map.party).name)}: ${tot} seter i alt.</div>`;
  } else if (metric === "changed") {
    const n = d3.sum(Object.values(D.cons[state.mapYear]), changedIn);
    lg.innerHTML = `<div class="legend-row">${[1, 2].map((x) => `<span>${swatchHtml(d3.interpolateRgb(neutral(), cssVar("--warn"))(0.35 + 0.65 * Math.min(1, x / 2)))}${x === 1 ? "1 sete" : "2 eller flere"}</span>`).join("")}</div><div class="muted">Seter der en kandidat utenfor topp M på førstepreferanser ble valgt: ${n} i alt.</div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>45 %</span><span>60 %</span><span>75 %</span></div>`;
  }
}
function mapDetail() {
  const id = state.map.sel;
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-detail");
  const k = id && kc(id);
  if (!k) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; return; }
  name.textContent = `${k.n} · ${state.mapYear}`;
  sub.textContent = `${seatsWord(k.m)} · kvote ${fmt.int(k.q || 0)} · ${fmt.int(k.v || 0)} gyldige stemmer${turnoutOf(k) ? ` · valgdeltakelse ${fmt.dec1(turnoutOf(k))} %` : ""} · ${k.t || "?"} tellinger`;
  const top = new Set(topM(k));
  el.innerHTML = `<table class="data cand-table"><thead><tr><th>Kandidat</th><th>Parti</th><th>Førstepref.</th><th>%</th><th>Kvoter</th><th>Valgt</th></tr></thead><tbody>${k.c.map((c) => `<tr class="${c[3] ? "won" : ""}"><td>${escapeHtml(c[0])}${c[4] & 2 ? ' <span class="muted" title="Sittende TD">*</span>' : ""}</td><td class="nw">${swatch(c[1])}${escapeHtml(info(c[1]).short)}</td><td>${c[2] != null ? fmt.int(c[2]) : "–"}</td><td>${c[2] != null && k.v ? fmt.dec1((c[2] / k.v) * 100) : ""}</td><td>${c[2] != null && k.q ? fmt.dec2(c[2] / k.q) : ""}</td><td>${c[3] ? `<span class="tick">✓</span>${!top.has(c) && c[5] !== "CC" ? ' <span class="muted small">overf.</span>' : ""}` : ""}</td></tr>`).join("")}</tbody></table><p class="small muted">* sittende TD. «overf.» betyr valgt etter overføringer, uten å være blant de ${k.m} med flest førstepreferanser.</p>`;
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = !["share", "seats"].includes(state.map.metric);
  host.innerHTML = MAIN.filter((k) => D.parties[k]).map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
async function initMap() {
  topo = await fetch("data/kart.json").then((r) => r.json());
  bindSeg("mapmetric", (v) => { state.map.metric = v; renderMapChips(); mapRecolor(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = norm(ev.target.value.trim());
    if (!q || !mp) return;
    const f = mp.feats.find((x) => norm(x.properties.n) === q) || mp.feats.find((x) => norm(x.properties.n).includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = f.id;
    mapRecolor();
  });
  buildMap();
}

// ---------- kvinner ----------
function renderWomen() {
  lineChart(document.getElementById("women-chart"), {
    xs: ids(), xLabel: label, axisLabel: yearOf, tip, height: 280, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 40],
    annotations: [{ x: "2016", text: "Kandidatkvote" }],
    series: [
      { name: "Kandidater", color: cssVar("--text-3"), dashed: true, values: [...A.values()].map((a) => ({ x: a.e.id, y: (a.e.womenCand / a.e.candidates) * 100 })) },
      { name: "Valgte (TD)", color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: (a.e.womenTD / a.S) * 100 })) },
    ],
  });
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
const simGallagher = (id, rules) => gallagher(E(id).votes, simulate(D.cons[id], rules));
function renderSim() {
  const y = sim.year.value;
  const stv = sim.system.value === "stv" || sim.system.value === "topm";
  sim.method.disabled = stv;
  sim.thr.disabled = stv;
  sim.thrOut.textContent = stv || +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const a = A.get(y);
  const rules = simRules();
  const res = simulate(D.cons[y], rules);
  const act = a.e.seats;
  const parties = Object.keys(res).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((p, q) => res[q] - res[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(simGallagher(y, rules)), `med dagens regler: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, `${res[top] * 2 > a.S ? "rent flertall" : `flertall krever ${Math.floor(a.S / 2) + 1}`} · faktisk ${act[top] || 0}`),
    kpi("Uavhengige", `${res.IND || 0} seter`, `faktisk ${act.IND || 0}`),
  ]);
  const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(a.e.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Førstepref. %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), xLabel: label, axisLabel: yearOf, tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 12],
    series: [
      { name: "Dagens regler", color: cssVar("--text-3"), dashed: true, values: ids().map((id) => ({ x: id, y: A.get(id).gallagher })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: ids().map((id) => ({ x: id, y: simGallagher(id, rules) })) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...ids()].reverse().map((id) => `<option value="${id}">${escapeHtml(label(id))}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "stv"; sim.method.value = "dhondt"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderSvar(); renderYear(); renderDispro(); renderStrength(); renderChanged(); renderGains(); renderHeat(); renderMagnitude(); renderDistricts(); renderWomen(); renderSim(); }
async function main() {
  D = await fetch("data/irland.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.id, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("tryear", (v) => { state.tryear = v; renderHeat(); });
  bindSeg("trkind", (v) => { state.trkind = v; renderHeat(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("ie-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
