// Storbritannia-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher, highestAverages } from "../../assets/js/valgmetoder.js";
import {
  widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi,
} from "../../assets/js/figurer.js";
import { parseElection, actualSeats, nationalVotes, regionVotes, simulate } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = {
  CON: "#3aa0ec", LAB: "#f2385f", LIB: "#f6a01a", SNP: "#f5d33a", PC: "#3cbf80", GRN: "#7cc23a", REF: "#2cc8de",
  DUP: "#d4504d", SF: "#43a86b", SDLP: "#86b852", UUP: "#6cb8f2", APNI: "#e2c640", NIO: "#93a3a7", OTH: "#8a8a8a",
  NI: "#93a3a7",
};
const PARTY_ORDER_LR = ["SF", "LAB", "SNP", "PC", "GRN", "SDLP", "APNI", "LIB", "NIO", "OTH", "UUP", "DUP", "CON", "REF"];
const FAMS = ["LAB", "CON", "LIB", "SNP", "PC", "REF", "GRN", "NI", "OTH"];
const HEX_ELECTIONS = { 2010: "2010", 2015: "2010", 2017: "2010", 2019: "2010", 2024: "2024" };

const state = { id: "2024", dispro: "gallagher", strength: "votes", bonus: new Set(["CON", "LAB", "LIB", "SNP", "REF"]), hexMetric: "winner", hexParty: "LAB", hexSel: null };
let D; let E = []; const A = new Map();

// ---------- hjelpere ----------
const info = (k) => D.parties[k] ?? D.families[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() ? DARK[k] : info(k).color) ?? "#999";
const fam = (k) => D.parties[k]?.family ?? k;
const swatch = (k) => swatchHtml(color(k));
const label = (id) => A.get(id).e.label;
const shortLabel = (id) => ({ "1974F": "feb. 74", "1974O": "okt. 74" }[id] ?? id);
const ids = () => E.map((e) => e.id);
const byFamily = (o) => { const t = {}; for (const [k, n] of Object.entries(o)) t[fam(k)] = (t[fam(k)] || 0) + n; return t; };
const sortLR = (keys) => [...keys].sort((a, b) => PARTY_ORDER_LR.indexOf(a) - PARTY_ORDER_LR.indexOf(b));

function analyze(e) {
  const votes = nationalVotes(e);
  const seats = actualSeats(e);
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const forPure = { ...votes };
  delete forPure.OTH;
  const pure = highestAverages(forPure, e.cons.length, { method: "sainte-lague", firstDivisor: 1 });
  let moved = 0;
  for (const k of new Set([...Object.keys(seats), ...Object.keys(pure)])) moved += Math.max(0, (seats[k] || 0) - (pure[k] || 0));
  let lost = 0; let majority = 0; let electorate = 0;
  for (const c of e.cons) {
    const vs = Object.values(c.votes).sort((a, b) => b - a);
    if (c.valid) {
      lost += c.valid - vs[0];
      if (vs[0] / c.valid > 0.5) majority += 1;
      electorate += c.electorate;
    }
  }
  const fv = byFamily(votes);
  const fs = byFamily(seats);
  const enp = (o, t) => 1 / Object.values(o).reduce((a, n) => a + (n / t) ** 2, 0);
  const nations = {};
  const withEl = e.cons.filter((c) => c.electorate > 0); // kretser uten motkandidat mangler velgertall
  for (const c of withEl) {
    const n = ["WAL", "SCO", "NI"].includes(c.region) ? c.region : "ENG";
    nations[n] = nations[n] || { el: 0, n: 0 };
    nations[n].el += c.electorate;
    nations[n].n += 1;
  }
  const avg = withEl.reduce((a, c) => a + c.electorate, 0) / withEl.length;
  const weight = Object.fromEntries(Object.entries(nations).map(([k, v]) => [k, avg / (v.el / v.n)]));
  return {
    e, votes, seats, total, pure, moved, fv, fs,
    gallagher: gallagher(votes, seats),
    lost: (lost / total) * 100,
    majority: (majority / e.cons.length) * 100,
    turnout: (total / electorate) * 100,
    enpV: enp(fv, total), enpS: enp(fs, e.cons.length),
    weight,
  };
}

// ---------- årvelgere ----------
function buildPickers() {
  document.querySelectorAll("[data-picker]").forEach((host) => {
    const only = host.dataset.picker === "hex" ? Object.keys(HEX_ELECTIONS) : null;
    host.innerHTML = "";
    for (const e of E) {
      if (only && !only.includes(e.id)) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = e.label;
      b.dataset.id = e.id;
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => setElection(e.id));
      host.appendChild(b);
    }
  });
}
function syncPickers() {
  document.querySelectorAll("[data-picker] button").forEach((b) => {
    b.setAttribute("aria-selected", b.dataset.id === state.id);
    b.tabIndex = b.dataset.id === state.id ? 0 : -1;
  });
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = label(state.id); });
  document.querySelectorAll("[data-picker]").forEach((host) => {
    const b = host.querySelector(`[data-id="${state.id}"]`);
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  });
}
function setElection(id) {
  state.id = id;
  syncPickers();
  renderYear();
  renderRegions();
  renderHex();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const last = A.get("2024");
  const wrong = list.filter((a) => {
    const v = Object.keys(a.fv).filter((k) => k !== "OTH").sort((x, y) => a.fv[y] - a.fv[x])[0];
    const s = Object.keys(a.fs).sort((x, y) => a.fs[y] - a.fs[x])[0];
    return v !== s;
  });
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Gallagher-indeks 2024", fmt.dec1(last.gallagher), `høyeste i perioden; Norge 2025: 4,1`),
    kpi("Labour 2024", `${fmt.dec1((last.fv.LAB / last.total) * 100)} → ${fmt.dec1((last.fs.LAB / last.e.cons.length) * 100)} %`, "stemmeandel → seteandel"),
    kpi("Valgt med flertall lokalt", `${Math.round(last.majority)} %`, "av parlamentsmedlemmene i 2024"),
    kpi("«Feil» vinner", wrong.map((a) => a.e.label).join(" og "), "flest stemmer, men færrest seter"),
  ].join("");
}

// ---------- ett valg ----------
function displayRows(a) {
  const keys = sortLR(new Set([...Object.keys(a.votes), ...Object.keys(a.seats), ...Object.keys(a.pure)]));
  return keys.map((k) => ({ k, v: a.votes[k] || 0, s: a.seats[k] || 0, p: a.pure[k] || 0 }))
    .filter((r) => r.s > 0 || r.v / a.total >= 0.004);
}

function renderYear() {
  const a = A.get(state.id);
  const e = a.e;
  const largest = Object.keys(a.seats).sort((x, y) => a.seats[y] - a.seats[x])[0];
  const lv = (a.votes[largest] / a.total) * 100;
  const ls = (a.seats[largest] / e.cons.length) * 100;
  const need = Math.floor(e.cons.length / 2) + 1;
  document.getElementById("year-kpis").innerHTML = [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "moderat skjevhet" : a.gallagher < 12 ? "høy skjevhet" : "svært høy skjevhet"),
    kpi("Omfordelte seter", a.moved, `av ${e.cons.length} sammenlignet med proporsjonal fordeling`),
    kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(lv)} → ${fmt.dec1(ls)} %`, a.seats[largest] >= need ? `rent flertall (${a.seats[largest]} av ${need} nødvendige)` : `ikke flertall (${a.seats[largest]} av ${need} nødvendige)`),
    kpi("Valgdeltakelse", fmt.pct(a.turnout), `${Math.round(a.majority)} % av setene vunnet med over halvparten`),
  ].join("");

  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: PARTY_ORDER_LR, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: a.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Proporsjonalt" });
  const keys = sortLR(new Set([...Object.keys(a.seats), ...Object.keys(a.pure)]));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)} ${a.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("")
    + '<span class="muted">(faktisk / proporsjonalt)</span>';

  renderBars(a);
  renderVotesPerSeat(a);
  renderTable(a);
}

function renderBars(a) {
  const el = document.getElementById("bars");
  const rows = displayRows(a);
  const w = widthOf(el);
  const rowH = 30;
  const m = { l: 64, r: 64, t: 6, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(r.v / a.total, r.s / a.e.cons.length)) * 100;
  const x = d3.scaleLinear().domain([0, Math.max(10, Math.ceil(max / 10) * 10)]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 5, x((r.v / a.total) * 100) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 16, x((r.s / a.e.cons.length) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.k === "OTH" ? "" : r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>
      ${ttRow("Stemmer", `${fmt.int(r.v)} (${fmt.pct((r.v / a.total) * 100)})`)}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / a.e.cons.length) * 100)})`)}${r.k === "OTH" ? "" : ttRow("Proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
}

function renderVotesPerSeat(a) {
  const el = document.getElementById("vps");
  const rows = displayRows(a).filter((r) => r.k !== "OTH" && r.v / a.total >= 0.005)
    .map((r) => ({ ...r, vps: r.s ? r.v / r.s : null }))
    .sort((x, y) => (y.vps ?? y.v) - (x.vps ?? x.v));
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 64, r: 150, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.vps ?? r.v)]).nice().range([m.l, w - m.r]);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 3 : 6).tickFormat((d) => fmt.int(d))).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 5, x(r.vps ?? r.v) - x(0), 15))
    .attr("fill", (r) => color(r.k)).attr("opacity", (r) => (r.vps ? 1 : 0.35));
  g.append("text").attr("x", (r) => x(r.vps ?? r.v) + 6).attr("y", 17).attr("class", "label tabular")
    .text((r) => (r.vps ? `${fmt.int(r.vps)} per sete` : `${fmt.int(r.v)} stemmer, 0 seter`));
}

function renderTable(a) {
  const rows = displayRows(a).sort((x, y) => y.s - x.s || y.v - x.v);
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer</th><th>%</th><th>Seter</th><th>%</th><th>Proporsjonalt</th><th>Stemmer per sete</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${swatch(r.k)}${escapeHtml(info(r.k).name)}</td><td>${fmt.int(r.v)}</td><td>${fmt.dec1((r.v / a.total) * 100)}</td><td>${r.s}</td><td>${fmt.dec1((r.s / a.e.cons.length) * 100)}</td><td>${r.k === "OTH" ? "–" : r.p}</td><td>${r.s ? fmt.int(r.v / r.s) : "–"}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td>${fmt.int(a.total)}</td><td>100</td><td>${a.e.cons.length}</td><td>100</td><td></td><td></td></tr></tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { title: "Gallagher-indeksen", desc: "0 betyr at seteandelene speiler stemmeandelene perfekt. Høyere tall betyr større skjevhet.", series: () => [{ name: "Gallagher", color: cssVar("--accent"), get: (a) => a.gallagher }], f: (d) => fmt.dec1(d) },
  enp: { title: "Effektivt antall partier", desc: "Hvor mange like store partier stemmene og setene tilsvarer. Når de to linjene glir fra hverandre, betyr det at valgordningen samler setene på færre partier enn velgerne har stemt på.", series: () => [{ name: "Stemmer", color: cssVar("--accent"), get: (a) => a.enpV }, { name: "Seter", color: cssVar("--text-3"), get: (a) => a.enpS, dashed: true }], f: (d) => fmt.dec1(d) },
  majority: { title: "Parlamentsmedlemmer valgt med over halvparten av stemmene", desc: "Andelen valgkretser der vinneren fikk mer enn 50 prosent. Resten vant med et relativt flertall: flere stemte mot vinneren enn for.", series: () => [{ name: "Andel kretser", color: cssVar("--accent"), get: (a) => a.majority }], f: (d) => `${Math.round(d)} %` },
  lost: { title: "Stemmer uten effekt", desc: "Andelen av alle stemmer som gikk til kandidater som tapte i sin krets.", series: () => [{ name: "Stemmer på tapere", color: cssVar("--accent"), get: (a) => a.lost }], f: (d) => `${Math.round(d)} %` },
};
function renderDispro() {
  const cfg = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = cfg.title;
  document.getElementById("dispro-desc").textContent = cfg.desc;
  const series = cfg.series().map((s) => ({ ...s, values: [...A.values()].map((a) => ({ x: a.e.id, y: s.get(a) })) }));
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), xLabel: label, axisLabel: shortLabel, series, yFormat: cfg.f, tip,
    yDomain: [0, state.dispro === "majority" || state.dispro === "lost" ? 100 : null],
    onClick: (id) => { setElection(id); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
  document.getElementById("dispro-legend").innerHTML = series.length > 1 ? series.map((s) => `<span>${swatchHtml(s.color)}${s.name}</span>`).join("") : "";
}

function renderDuel() {
  const el = document.getElementById("duel-chart");
  const rows = [...A.values()].map((a) => {
    const n = a.e.cons.length;
    const r = { id: a.e.id, v: { CON: (a.fv.CON / a.total) * 100, LAB: (a.fv.LAB / a.total) * 100 }, s: { CON: (a.fs.CON / n) * 100, LAB: (a.fs.LAB / n) * 100 }, n: { CON: a.fs.CON, LAB: a.fs.LAB } };
    r.flip = (r.v.CON > r.v.LAB) !== (r.s.CON > r.s.LAB);
    return r;
  });
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: 12, t: 24, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(rows.map((r) => r.id)).range([m.l, w - m.r]).padding(0.2);
  const y = d3.scaleLinear().domain([10, 70]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const every = w > 900 ? 1 : w > 480 ? 2 : 4;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(rows.map((r) => r.id).filter((_, i) => i % every === 0)).tickFormat(shortLabel));
  svg.append("g").selectAll("rect").data(rows.filter((r) => r.flip)).join("rect")
    .attr("x", (r) => x(r.id) - (x.step() * x.padding()) / 2).attr("width", x.step()).attr("y", m.t).attr("height", h - m.t - m.b)
    .attr("fill", cssVar("--warn")).attr("opacity", 0.12);
  svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.id)},0)`);
  for (const [p, off] of [["LAB", 0.32], ["CON", 0.68]]) {
    const cx = x.bandwidth() * off;
    g.append("line").attr("x1", cx).attr("x2", cx).attr("y1", (r) => y(r.v[p])).attr("y2", (r) => y(r.s[p])).attr("stroke", color(p)).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.v[p])).attr("r", 4.5).attr("fill", cssVar("--surface")).attr("stroke", color(p)).attr("stroke-width", 2);
    g.append("circle").attr("cx", cx).attr("cy", (r) => y(r.s[p])).attr("r", 4.5).attr("fill", color(p)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  }
  g.append("rect").attr("width", x.bandwidth()).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${label(r.id)}</div>
      ${ttRow(`${swatch("CON")}Con`, `${fmt.pct(r.v.CON)} → ${r.n.CON} seter (${fmt.pct(r.s.CON)})`)}
      ${ttRow(`${swatch("LAB")}Lab`, `${fmt.pct(r.v.LAB)} → ${r.n.LAB} seter (${fmt.pct(r.s.LAB)})`)}
      ${r.flip ? '<div style="margin-top:4px">Partiet med flest stemmer fikk færrest seter.</div>' : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("duel-legend").innerHTML = `<span>${swatch("CON")}Conservatives</span><span>${swatch("LAB")}Labour</span><span>○ stemmeandel</span><span>● seteandel</span>`;
}

function renderBonusChips() {
  const host = document.getElementById("bonus-chips");
  const list = ["LAB", "CON", "LIB", "SNP", "PC", "REF", "GRN"];
  host.innerHTML = list.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${state.bonus.has(k)}">${swatch(k)}${info(k).short}</button>`).join("");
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
  const series = [...state.bonus].map((k) => ({
    name: info(k).short, color: color(k),
    values: [...A.values()].map((a) => ({ x: a.e.id, y: a.fv[k] ? ((a.fs[k] || 0) / a.e.cons.length - a.fv[k] / a.total) * 100 : null })),
  }));
  lineChart(document.getElementById("bonus-chart"), { xs: ids(), xLabel: label, axisLabel: shortLabel, series, zero: true, height: 320, tip, yFormat: (d, t) => (t ? `${fmt.pp(d)} pp` : `${d > 0 ? "+" : ""}${fmt.int(d)}`) });
}

function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const rows = [...A.values()].map((a) => {
    const src = useSeats ? a.fs : a.fv;
    const tot = useSeats ? a.e.cons.length : a.total;
    const o = { id: a.e.id };
    for (const k of FAMS) o[k] = ((src[k] || 0) / tot) * 100;
    return o;
  });
  const keys = ["LAB", "SNP", "PC", "GRN", "LIB", "NI", "OTH", "REF", "CON"];
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 340;
  const m = { l: 40, r: w > 560 ? 54 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(rows.map((r) => r.id)).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", d3.area().x((d) => x(d.data.id)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.2);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 5 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(rows.map((r) => r.id).filter((_, i) => i % step === 0 || i === rows.length - 1)).tickFormat(shortLabel));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] }))
      .filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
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

// ---------- regioner ----------
function renderRegions() {
  const a = A.get(state.id);
  const regs = regionVotes(a.e);
  const host = document.getElementById("region-grid");
  host.innerHTML = "";
  for (const code of Object.keys(D.regions)) {
    const r = regs[code];
    if (!r) continue;
    const fv = byFamily(r.votes);
    const fs = byFamily(r.seats);
    const tot = Object.values(fv).reduce((p, q) => p + q, 0);
    const keys = FAMS.filter((k) => (fv[k] || 0) / tot >= 0.03 || fs[k]);
    const card = document.createElement("div");
    card.className = "card region-card";
    card.innerHTML = `<h3>${escapeHtml(D.regions[code])}</h3><div class="sub">${r.n} seter</div>`;
    host.appendChild(card);
    const w = widthOf(card, 240) - 28;
    const rowH = 22;
    const m = { l: 52, r: 44 };
    const h = keys.length * rowH + 2;
    const svg = d3.select(card).append("svg").attr("viewBox", `0 0 ${w} ${h}`);
    const x = d3.scaleLinear().domain([0, 100]).range([m.l, w - m.r]);
    const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    g.append("text").attr("x", m.l - 6).attr("y", 14).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => info(k).short);
    g.append("path").attr("d", (k) => roundedBar(x(0), 3, x(((fv[k] || 0) / tot) * 100) - x(0), 7)).attr("fill", (k) => color(k)).attr("opacity", 0.42);
    g.append("path").attr("d", (k) => roundedBar(x(0), 11, x(((fs[k] || 0) / r.n) * 100) - x(0), 7)).attr("fill", (k) => color(k));
    g.append("text").attr("x", w - m.r + 6).attr("y", 14).attr("class", "label tabular").style("font-size", "11px").text((k) => `${fs[k] || 0}`);
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(k)}${escapeHtml(info(k).name)} · ${escapeHtml(D.regions[code])}</div>
        ${ttRow("Stemmer", fmt.pct(((fv[k] || 0) / tot) * 100))}${ttRow("Seter", `${fs[k] || 0} av ${r.n} (${fmt.pct(((fs[k] || 0) / r.n) * 100)})`)}`, ev))
      .on("pointerleave", () => tip.hide());
  }
}

function renderNations() {
  const names = { ENG: "England", SCO: "Skottland", WAL: "Wales", NI: "Nord-Irland" };
  const colors = isDark() ? { ENG: "#c9c6bf", SCO: "#6aa9ef", WAL: "#e46a6a", NI: "#62c48e" } : { ENG: "#55534e", SCO: "#1f64b8", WAL: "#c0392b", NI: "#1e8a4f" };
  const series = Object.keys(names).map((k) => ({ name: names[k], color: colors[k], values: [...A.values()].map((a) => ({ x: a.e.id, y: a.weight[k] ?? null })) }));
  lineChart(document.getElementById("nation-chart"), { xs: ids(), xLabel: label, axisLabel: shortLabel, series, height: 260, refLine: 1, yDomain: [0.6, 1.35], yFormat: (d) => `${fmt.dec2(d)}×`, tip });
  document.getElementById("nation-legend").innerHTML = series.map((s) => `<span>${swatchHtml(s.color)}${s.name}</span>`).join("");
}

// ---------- sekskantkart ----------
let HEX = {};
async function loadHex(set) {
  if (!HEX[set]) HEX[set] = await fetch(`data/hex-${set}.json`).then((r) => r.json());
  return HEX[set];
}
function renderHexChips() {
  const host = document.getElementById("hex-chips");
  host.hidden = state.hexMetric !== "share";
  const list = ["LAB", "CON", "LIB", "REF", "GRN", "SNP", "PC"];
  host.innerHTML = list.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.hexParty}">${swatch(k)}${info(k).short}</button>`).join("");
}
function hexFill(c, metric, scale) {
  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  const vs = Object.values(c.votes).sort((p, q) => q - p);
  if (metric === "winner") return color(c.winner);
  if (metric === "winshare") return d3.interpolateRgb(neutral, color(c.winner))(Math.min(1, Math.max(0.15, (vs[0] / c.valid - 0.25) / 0.45)));
  if (metric === "margin") {
    const t = Math.min(1, ((vs[0] - (vs[1] || 0)) / c.valid) / 0.4);
    return (isDark() ? d3.interpolateRgb("#84b9f3", "#1d2a3a") : d3.interpolateRgb("#0f4a96", "#cce3fd"))(t);
  }
  return d3.interpolateRgb(neutral, color(state.hexParty))(Math.min(1, ((c.votes[state.hexParty] || 0) / c.valid) / scale));
}
async function renderHex() {
  const host = document.getElementById("hexmap");
  const set = HEX_ELECTIONS[state.id];
  const legend = document.getElementById("hex-legend");
  if (!set) {
    host.innerHTML = `<div class="hex-empty">Kartet finnes bare for valgene 2010–2024. Velg et av dem over.<br><span class="small">Valgt nå: ${label(state.id)}</span></div>`;
    legend.innerHTML = "";
    return;
  }
  const a = A.get(state.id);
  const hex = await loadHex(set);
  const cons = new Map(a.e.cons.map((c) => [c.id, c]));
  document.getElementById("hex-list").innerHTML = a.e.cons.map((c) => `<option value="${escapeHtml(c.name)}"></option>`).join("");
  const pts = Object.entries(hex.hexes).map(([id, [q, r]]) => ({ id, q, r }));
  const sx = (p) => Math.sqrt(3) * (p.q + ((p.r & 1) ? 0.5 : 0));
  const sy = (p) => -1.5 * p.r;
  const xs = d3.extent(pts, sx);
  const ys = d3.extent(pts, sy);
  const W = 520;
  const s = W / (xs[1] - xs[0] + 2);
  const H = (ys[1] - ys[0] + 2) * s;
  host.innerHTML = "";
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Sekskantkart over valgkretser");
  const R = s * 0.97;
  const hexPath = d3.range(6).map((i) => { const ang = (Math.PI / 3) * i + Math.PI / 6; return [R * Math.cos(ang), R * Math.sin(ang)]; });
  const d = `M${hexPath.map((p) => p.join(",")).join("L")}Z`;
  const shares = a.e.cons.map((c) => (c.votes[state.hexParty] || 0) / c.valid).filter((v) => v > 0).sort(d3.ascending);
  const scale = Math.max(0.1, d3.quantile(shares, 0.98) || 0.5);
  svg.selectAll("path").data(pts.filter((p) => cons.has(p.id))).join("path")
    .attr("class", (p) => `hex${p.id === state.hexSel ? " selected" : ""}`)
    .attr("d", d).attr("transform", (p) => `translate(${(sx(p) - xs[0] + 1) * s},${(sy(p) - ys[0] + 1) * s})`)
    .attr("fill", (p) => hexFill(cons.get(p.id), state.hexMetric, scale))
    .on("pointerenter pointermove", (ev, p) => {
      const c = cons.get(p.id);
      const top = Object.entries(c.votes).sort((x, y) => y[1] - x[1]).slice(0, 3);
      tip.show(`<div class="tt-title">${escapeHtml(c.name)}</div>${top.map(([k, n]) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct((n / c.valid) * 100))).join("")}`, ev);
    })
    .on("pointerleave", () => tip.hide())
    .on("click", (_, p) => { state.hexSel = p.id; renderHex(); });
  svg.select("path.selected").raise();

  const neutral = isDark() ? "#2c2e33" : "#eeece6";
  if (state.hexMetric === "winner") {
    const seats = actualSeats(a.e);
    legend.innerHTML = `<div class="legend-row">${sortLR(Object.keys(seats)).map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)} ${seats[k]}</span>`).join("")}</div>`;
  } else if (state.hexMetric === "winshare") {
    legend.innerHTML = `<p class="small muted" style="margin:6px 0 0">Vinnerpartiets farge. Lys: vant med 25–35 prosent. Mørk: vant med 70 prosent eller mer.</p>`;
  } else if (state.hexMetric === "margin") {
    const g = isDark() ? ["#84b9f3", "#1d2a3a"] : ["#0f4a96", "#cce3fd"];
    legend.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${g[0]},${g[1]})"></div><div class="grad-labels"><span>knapp seier</span><span>40 prosentpoeng eller mer</span></div>`;
  } else {
    legend.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral},${color(state.hexParty)})"></div><div class="grad-labels"><span>0 %</span><span>${Math.round(scale * 100)} % eller mer</span></div>`;
  }
  renderHexDetail(cons);
}
function renderHexDetail(cons) {
  const c = state.hexSel && cons.get(state.hexSel);
  const name = document.getElementById("hex-name");
  const sub = document.getElementById("hex-sub");
  const el = document.getElementById("hex-bars");
  const note = document.getElementById("hex-note");
  if (!c) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk etter et navn."; el.innerHTML = ""; note.textContent = ""; return; }
  const rows = Object.entries(c.votes).sort((x, y) => y[1] - x[1]);
  const vs = rows.map((r) => r[1]);
  name.textContent = `${c.name} ${label(state.id)}`;
  sub.textContent = `${D.regions[c.region]} · ${fmt.int(c.electorate)} stemmeberettigede · valgdeltakelse ${fmt.pct((c.valid / c.electorate) * 100)}`;
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 64, r: 120 };
  const h = rows.length * rowH + 4;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, vs[0] / c.valid]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").attr("class", (d, i) => (i === 0 ? "label-strong" : "label")).text(([k]) => info(k).short);
  g.append("path").attr("d", ([, n]) => roundedBar(x(0), 5, x(n / c.valid) - x(0), 15)).attr("fill", ([k]) => color(k));
  g.append("text").attr("x", ([, n]) => x(n / c.valid) + 6).attr("y", 17).attr("class", "label tabular").text(([, n]) => `${fmt.pct((n / c.valid) * 100)} · ${fmt.int(n)}`);
  const lost = c.valid - vs[0];
  note.textContent = `Vinneren fikk ${fmt.pct((vs[0] / c.valid) * 100)} av stemmene og vant med ${fmt.int(vs[0] - (vs[1] || 0))} stemmer. ${fmt.int(lost)} stemmer (${fmt.pct((lost / c.valid) * 100)}) gikk til tapende kandidater.`;
}

// ---------- simulator ----------
const sim = {};
function renderSim() {
  const a = A.get(sim.year.value);
  const rules = { system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, amsShare: +sim.ams.value / 100 };
  sim.thrOut.textContent = `${fmt.dec1(+sim.thr.value)} %`;
  sim.amsOut.textContent = `${sim.ams.value} %`;
  sim.amsWrap.hidden = rules.system !== "ams";
  sim.method.disabled = rules.system === "fptp";
  sim.thr.disabled = rules.system === "fptp";
  sim.hint.textContent = {
    fptp: "Det faktiske resultatet.",
    national: "Som i Nederland og Israel: hele landet er én valgkrets.",
    regional: "Som Storbritannias valg til Europaparlamentet 1999–2019: tolv regioner med lister.",
    ams: `Alle ${a.e.cons.length} valgkretsene beholdes, og regionene får i tillegg listeseter som kompenserer for skjevheten.`,
  }[rules.system];
  const res = simulate(a.e, rules);
  const seats = res.seats;
  const need = Math.floor(res.total / 2) + 1;
  const largest = Object.keys(seats).sort((p, q) => seats[q] - seats[p])[0];
  const g = gallagher(a.votes, seats);
  sim.kpis.innerHTML = [
    kpi("Gallagher", fmt.dec1(g), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(largest).short})`, `${seats[largest]} seter`, seats[largest] >= need ? `rent flertall (${need} trengs)` : `ikke flertall (${need} trengs)`),
    kpi("Seter i alt", res.total, rules.system === "ams" ? `${res.total - a.e.cons.length} listeseter` : "som i dag"),
  ].join("");
  const common = { order: PARTY_ORDER_LR, color, label: (k) => info(k).name, tip };
  hemicycle(sim.hemi, { ...common, seats, caption: "Simulert" });
  const keys = sortLR(new Set([...Object.keys(a.seats), ...Object.keys(seats), ...Object.keys(a.votes).filter((k) => a.votes[k] / a.total >= 0.005)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th><th>Simulert %</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(((a.votes[k] || 0) / a.total) * 100)}</td><td>${a.seats[k] || 0}</td><td><strong>${seats[k] || 0}</strong></td><td>${fmt.dec1(((seats[k] || 0) / res.total) * 100)}</td></tr>`).join("")}
    </tbody></table>`;
  const actual = [...A.values()].map((x) => ({ x: x.e.id, y: x.gallagher }));
  const simulated = [...A.values()].map((x) => ({ x: x.e.id, y: gallagher(x.votes, simulate(x.e, rules).seats) }));
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), xLabel: label, axisLabel: shortLabel, tip, height: 260, yFormat: (d) => fmt.dec1(d), yDomain: [0, null],
    series: [{ name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: actual }, { name: "Simulert", color: cssVar("--accent"), values: simulated }],
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "ams", "hint", "kpis", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.amsOut = document.getElementById("sim-ams-out");
  sim.amsWrap = document.getElementById("sim-ams-wrap");
  sim.hemi = document.getElementById("sim-hemi");
  sim.year.innerHTML = [...E].reverse().map((e) => `<option value="${e.id}">${e.label}</option>`).join("");
  sim.system.value = "regional";
  for (const el of [sim.year, sim.system, sim.method, sim.thr, sim.ams]) el.addEventListener("input", renderSim);
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderYear(); renderDispro(); renderDuel(); renderBonus(); renderStrength();
  renderRegions(); renderNations(); renderHex(); renderSim();
}

async function main() {
  D = await fetch("data/uk.json").then((r) => r.json());
  E = D.elections.map(parseElection);
  for (const e of E) A.set(e.id, analyze(e));
  buildPickers();
  syncPickers();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  bindSeg("hexmetric", (v) => { state.hexMetric = v; renderHexChips(); renderHex(); });
  document.getElementById("hex-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    state.hexParty = b.dataset.k;
    renderHexChips();
    renderHex();
  });
  document.getElementById("hex-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    const c = A.get(state.id).e.cons.find((x) => x.name.toLowerCase() === q) || A.get(state.id).e.cons.find((x) => x.name.toLowerCase().startsWith(q));
    if (c) { state.hexSel = c.id; ev.target.value = ""; renderHex(); }
  });
  renderBonusChips();
  renderHexChips();
  initSim();
  renderAll();
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderBonusChips(); renderHexChips(); renderAll(); });
}

main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});

