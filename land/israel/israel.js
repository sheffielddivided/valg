// Israel-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { allocate, historicRules, wasted, byFamily } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { HOY: "#4f7fd0", ULT: "#a88c72", ARA: "#a46fc8", AND: "#8a8a8a" };
const GROUPS = { J: "Jødiske tettsteder", M: "Blandede byer", A: "Arabiske tettsteder", V: "Bosetninger på Vestbredden" };
const GROUP_COLORS = { J: "#1f6fd6", M: "#7a6a00", A: "#7d3fa1", V: "#d9480f" };
const GROUP_DARK = { J: "#6ba6ff", M: "#d6c34a", A: "#c08ae0", V: "#ff8a4c" };
const LAST = "2026";
const state = { id: LAST, mapId: LAST, dispro: "gallagher", strength: "votes", map: { metric: "winner", fam: "HOY", sel: null } };
let D; let T; let topo; const A = new Map(); let ORDER;

const fam = (k) => D.familier[k];
const fcolor = (k) => (isDark() && DARK[k]) || fam(k).farge;
const gcolor = (g) => (isDark() ? GROUP_DARK : GROUP_COLORS)[g];
const shortFam = (k) => fam(k).navn.replace(/ \(.*\)$/, "");
const ids = () => D.valg.map((e) => e.id);
const E = (id) => A.get(id).e;
const lab = (id) => A.get(id).e.label;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#e6e3dc");
const pct = (n, d) => (n / d) * 100;
const thrFmt = (t) => fmt.dec2(t).replace(/,?0+$/, "");

function analyze(e) {
  const v = Object.fromEntries(e.lister.map((l) => [l.id, l.stemmer]));
  const s = Object.fromEntries(e.lister.map((l) => [l.id, l.seter]));
  const inK = e.lister.filter((l) => l.seter);
  const sorted = [...inK].sort((a, b) => b.seter - a.seter);
  let c = 0; let minMaj = 0;
  for (const l of sorted) { c += l.seter; minMaj++; if (c > 60) break; }
  const top = sorted[0];
  return { e, gallagher: gallagher(v, s), parties: inK.length, minMaj, top, topShare: pct(top.stemmer, e.gyldige), lost: wasted(e), turnout: e.deltakelse ?? null, fam: byFamily(e) };
}

// ---------- årvelgere ----------
function sync() {
  for (const [name, val] of [["main", state.id], ["map", state.mapId]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.id === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = lab(state.id); });
  document.querySelectorAll(".map-year-out").forEach((el) => { el.textContent = lab(state.mapId); });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(id) {
  state.id = id;
  if (T?.valg.some((v) => v.id === id)) { state.mapId = id; if (mp) { drawMap(); renderGroups(); } }
  sync();
  renderYear();
}

// ---------- toppen ----------
function renderHero() {
  const list = [...A.values()];
  const a = A.get(LAST);
  const maxLost = list.reduce((p, q) => (q.lost > p.lost ? q : p));
  kpiHost("hero-kpis", [
    kpi(`Gallagher-indeks, snitt 1949–${LAST}`, fmt.dec1(d3.mean(list, (x) => x.gallagher)), `laveste ${fmt.dec1(d3.min(list, (x) => x.gallagher))}, høyeste ${fmt.dec1(d3.max(list, (x) => x.gallagher))} (apr. 2019)`),
    kpi("Sperregrense", "3,25 %", "fra 2015; 1 % fram til 1988"),
    kpi("Stemmer uten sete", `${fmt.dec1(a.lost)} %`, maxLost === a ? `i ${LAST}, mest ved noe valg` : `i ${LAST}; mest i ${maxLost.e.label} (${fmt.dec1(maxLost.lost)} %)`),
    kpi("Lister i Knesset", `${d3.min(list, (x) => x.parties)}–${d3.max(list, (x) => x.parties)}`, `${a.parties} i ${LAST}; minst ${a.minMaj} trengs for flertall`),
  ]);
}

// ---------- ett valg ----------
function famSeats(e, res) { const o = {}; for (const l of e.lister) if (res[l.id]) o[l.familie] = (o[l.familie] || 0) + res[l.id]; return o; }
function renderYear() {
  const a = A.get(state.id);
  const e = a.e;
  const method = { dhondt: e.år >= 1973 ? "Bader-Ofer (d'Hondt)" : "d'Hondt", hare: "største brøk (Hare)" }[e.regler.metode];
  document.getElementById("rules-note").textContent = `${e.label} (${e.knesset}. Knesset): 120 seter fordelt på landsbasis · ${method} · sperregrense ${thrFmt(e.regler.sperregrense)} %.`;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 1.5 ? "svært lav skjevhet" : a.gallagher < 3 ? "lav skjevhet" : "moderat skjevhet"),
    kpi("Lister i Knesset", a.parties, `minst ${a.minMaj} trengs for flertall (61)`),
    kpi("Største liste", `${fmt.dec1(a.topShare)} %`, `${escapeHtml(a.top.navn)}: ${a.top.seter} seter`),
    kpi("Stemmer uten sete", `${fmt.dec1(a.lost)} %`, a.turnout ? `valgdeltakelse ${fmt.dec1(a.turnout)} %` : ""),
  ]);
  const t1 = allocate(e.lister, { threshold: 1, method: e.regler.metode });
  const fa = famSeats(e, Object.fromEntries(e.lister.map((l) => [l.id, l.seter])));
  const f1 = famSeats(e, t1);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: ORDER, color: fcolor, label: (k) => fam(k).navn, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: fa, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: f1, caption: "Med 1 % sperregrense" });
  const keys = ORDER.filter((k) => (fa[k] || 0) + (f1[k] || 0));
  const n1 = Object.values(t1).filter((n) => n).length;
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatchHtml(fcolor(k))}${escapeHtml(shortFam(k))} ${fa[k] || 0} / ${f1[k] || 0}</span>`).join("") + `<span class="muted">(faktisk / 1 %: ${a.parties} / ${n1} lister)</span>`;

  const rows = e.lister.filter((l) => l.stemmer / e.gyldige >= 0.005);
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: Math.min(170, w * 0.36), r: 40, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(r.stemmer / e.gyldige, r.seter / 120)) * 100;
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 5) * 5]).range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  const short = (n) => (n.length > 24 ? `${n.slice(0, 23)}…` : n);
  g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").style("font-size", "11.5px").text((r) => short(r.navn));
  g.append("path").attr("d", (r) => roundedBar(x(0), 3, x(pct(r.stemmer, e.gyldige)) - x(0), 8)).attr("fill", (r) => fcolor(r.familie)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 12, x(pct(r.seter, 120)) - x(0), 8)).attr("fill", (r) => fcolor(r.familie));
  g.append("text").attr("x", w - m.r + 6).attr("y", rowH / 2 + 4).attr("class", "label tabular").text((r) => r.seter);
  const tx = x(e.regler.sperregrense);
  svg.append("line").attr("x1", tx).attr("x2", tx).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-2")).attr("stroke-dasharray", "4 3");
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatchHtml(fcolor(r.familie))}${escapeHtml(r.navn)}</div>${r.navn !== r.orig ? `<div class="small muted">${escapeHtml(r.orig)}</div>` : ""}${ttRow("Stemmer", `${fmt.int(r.stemmer)} (${fmt.pct(pct(r.stemmer, e.gyldige))})`)}${ttRow("Seter", `${r.seter} (${fmt.pct(pct(r.seter, 120))})`)}${ttRow("Med 1 % grense", t1[r.id] || 0)}${ttRow("Partifamilie", escapeHtml(shortFam(r.familie)))}`, ev))
    .on("pointerleave", () => tip.hide());
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Liste</th><th class="l">Familie</th><th>Stemmer</th><th>%</th><th>Seter</th><th>Med 1 %</th></tr></thead><tbody>
    ${e.lister.map((l) => `<tr><td>${swatchHtml(fcolor(l.familie))}${escapeHtml(l.navn)}</td><td class="l">${escapeHtml(shortFam(l.familie))}</td><td>${fmt.int(l.stemmer)}</td><td>${fmt.dec2(pct(l.stemmer, e.gyldige))}</td><td><strong>${l.seter}</strong></td><td>${t1[l.id] || 0}</td></tr>`).join("")}
    <tr class="total"><td>Sum</td><td></td><td>${fmt.int(e.gyldige)}</td><td>100</td><td>120</td><td>120</td></tr></tbody></table>`;
}

// ---------- over tid ----------
const ANN = [{ x: "1977", text: "Likud størst" }, { x: "1992", text: "1,5 %" }, { x: "2006", text: "2 %" }, { x: "2015", text: "3,25 %" }];
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom stemmer og seter på listenivå. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 6] },
  lost: { t: "Stemmer uten sete", d: "Andelen av de gyldige stemmene som gikk til lister som ikke kom over sperregrensen. Stiplet: sperregrensen.", get: (a) => a.lost, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 10], extra: (a) => a.e.regler.sperregrense, extraName: "Sperregrense" },
  parties: { t: "Lister i Knesset", d: "Antall lister som fikk minst ett sete, og (stiplet) hvor mange av de største som trengs for flertall.", get: (a) => a.parties, f: (v) => Math.round(v), dom: [0, 16], extra: (a) => a.minMaj, extraName: "Lister for flertall" },
  largest: { t: "Største liste", d: "Stemmeandelen til listen med flest seter.", get: (a) => a.topShare, f: (v) => `${Math.round(v)} %`, dom: [0, 50] },
  turnout: { t: "Valgdeltakelse", d: "Avgitte stemmer (gyldige og ugyldige) delt på antall stemmeberettigede. Velgerregisteret omfatter også israelere som bor i utlandet, som ikke kan stemme derfra.", get: (a) => a.turnout, f: (v) => `${Math.round(v)} %`, dom: [50, 100] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  const list = [...A.values()];
  const series = [{ name: c.t, color: cssVar("--accent"), values: list.map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }];
  if (c.extra) series.push({ name: c.extraName, color: cssVar("--text-3"), dashed: true, values: list.map((a) => ({ x: a.e.id, y: c.extra(a) })) });
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), xLabel: lab, axisLabel: (id) => lab(id).replace("apr. ", "").replace("sep. ", ""), tip, yFormat: c.f, yDomain: c.dom, annotations: ANN, series,
    onClick: (id) => { setYear(id); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = ORDER;
  const rows = [...A.values()].map((a) => {
    const o = { id: a.e.id };
    for (const k of keys) o[k] = useSeats ? pct(a.fam[k]?.seter || 0, 120) : pct(a.fam[k]?.stemmer || 0, a.e.gyldige);
    return o;
  });
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 360;
  const m = { l: 40, r: w > 560 ? 120 : 12, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(ids()).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.id)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
    .attr("fill", (s) => fcolor(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % (w < 520 ? 6 : 3) === 0 || i === ids().length - 1)).tickFormat((id) => id.slice(0, 4)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => shortFam(s.k).replace("Religiøse sionister og nasjonalistisk høyre", "Rel. sionister/nasj."));
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.id) - px) < Math.abs(x(p.id) - px) ? q : p));
      hl.attr("x1", x(r.id)).attr("x2", x(r.id)).style("opacity", 1);
      tip.show(`<div class="tt-title">${lab(r.id)} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatchHtml(fcolor(k))}${escapeHtml(shortFam(k))}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatchHtml(fcolor(k))}${escapeHtml(fam(k).navn)}</span>`).join("");
}

// ---------- sperregrensen ----------
function renderLost() {
  const el = document.getElementById("lost-chart");
  const list = [...A.values()];
  const w = widthOf(el);
  const h = 300;
  const m = { l: 40, r: 14, t: 12, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ids()).range([m.l, w - m.r]).padding(0.25);
  const y = d3.scaleLinear().domain([0, 10]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % (w < 520 ? 6 : 3) === 0 || i === ids().length - 1)).tickFormat((id) => id.slice(0, 4)));
  // Stablet: lister over 1 % uten sete (farget etter familie) og småLister under 1 %.
  for (const a of list) {
    const e = a.e;
    let y0 = 0;
    const parts = e.lister.filter((l) => !l.seter).sort((p, q) => q.stemmer - p.stemmer);
    const big = parts.filter((l) => l.stemmer / e.gyldige >= 0.01);
    const small = sum(parts.filter((l) => l.stemmer / e.gyldige < 0.01).map((l) => l.stemmer));
    for (const l of [...big, { navn: "Lister under 1 %", familie: null, stemmer: small }]) {
      const v = pct(l.stemmer, e.gyldige);
      if (!v) continue;
      svg.append("rect").attr("x", x(e.id)).attr("width", x.bandwidth()).attr("y", y(y0 + v)).attr("height", y(y0) - y(y0 + v))
        .attr("fill", l.familie ? fcolor(l.familie) : cssVar("--text-3")).attr("opacity", l.familie ? 0.9 : 0.45).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.6)
        .on("pointerenter pointermove", (ev) => tip.show(`<div class="tt-title">${e.label}</div>${ttRow(escapeHtml(l.navn), fmt.pct(v))}${ttRow("Alle uten sete", fmt.pct(a.lost))}${ttRow("Sperregrense", `${thrFmt(e.regler.sperregrense)} %`)}`, ev))
        .on("pointerleave", () => tip.hide());
      y0 += v;
    }
  }
  const line = d3.line().curve(d3.curveStepAfter).x((a, i) => (i === list.length ? w - m.r : x(a.e.id))).y((a) => y(a.e.regler.sperregrense));
  svg.append("path").attr("d", line([...list, list.at(-1)])).attr("fill", "none").attr("stroke", cssVar("--text")).attr("stroke-width", 1.6).attr("stroke-dasharray", "5 3");
  document.getElementById("lost-legend").innerHTML = `<span><i class="key" style="background:${cssVar("--text-3")};opacity:.45"></i>Lister under 1 %</span><span>Farget: lister over 1 % uten sete, etter partifamilie</span><span>Stiplet: sperregrensen</span>`;

  const rows = [];
  for (const a of list) {
    const e = a.e;
    const t1 = allocate(e.lister, { threshold: 1, method: e.regler.metode });
    for (const l of e.lister) if (!l.seter && l.stemmer / e.gyldige >= 0.01) rows.push({ e, l, s1: t1[l.id] || 0 });
  }
  rows.sort((p, q) => q.e.år - p.e.år || q.l.stemmer / q.e.gyldige - p.l.stemmer / p.e.gyldige);
  document.getElementById("under-table").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th class="l">Liste</th><th class="l">Familie</th><th>Stemmer</th><th>%</th><th>Grense</th><th>Seter med 1 %</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.e.label}</td><td class="l">${swatchHtml(fcolor(r.l.familie))}${escapeHtml(r.l.navn)}</td><td class="l">${escapeHtml(shortFam(r.l.familie))}</td><td>${fmt.int(r.l.stemmer)}</td><td>${fmt.dec2(pct(r.l.stemmer, r.e.gyldige))}</td><td>${thrFmt(r.e.regler.sperregrense)} %</td><td><strong>${r.s1}</strong></td></tr>`).join("")}</tbody></table>`;
}

// ---------- tettstedskart ----------
let mp = null;
const MV = () => T.valg.find((v) => v.id === state.mapId);
function famVotes(v, row) {
  const e = E(v.id);
  const out = {};
  row.slice(3).forEach((n, i) => {
    const id = v.lister[i];
    const f = id ? e.lister.find((l) => l.id === id).familie : "AND";
    out[f] = (out[f] || 0) + n;
  });
  return out;
}
function placeColor(code) {
  const v = MV();
  const row = v.data[code];
  if (!row || !row[2]) return neutral();
  if (state.map.metric === "turnout") return row[0] ? d3.interpolateViridis(Math.max(0, Math.min(1, (pct(row[1], row[0]) - 30) / 60))) : neutral();
  const fv = famVotes(v, row);
  if (state.map.metric === "winner") { const k = Object.keys(fv).filter((f) => f !== "AND").sort((p, q) => fv[q] - fv[p])[0]; return fcolor(k); }
  return d3.interpolateRgb(neutral(), fcolor(state.map.fam))(Math.min(1, pct(fv[state.map.fam] || 0, row[2]) / 80));
}
function buildMap() {
  const host = document.getElementById("il-map");
  host.innerHTML = "";
  const width = Math.round(host.getBoundingClientRect().width) || 420;
  const land = topojson.feature(topo, topo.objects.land).features;
  const il = land.filter((f) => f.id === "376" || f.id === "275");
  const projection = d3.geoMercator().fitWidth(width - 16, { type: "FeatureCollection", features: il });
  const [[, y0], [, y1]] = d3.geoPath(projection).bounds({ type: "FeatureCollection", features: il });
  const height = Math.round(y1 - y0 + 24);
  projection.translate([projection.translate()[0] + 8, projection.translate()[1] - y0 + 12]);
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over tettstedene");
  const g = svg.append("g");
  g.append("g").selectAll("path").data(land).join("path").attr("class", (f) => `land ${f.id === "376" ? "il" : f.id === "275" ? "ps" : ""}`).attr("d", path);
  const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => { g.attr("transform", ev.transform); g.selectAll("circle.sted").attr("r", (d) => d.r / Math.sqrt(ev.transform.k)); });
  svg.call(zoom);
  const dots = g.append("g");
  mp = { svg, g, dots, path, projection, zoom, width, height };
  drawMap();
}
function drawMap() {
  if (!mp) return;
  const v = MV();
  const maxV = d3.max(Object.values(v.data), (r) => r[2]);
  const rScale = d3.scaleSqrt().domain([0, maxV]).range([0.8, mp.width / 26]);
  const pts = Object.keys(v.data).map((code) => { const p = T.steder[code]; const [px, py] = mp.projection([p.lon, p.lat]); return { code, p, x: px, y: py, r: rScale(v.data[code][2]) }; })
    .sort((a, b) => b.r - a.r);
  const k = d3.zoomTransform(mp.svg.node()).k;
  mp.circles = mp.dots.selectAll("circle.sted").data(pts, (d) => d.code).join("circle").attr("class", "sted")
    .attr("cx", (d) => d.x).attr("cy", (d) => d.y).attr("r", (d) => d.r / Math.sqrt(k))
    .on("pointerenter pointermove", (ev, d) => mapTip(ev, d.code)).on("pointerleave", () => tip.hide())
    .on("click", (_, d) => { state.map.sel = d.code; mapRecolor(); });
  document.getElementById("kom-list").innerHTML = pts.map((d) => `<option value="${escapeHtml(d.p.navn)}"></option>`).join("");
  renderMapChips();
  mapRecolor();
}
function mapRecolor() {
  if (!mp) return;
  mp.circles.attr("fill", (d) => placeColor(d.code)).classed("selected", (d) => d.code === state.map.sel);
  mp.circles.filter((d) => d.code === state.map.sel).raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, code) {
  const v = MV();
  const row = v.data[code];
  const p = T.steder[code];
  const fv = famVotes(v, row);
  const top = Object.keys(fv).filter((f) => f !== "AND").sort((a, b) => fv[b] - fv[a]).slice(0, 3);
  tip.show(`<div class="tt-title">${escapeHtml(p.navn)} · ${lab(v.id)}</div><div class="small muted">${GROUPS[p.gruppe]} · ${fmt.int(row[2])} stemmer</div>${top.map((f) => ttRow(`${swatchHtml(fcolor(f))}${escapeHtml(shortFam(f))}`, fmt.pct(pct(fv[f], row[2])))).join("")}${row[0] ? ttRow("Valgdeltakelse", fmt.pct(pct(row[1], row[0]))) : ""}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  const v = MV();
  if (state.map.metric === "winner") {
    const counts = {};
    for (const row of Object.values(v.data)) { const fv = famVotes(v, row); const k = Object.keys(fv).filter((f) => f !== "AND").sort((p, q) => fv[q] - fv[p])[0]; counts[k] = (counts[k] || 0) + 1; }
    lg.innerHTML = `<div class="legend-row">${ORDER.filter((k) => counts[k]).map((k) => `<span>${swatchHtml(fcolor(k))}${escapeHtml(shortFam(k))} (${counts[k]})</span>`).join("")}</div><p class="muted">Tallet i parentes er antall tettsteder. Punktets størrelse viser antall stemmer.</p>`;
  } else if (state.map.metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${fcolor(state.map.fam)})"></div><div class="grad-labels"><span>0 %</span><span>40 %</span><span>80 % eller mer</span></div>`;
  } else {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>30 %</span><span>60 %</span><span>90 %</span></div>`;
  }
}
function mapDetail() {
  const v = MV();
  const code = state.map.sel;
  const row = code && v.data[code];
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-bars");
  const note = document.getElementById("map-note");
  if (!row) { name.textContent = code ? `${T.steder[code].navn}: ingen tall i ${lab(v.id)}` : "Velg et tettsted"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
  const p = T.steder[code];
  const e = E(v.id);
  name.textContent = `${p.navn} · ${lab(v.id)}`;
  sub.textContent = `${GROUPS[p.gruppe]} · ${fmt.int(row[2])} gyldige stemmer${row[0] ? ` · valgdeltakelse ${fmt.dec1(pct(row[1], row[0]))} %` : ""}`;
  const items = v.lister.map((id, i) => ({ l: e.lister.find((l) => l.id === id), n: row[3 + i] })).filter((x) => x.n / row[2] >= 0.01 || x.l.seter).sort((a, b) => b.n - a.n);
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: Math.min(140, w * 0.34), r: 54 };
  const svg = svgIn(el, w, items.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(items, (d) => Math.max(d.n / row[2], d.l.stemmer / e.gyldige)) * 100]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(items).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((d) => (d.l.navn.length > 20 ? `${d.l.navn.slice(0, 19)}…` : d.l.navn));
  g.append("path").attr("d", (d) => roundedBar(x(0), 4, x(pct(d.n, row[2])) - x(0), 10)).attr("fill", (d) => fcolor(d.l.familie));
  g.append("path").attr("d", (d) => roundedBar(x(0), 16, x(pct(d.l.stemmer, e.gyldige)) - x(0), 5)).attr("fill", (d) => fcolor(d.l.familie)).attr("opacity", 0.35);
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((d) => `${fmt.dec1(pct(d.n, row[2]))} %`);
  note.textContent = "Tykk stolpe: andelen i tettstedet. Tynn stolpe: andelen i hele landet. Lister under 1 prosent i tettstedet er utelatt.";
}
function renderMapChips() {
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = ORDER.filter((k) => k !== "AND").map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.fam}">${swatchHtml(fcolor(k))}${escapeHtml(shortFam(k))}</button>`).join("");
}
function groupStats(v) {
  const G = {};
  for (const [code, row] of Object.entries(v.data)) {
    const gp = T.steder[code].gruppe;
    const o = (G[gp] ??= { bzb: 0, vot: 0, val: 0, f: {} });
    o.bzb += row[0] || 0; o.vot += row[1]; o.val += row[2];
    for (const [f, n] of Object.entries(famVotes(v, row))) o.f[f] = (o.f[f] || 0) + n;
  }
  return G;
}
const HEAD = { ARA: "Arab.", VEN: "Sion. v.", ARB: "Arb.", SEN: "Sentr.", HOY: "Høyre", NAS: "Rel. sion.", ULT: "Ultraort.", AND: "Andre" };
function renderGroups() {
  const v = MV();
  const G = groupStats(v);
  const keys = [...ORDER.filter((k) => k !== "AND"), "AND"].filter((k) => Object.values(G).some((o) => (o.f[k] || 0) / o.val >= 0.005));
  document.getElementById("group-table").innerHTML = `<table class="data"><thead><tr><th>Gruppe</th><th>Stemmer</th><th>Deltakelse</th>${keys.map((k) => `<th title="${escapeHtml(fam(k).navn)}">${swatchHtml(fcolor(k))}${HEAD[k]}</th>`).join("")}</tr></thead><tbody>${Object.keys(GROUPS).filter((g) => G[g]).map((g) => `<tr><td>${swatchHtml(gcolor(g))}${GROUPS[g]}</td><td>${fmt.int(G[g].val)}</td><td>${G[g].bzb ? fmt.pct(pct(G[g].vot, G[g].bzb)) : "–"}</td>${keys.map((k) => `<td>${fmt.dec1(pct(G[g].f[k] || 0, G[g].val))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const all = T.valg.map((x) => ({ id: x.id, G: groupStats(x) }));
  lineChart(document.getElementById("group-chart"), {
    xs: all.map((x) => x.id), xLabel: lab, axisLabel: lab, tip, height: 240, yDomain: [30, 90], yFormat: (d) => `${Math.round(d)} %`,
    series: Object.keys(GROUPS).map((g) => ({ name: GROUPS[g], color: gcolor(g), values: all.map((x) => ({ x: x.id, y: x.G[g]?.bzb ? pct(x.G[g].vot, x.G[g].bzb) : null })) })),
    onClick: (id) => { state.mapId = id; sync(); drawMap(); renderGroups(); },
  });
}
async function initMap() {
  [topo, T] = await Promise.all([fetch("data/kart.json").then((r) => r.json()), fetch("data/tettsteder.json").then((r) => r.json())]);
  const picker = document.querySelector('[data-picker="map"]');
  picker.innerHTML = "";
  const mk = T.valg.map((v) => `<button type="button" role="tab" data-id="${v.id}">${lab(v.id)}</button>`).join("");
  picker.innerHTML = mk;
  picker.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (!b) return; state.mapId = b.dataset.id; sync(); drawMap(); renderGroups(); });
  sync();
  bindSeg("mapmetric", (v) => { state.map.metric = v; renderMapChips(); mapRecolor(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.fam = b.dataset.k; renderMapChips(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    if (!q || !mp) return;
    const codes = Object.keys(MV().data);
    const code = codes.find((c) => T.steder[c].navn.toLowerCase() === q) || codes.find((c) => T.steder[c].navn.toLowerCase().includes(q) || T.steder[c].he.includes(ev.target.value.trim()));
    if (!code) return;
    ev.target.value = "";
    state.map.sel = code;
    mapRecolor();
    const p = T.steder[code];
    const [px, py] = mp.projection([p.lon, p.lat]);
    mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(5).translate(-px, -py));
  });
  state.map.sel = "5000";
  buildMap();
  renderGroups();
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ seats: 120, method: sim.method.value, threshold: +sim.thr.value });
function renderSim() {
  const a = A.get(sim.year.value);
  const e = a.e;
  sim.thrOut.textContent = `${thrFmt(+sim.thr.value)} %`;
  const res = allocate(e.lister, simRules());
  const np = Object.values(res).filter((n) => n).length;
  const g = gallagher(Object.fromEntries(e.lister.map((l) => [l.id, l.stemmer])), Object.fromEntries(e.lister.map((l) => [l.id, res[l.id] || 0])));
  const lost = pct(sum(e.lister.filter((l) => !res[l.id]).map((l) => l.stemmer)), e.gyldige);
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(g), `faktisk: ${fmt.dec1(a.gallagher)}`),
    kpi("Lister i Knesset", np, `faktisk: ${a.parties}`),
    kpi("Stemmer uten sete", `${fmt.dec1(lost)} %`, `faktisk: ${fmt.dec1(a.lost)} %`),
  ]);
  const fs = famSeats(e, res);
  const fa = famSeats(e, Object.fromEntries(e.lister.map((l) => [l.id, l.seter])));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${e.lister.filter((l) => l.seter || res[l.id]).map((l) => `<tr><td>${swatchHtml(fcolor(l.familie))}${escapeHtml(l.navn)}</td><td>${fmt.dec2(pct(l.stemmer, e.gyldige))}</td><td>${l.seter}</td><td><strong>${res[l.id] || 0}</strong></td></tr>`).join("")}</tbody></table>
    <p class="small muted" style="margin-top:8px">Partifamilier, faktisk → simulert: ${ORDER.filter((k) => fa[k] || fs[k]).map((k) => `${swatchHtml(fcolor(k))}${escapeHtml(shortFam(k))} ${fa[k] || 0} → <strong>${fs[k] || 0}</strong>`).join(" · ")}</p>`;
  const list = [...A.values()];
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), xLabel: lab, axisLabel: (id) => id.slice(0, 4), tip, height: 260, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, null],
    series: [
      { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: list.map((x) => ({ x: x.e.id, y: x.lost })) },
      { name: "Simulert", color: cssVar("--accent"), values: list.map((x) => { const r = allocate(x.e.lister, simRules()); return { x: x.e.id, y: pct(sum(x.e.lister.filter((l) => !r[l.id]).map((l) => l.stemmer)), x.e.gyldige) }; }) },
    ],
  });
}
function initSim() {
  for (const k of ["year", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...ids()].reverse().map((id) => `<option value="${id}">${lab(id)}</option>`).join("");
  for (const el of [sim.year, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-hist").addEventListener("click", () => { const r = historicRules(E(sim.year.value)); sim.method.value = r.method; sim.thr.value = r.threshold; renderSim(); });
  document.getElementById("sim-reset").addEventListener("click", () => { sim.method.value = "dhondt"; sim.thr.value = 3.25; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderYear(); renderDispro(); renderStrength(); renderLost(); renderSim(); }
async function main() {
  D = await fetch("data/israel.json").then((r) => r.json());
  ORDER = ["ARA", "VEN", "ARB", "SEN", "AND", "HOY", "NAS", "ULT"];
  for (const e of D.valg) A.set(e.id, analyze(e));
  const mainPicker = document.querySelector('[data-picker="main"]');
  mainPicker.innerHTML = ids().map((id) => `<button type="button" role="tab" data-id="${id}">${lab(id)}</button>`).join("");
  mainPicker.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) setYear(b.dataset.id); });
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("il-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (mp) { buildMap(); renderGroups(); } } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (mp) { renderMapChips(); mapRecolor(); renderGroups(); } });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
