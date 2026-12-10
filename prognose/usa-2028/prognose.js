// Presidentvalget i USA 2028: prognosemodell, målinger og Polymarket.
import { initTheme, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { widthOf, svgIn, ttRow, swatchHtml, bindSeg, kpi } from "../../assets/js/figurer.js";
import { snitt, serie, datoer, hovedHypotese } from "../frankrike-2027/snitt.js";
import { prognose, simuler as simulerRaw, nasjonaltSnitt, andelD, lean, toveis, nominasjon, kombiner, prior, malingSd, dager } from "./modell.js";

// Simuleringene er deterministiske, så resultatene kan gjenbrukes når siden tegnes på nytt.
const memo = new Map();
const simuler = (g, sc, opt = {}) => {
  const key = JSON.stringify([sc.map((s) => [s.w, s.snitt, s.sd]), opt]);
  if (!memo.has(key)) memo.set(key, simulerRaw(g, sc, opt));
  return memo.get(key);
};

initTheme();
const tip = tooltip();

const DCOL = "#2f6db5";
const RCOL = "#c8423b";
const state = { scen: "alle", adj: 0, party: "D", shown: 20 };
let D; let NOW; let P; let S; let topo; let mp = null;

const info = (n) => D.kandidater[n] ?? { parti: "", farge: "#9a9a9a" };
const color = (n) => info(n).farge;
const swatch = (n) => swatchHtml(color(n));
const kort = (n) => (n == null ? "en annen" : n.includes(" ") ? n.split(" ").slice(-1)[0].replace(/^Jr\.$/, n.split(" ").slice(-2).join(" ")) : n);
const dFmt = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });
const date = (iso) => dFmt.format(new Date(`${iso}T12:00:00Z`));
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const pctTxt = (x, d = 1) => (x == null ? "–" : `${d ? fmt.dec1(x) : Math.round(x)} %`);
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const margin = (d2p) => 2 * d2p - 100; // margin i to-partistemmer
const marginTxt = (m) => (Math.abs(m) < 0.05 ? "±0" : `${m > 0 ? "D" : "R"}+${fmt.dec1(Math.abs(m))}`);
const probColor = (p) => d3.interpolateRgb(RCOL, DCOL)(p);
const enhet = (id) => D.grunnlag.enheter.find((e) => e.id === id);
const pmParty = () => nominasjon(D.marked.parti.kurser).Democratic;

// ---------- modellen ----------
function scenarier() {
  const sc = P.scenarier.map((s) => ({ ...s, snitt: s.snitt + state.adj }));
  if (state.scen === "alle") return sc;
  const [d, r] = state.scen.split("|");
  return sc.filter((s) => s.d === d && s.r === r).map((s) => ({ ...s, w: 1 }));
}
function run() { S = simuler(D.grunnlag, scenarier()); }
const forventet = () => scenarier().reduce((a, s) => a + s.w * s.snitt, 0) / scenarier().reduce((a, s) => a + s.w, 0);

// Den nasjonale andelen Demokratene trenger for 270 valgmenn når delstatene følger landet uten avvik.
function terskel() {
  const E = D.grunnlag.enheter.map((e) => ({ e, l: lean(e, D.grunnlag) })).sort((a, b) => b.l - a.l);
  let c = 0;
  for (const x of E) { c += x.e.valgmenn; if (c >= 270) return { andel: 50 - x.l, stat: x.e }; }
  return null;
}

// ---------- toppen ----------
function renderHero() {
  const pm = pmParty();
  const ms = P.maling;
  const days = dager(NOW, D.meta.valgdag);
  kpiHost("hero-kpis", [
    kpi("Modellen: Demokratene vinner", pctTxt(S.pD * 100, 0), `Republikanerne ${pctTxt(S.pR * 100, 0)}`),
    kpi("Polymarket: Demokratene vinner", pctTxt(pm * 100, 0), "kursen for partiet, normalisert"),
    kpi("Målingssnitt, D mot R", ms ? marginTxt(margin(ms.snitt)) : "–", ms ? `${ms.antall} målinger fra ${ms.firma} institutter siste år` : ""),
    kpi("Dager til valget", days, date(D.meta.valgdag)),
  ]);
  document.getElementById("status").textContent = `Data hentet ${date(D.meta.hentet.slice(0, 10))} kl. ${D.meta.hentet.slice(11, 16)} UTC · siste måling ${date(D.oppgjor[0].slutt)}`;
  document.getElementById("footer-time").textContent = `Sist oppdatert ${date(D.meta.hentet.slice(0, 10))}.`;
}
function renderSvar() {
  const base = simuler(D.grunnlag, P.scenarier);
  const t = terskel();
  const ms = P.maling;
  const pm = pmParty();
  const lead = (side) => P[side].filter((x) => x.navn).sort((a, b) => b.w - a.w)[0];
  const ld = lead("dem");
  const lr = lead("rep");
  const cards = [
    `<div><h3>${Math.abs(base.pD - 0.5) < 0.08 ? "Jevnt" : base.pD > 0.5 ? "Demokratene er favoritter" : "Republikanerne er favoritter"}</h3><p>Modellen gir Demokratene ${pctTxt(base.pD * 100, 0)} og Republikanerne ${pctTxt(base.pR * 100, 0)} sjanse til å vinne. Den venter at Demokratene får ${fmt.dec1(P.nasjonalt.snitt)} prosent av stemmene til de to partiene, men 80 prosent av simuleringene ligger mellom ${fmt.dec1(base.nasjonalt.p10)} og ${fmt.dec1(base.nasjonalt.p90)}.</p></div>`,
    ms ? `<div><h3>Målingene viser ${marginTxt(margin(ms.snitt))}</h3><p>Snittet av ${ms.antall} oppgjørsmålinger det siste året gir Demokratene ${fmt.dec1(ms.snitt)} prosent av de to partienes stemmer, mot ${fmt.dec1(D.grunnlag.nasjonalt["2024"])} i 2024. ${dager(NOW, D.meta.valgdag)} dager før valget teller målingene ${Math.round(P.nasjonalt.vektMaling * 100)} prosent i modellen og resultatet i 2024 resten.</p></div>` : "",
    t ? `<div><h3>Valgmannskollegiet heller mot høyre</h3><p>Hvis alle delstater beveger seg likt, trenger Demokratene ${fmt.dec1(t.andel)} prosent av de to partienes stemmer for å nå 270 valgmenn. Den avgjørende delstaten er da ${escapeHtml(t.stat.navn)}. Demokratene kan altså vinne flertallet av stemmene og likevel tape.</p></div>` : "",
    `<div><h3>Markedet tror mer på ${pm > base.pD ? "Demokratene" : "Republikanerne"}</h3><p>Polymarket gir Demokratene ${pctTxt(pm * 100, 0)} sjanse, ${Math.round(Math.abs(pm - base.pD) * 100)} poeng ${pm > base.pD ? "mer" : "mindre"} enn modellen. Favorittene til nominasjonen er ${escapeHtml(ld.navn)} (${pctTxt(ld.w * 100, 0)}) og ${escapeHtml(lr.navn)} (${pctTxt(lr.w * 100, 0)}).</p></div>`,
  ];
  document.getElementById("svar").innerHTML = cards.join("");
}

// ---------- prognosen ----------
function renderOdds() {
  const d = S.pD * 100; const r = S.pR * 100; const t = S.pUavgjort * 100;
  document.getElementById("odds").innerHTML = `<div class="odds-names"><span><strong>Demokratene</strong></span><span><strong>Republikanerne</strong></span></div>
    <div class="odds-bar"><span style="width:${d}%;background:${DCOL}">${Math.round(d)} %</span><span class="tie" style="width:${t}%;background:${cssVar("--text-3")}"></span><span style="width:${r}%;background:${RCOL}">${Math.round(r)} %</span><i class="odds-mid"></i></div>`;
  const ex = forventet();
  kpiHost("model-kpis", [
    kpi("Ventet nasjonalt resultat", marginTxt(margin(ex)), `Demokratene ${fmt.dec1(ex)} % av to-partistemmene`),
    kpi("80 % av simuleringene", `${marginTxt(margin(S.nasjonalt.p10))} til ${marginTxt(margin(S.nasjonalt.p90))}`, "nasjonal margin"),
    kpi("Valgmenn til D, median", S.medianD, `270 trengs · R ${538 - S.medianD}`),
    kpi("Uavgjort 269–269", pctTxt(S.pUavgjort * 100), "avgjøres i Representantenes hus"),
  ]);
}
function renderEv() {
  const el = document.getElementById("ev-chart");
  const w = widthOf(el);
  const h = 260;
  const m = { l: 40, r: 12, t: 10, b: 28 };
  const svg = svgIn(el, w, h);
  const bins = d3.range(0, 539, 6).map((b) => ({ b, p: d3.sum(S.ev.slice(b, b + 6)) }));
  const x = d3.scaleLinear().domain([100, 440]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, d3.max(bins, (d) => d.p)]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => `${Math.round(v * 100)} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues([100, 150, 200, 270, 330, 400]));
  const bw = Math.max(1, x(106) - x(100) - 1);
  svg.append("g").selectAll("rect").data(bins.filter((d) => d.b + 6 > 100 && d.b < 440)).join("rect")
    .attr("x", (d) => x(d.b)).attr("width", bw).attr("y", (d) => y(d.p)).attr("height", (d) => y(0) - y(d.p))
    .attr("fill", (d) => (d.b >= 270 ? DCOL : d.b + 6 <= 270 ? RCOL : cssVar("--text-3"))).attr("rx", 1.5)
    .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${d.b}–${d.b + 5} valgmenn til D</div>${ttRow("Andel av simuleringene", pctTxt(d.p * 100))}`, ev))
    .on("pointerleave", () => tip.hide());
  svg.append("line").attr("x1", x(270)).attr("x2", x(270)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text")).attr("stroke-dasharray", "4 3");
  svg.append("text").attr("class", "label").attr("x", x(270) + 4).attr("y", m.t + 10).text("270");
}
function renderSwing() {
  const rows = D.grunnlag.enheter.map((e) => ({ e, s: S.enheter[e.id] })).filter((r) => r.s.pD >= 0.05 && r.s.pD <= 0.95).sort((a, b) => b.s.tipp - a.s.tipp);
  const ex = forventet();
  document.getElementById("swing-table").innerHTML = `<table class="data"><thead><tr><th>Delstat</th><th>Valgmenn</th><th>2024</th><th>Ventet</th><th>D vinner</th><th>Vippestat</th></tr></thead><tbody>${rows.map(({ e, s }) => {
    const exp = margin(ex + lean(e, D.grunnlag));
    return `<tr><td>${escapeHtml(e.navn)}</td><td>${e.valgmenn}</td><td>${marginTxt(margin(e.d2024))}</td><td>${marginTxt(exp)}</td><td><strong style="color:${probColor(s.pD)}">${pctTxt(s.pD * 100, 0)}</strong></td><td>${pctTxt(s.tipp * 100)}</td></tr>`;
  }).join("")}</tbody></table>`;
}
function buildMap() {
  const host = document.getElementById("us-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 320;
  const fips2st = Object.fromEntries(D.grunnlag.enheter.filter((e) => !e.stat).map((e) => [e.fips, e.id]));
  const geoms = topo.objects.distrikter.geometries;
  const split = new Set(["23", "31"]);
  const feats = [];
  for (const [st, gs] of d3.group(geoms.filter((g) => !split.has(g.properties.st)), (g) => g.properties.st)) {
    feats.push({ type: "Feature", id: fips2st[st], geometry: topojson.merge(topo, gs) });
  }
  for (const g of geoms.filter((x) => split.has(x.properties.st))) {
    const e = D.grunnlag.enheter.find((u) => u.fips === g.id);
    feats.push({ type: "Feature", id: e.id, geometry: topojson.feature(topo, g).geometry });
  }
  const fc = { type: "FeatureCollection", features: feats };
  const projection = d3.geoAlbersUsa().fitExtent([[6, 6], [width - 6, height - 6]], fc);
  const path = d3.geoPath(projection);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over USA med sannsynligheten for demokratisk seier i hver delstat");
  const paths = svg.append("g").selectAll("path").data(feats).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => {
      const e = enhet(f.id); const s = S.enheter[f.id];
      tip.show(`<div class="tt-title">${escapeHtml(e.navn)}</div>${ttRow("Valgmenn", e.stat ? 1 : e.id === "ME" || e.id === "NE" ? `${e.valgmenn} + distriktene` : e.valgmenn)}${ttRow("2024", marginTxt(margin(e.d2024)))}${ttRow("Ventet nå", marginTxt(margin(forventet() + lean(e, D.grunnlag))))}${ttRow("Demokratene vinner", pctTxt(s.pD * 100, 0))}`, ev);
    }).on("pointerleave", () => tip.hide());
  svg.append("path").attr("class", "distrikt").attr("d", path(topojson.mesh(topo, topo.objects.distrikter, (a, b) => a !== b && a.properties.st !== b.properties.st)));
  mp = { paths };
  recolorMap();
}
function recolorMap() {
  if (!mp) return;
  mp.paths.attr("fill", (f) => probColor(S.enheter[f.id].pD));
  document.getElementById("map-legend").innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${RCOL},${probColor(0.5)},${DCOL})"></div><div class="grad-labels"><span>R sikker</span><span>50/50</span><span>D sikker</span></div>`;
}
function renderModel() { run(); renderOdds(); renderEv(); renderSwing(); recolorMap(); }
function initControls() {
  const sel = document.getElementById("scen");
  const dem = P.dem.filter((x) => x.navn).slice(0, 4);
  const rep = P.rep.filter((x) => x.navn).slice(0, 3);
  sel.innerHTML = `<option value="alle">Alle, vektet etter nominasjonskursene</option>${dem.flatMap((a) => rep.map((b) => `<option value="${escapeHtml(a.navn)}|${escapeHtml(b.navn)}">${escapeHtml(a.navn)} mot ${escapeHtml(b.navn)}</option>`)).join("")}`;
  const adj = document.getElementById("adj");
  const out = document.getElementById("adj-out");
  const upd = () => { state.adj = +adj.value; out.textContent = state.adj === 0 ? "0" : `${state.adj > 0 ? "D" : "R"} +${fmt.dec1(Math.abs(state.adj) * 2)} i margin`; };
  sel.addEventListener("input", () => { state.scen = sel.value; renderModel(); });
  adj.addEventListener("change", () => { upd(); renderModel(); });
  adj.addEventListener("input", upd);
  document.getElementById("reset").addEventListener("click", () => { sel.value = "alle"; adj.value = 0; state.scen = "alle"; upd(); renderModel(); });
}

// ---------- tidsfigur ----------
function timeChart(el, { series, dots = [], band = null, events = [], from, to, yDom, yFmt, ref = null, height = 320, label = (s) => s.name }) {
  const w = widthOf(el);
  const h = height;
  const m = { l: 44, r: w > 640 ? 120 : 14, t: 10, b: events.length ? 40 : 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleUtc().domain([new Date(from), new Date(to)]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain(yDom).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(yFmt)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 4 : 8).tickFormat(d3.utcFormat("%b %y")));
  const inR = (d) => d >= from && d <= to;
  if (ref != null) svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(ref)).attr("y2", y(ref)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  if (band) {
    const vals = band.values.filter((v) => inR(v.d));
    svg.append("path").attr("d", d3.area().x((v) => x(new Date(v.d))).y0((v) => y(v.lo)).y1((v) => y(v.hi)).curve(d3.curveMonotoneX)(vals)).attr("fill", band.color).attr("opacity", 0.16);
  }
  svg.append("g").selectAll("circle").data(dots.filter((p) => inR(p.d))).join("circle")
    .attr("cx", (p) => x(new Date(p.d))).attr("cy", (p) => y(p.y)).attr("r", 2.8).attr("fill", (p) => p.color).attr("opacity", 0.4)
    .on("pointerenter pointermove", (ev, p) => p.tt && tip.show(p.tt, ev)).on("pointerleave", () => tip.hide());
  const line = d3.line().defined((v) => v.y != null).x((v) => x(new Date(v.d))).y((v) => y(v.y)).curve(d3.curveMonotoneX);
  for (const s of series) {
    svg.append("path").attr("d", line(s.values.filter((v) => inR(v.d)))).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", s.width ?? 2.4)
      .attr("stroke-dasharray", s.dashed ? "5 4" : null).attr("stroke-linejoin", "round");
  }
  if (m.r > 20) {
    const last = series.map((s) => ({ s, v: s.values.filter((v) => inR(v.d) && v.y != null).at(-1) })).filter((o) => o.v).map((o) => ({ ...o, pos: y(o.v.y) })).sort((a, b) => a.pos - b.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.max(last[i].pos, last[i - 1].pos + 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", (o) => x(new Date(o.v.d)) + 6).attr("y", (o) => o.pos + 4).text((o) => `${label(o.s)} ${yFmt(o.v.y)}`);
  }
  const ev = events.filter((e) => inR(e.dato));
  svg.append("g").selectAll("line").data(ev).join("line").attr("x1", (e) => x(new Date(e.dato))).attr("x2", (e) => x(new Date(e.dato)))
    .attr("y1", h - 12).attr("y2", h - 4).attr("stroke", cssVar("--text-3")).attr("stroke-width", 2);
  svg.append("g").selectAll("rect").data(ev).join("rect").attr("x", (e) => x(new Date(e.dato)) - 6).attr("y", h - 16).attr("width", 12).attr("height", 16).attr("fill", "transparent")
    .on("pointerenter pointermove", (event, e) => tip.show(`<div class="tt-title">${date(e.dato)}</div><div style="max-width:260px">${escapeHtml(e.tekst)}</div>`, event))
    .on("pointerleave", () => tip.hide());
}

// ---------- oppgjørene ----------
function renderH2H() {
  const two = toveis(D.oppgjor);
  const from = two.at(-1).slutt;
  const ds = datoer(addDays(from, 14), NOW, 7);
  const pr = prior(D.grunnlag);
  const vals = ds.map((d) => {
    const ms = nasjonaltSnitt(D.oppgjor, d);
    const k = kombiner(pr, ms && { snitt: ms.snitt, sd: malingSd(dager(d, D.meta.valgdag)) });
    return { d, snitt: ms?.snitt ?? null, mod: k.snitt, lo: k.snitt - k.sd, hi: k.snitt + k.sd };
  });
  const dots = two.map((p) => ({ d: p.slutt, y: andelD(p), color: cssVar("--text-3"), tt: `<div class="tt-title">${escapeHtml(p.firma)} · ${date(p.slutt)}</div>${ttRow(`${escapeHtml(p.par[1])} (D)`, `${p.d} %`)}${ttRow(`${escapeHtml(p.par[0])} (R)`, `${p.r} %`)}${ttRow("Demokratenes andel av de to", pctTxt(andelD(p)))}` }));
  timeChart(document.getElementById("h2h-chart"), {
    from, to: NOW, yDom: [40, 62], yFmt: (v) => `${fmt.dec1(v)}`, ref: 50, dots, events: D.hendelser,
    band: { color: DCOL, values: vals.map((v) => ({ d: v.d, lo: v.lo, hi: v.hi })) },
    series: [
      { name: "Målingssnitt", color: DCOL, values: vals.map((v) => ({ d: v.d, y: v.snitt })) },
      { name: "Modellen", color: cssVar("--text-2"), dashed: true, width: 2, values: vals.map((v) => ({ d: v.d, y: v.mod })) },
    ],
  });
  document.getElementById("h2h-legend").innerHTML = `<span>${swatchHtml(DCOL)}Målingssnitt (D-andel av to-partistemmene)</span><span>${swatchHtml(cssVar("--text-2"))}Modellen, med 2024 som utgangspunkt</span><span>${swatchHtml(cssVar("--text-3"))}Enkeltmålinger</span>`;
}
function pairAvg(a, b) {
  const ps = toveis(D.oppgjor).filter((p) => p.par[1] === a && p.par[0] === b && dager(p.slutt, NOW) <= 365);
  return ps.length ? { snitt: d3.mean(ps, andelD), antall: ps.length } : null;
}
function renderMatrix() {
  const dem = P.dem.filter((x) => x.navn).slice(0, 5);
  const rep = P.rep.filter((x) => x.navn).slice(0, 3);
  const cell = (a, b) => {
    const s = P.scenarier.find((x) => x.d === a && x.r === b);
    const r = simuler(D.grunnlag, [{ ...s, w: 1 }], { n: 4000, seed: 7 });
    const pa = pairAvg(a, b);
    return `<td><span class="cell" style="background:${probColor(r.pD)}">${pctTxt(r.pD * 100, 0)}</span><span class="sub">${pa ? `${fmt.dec1(pa.snitt)} % · ${pa.antall} ${pa.antall === 1 ? "måling" : "målinger"}` : "ingen målinger"}</span></td>`;
  };
  document.getElementById("matrix").innerHTML = `<table class="data matrix"><thead><tr><th>Demokrat \\ republikaner</th>${rep.map((b) => `<th>${escapeHtml(b.navn)}<div class="muted small">${pctTxt(b.w * 100, 0)} nominert</div></th>`).join("")}</tr></thead><tbody>${dem.map((a) => `<tr><td>${swatch(a.navn)}${escapeHtml(a.navn)}<div class="muted small">${pctTxt(a.w * 100, 0)} nominert</div></td>${rep.map((b) => cell(a.navn, b.navn)).join("")}</tr>`).join("")}</tbody></table>`;
}

// ---------- nominasjonene ----------
function renderNom() {
  const party = state.party;
  const polls = D.primaer[party];
  const avg = snitt(polls, NOW);
  const nom = nominasjon(D.marked[party === "D" ? "dem" : "rep"].kurser);
  const win = nominasjon(D.marked.vinner.kurser);
  const top = Object.entries(avg).sort((a, b) => b[1].snitt - a[1].snitt);
  const chosen = top.filter(([, v]) => v.antall >= 3).slice(0, 6).map(([n]) => n);
  const from = addDays(NOW, -365);
  const S2 = serie(polls, datoer(from, NOW, 7));
  const dots = [];
  for (const p of polls) { const h = hovedHypotese(p); for (const n of chosen) if (h[n] != null) dots.push({ d: p.slutt, y: h[n], color: color(n) }); }
  document.getElementById("nom-chart-title").textContent = `${party === "D" ? "Demokratene" : "Republikanerne"}: snittet over tid`;
  timeChart(document.getElementById("nom-chart"), {
    from, to: NOW, yDom: [0, Math.max(30, d3.max(dots.filter((p) => p.d >= from), (p) => p.y) || 0)], yFmt: (v) => `${Math.round(v)} %`, dots, height: 320,
    series: chosen.filter((n) => S2[n]).map((n) => ({ name: n, color: color(n), values: S2[n].map((v) => ({ d: v.dato, y: v.snitt })) })), label: (s) => kort(s.name),
  });
  document.getElementById("nom-legend").innerHTML = chosen.map((n) => `<span>${swatch(n)}${escapeHtml(n)}</span>`).join("");
  const names = [...new Set([...top.filter(([, v]) => v.snitt >= 2).map(([n]) => n), ...Object.entries(nom).filter(([, p]) => p >= 0.02).map(([n]) => n)])]
    .sort((a, b) => (nom[b] || 0) - (nom[a] || 0) || (avg[b]?.snitt || 0) - (avg[a]?.snitt || 0));
  const effTxt = (n) => { const e = P.effekter[n]; if (!e) return "–"; const v = e.eff; return `<span class="${v > 0.3 ? "pos" : v < -0.3 ? "neg" : ""}">${fmt.pp(v)}</span> <span class="muted small">(${e.n})</span>`; };
  document.getElementById("nom-table").innerHTML = `<table class="data"><thead><tr><th>Kandidat</th><th>Snitt</th><th>Nominert (PM)</th><th>Vinner (PM)</th><th>Effekt</th></tr></thead><tbody>${names.slice(0, 14).map((n) => `<tr><td>${swatch(n)}${escapeHtml(n)}</td><td>${avg[n] ? `<strong>${fmt.dec1(avg[n].snitt)}</strong> <span class="muted small">(${avg[n].antall})</span>` : "–"}</td><td>${pctTxt((nom[n] || 0) * 100, 0)}</td><td>${pctTxt((win[n] || 0) * 100, 0)}</td><td>${effTxt(n)}</td></tr>`).join("")}</tbody></table><p class="small muted">Effekten er regnet på Demokratenes andel. For en republikaner betyr pluss at Demokratene gjør det bedre mot vedkommende, altså at kandidaten er svakere enn partiet ellers.</p>`;
}

// ---------- Polymarket ----------
let modelHist = null;
function computeModelHistory() {
  const two = toveis(D.oppgjor);
  const ds = datoer(addDays(two.at(-1).slutt, 14), NOW, 14);
  return ds.map((d) => {
    const p = prognose(D, d);
    return { d, y: simuler(D.grunnlag, p.scenarier, { n: 2000, seed: 11 }).pD * 100 };
  }).concat(ds.at(-1) < NOW ? [{ d: NOW, y: null }] : []).map((v) => (v.d === NOW ? { d: NOW, y: simuler(D.grunnlag, P.scenarier).pD * 100 } : v));
}
function renderMarket() {
  const H = D.marked.parti.historikk;
  const dem = (H.Democratic || []).map(([d, p]) => ({ d, y: p * 100 }));
  const from = dem[0]?.d ?? addDays(NOW, -365);
  const series = [{ name: "Polymarket", color: DCOL, values: dem }];
  if (modelHist) series.push({ name: "Modellen", color: cssVar("--text-2"), dashed: true, values: modelHist });
  timeChart(document.getElementById("mkt-chart"), { from: modelHist && modelHist[0].d < from ? modelHist[0].d : from, to: NOW, yDom: [20, 80], yFmt: (v) => `${Math.round(v)} %`, ref: 50, series, events: D.hendelser });
  document.getElementById("mkt-legend").innerHTML = `<span>${swatchHtml(DCOL)}Polymarket: Demokratene vinner</span><span>${swatchHtml(cssVar("--text-2"))}Modellen${modelHist ? "" : " (regnes …)"}</span>`;
  // per kandidat
  const win = nominasjon(D.marked.vinner.kurser);
  const rows = [];
  for (const side of ["dem", "rep"]) {
    for (const c of P[side].filter((x) => x.navn).slice(0, 6)) {
      const sc = P.scenarier.filter((s) => (side === "dem" ? s.d : s.r) === c.navn);
      const r = simuler(D.grunnlag, sc.map((s) => ({ ...s, w: s.w })), { n: 4000, seed: 5 });
      const p = c.w * (side === "dem" ? r.pD : r.pR);
      rows.push({ navn: c.navn, side, nom: c.w, model: p, pm: win[c.navn] || 0 });
    }
  }
  rows.sort((a, b) => b.pm - a.pm);
  document.getElementById("win-table").innerHTML = `<table class="data"><thead><tr><th>Kandidat</th><th>Nominert (PM)</th><th>Vinner (PM)</th><th>Vinner (modell)</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${swatch(r.navn)}${escapeHtml(r.navn)} <span class="muted small">${r.side === "dem" ? "D" : "R"}</span></td><td>${pctTxt(r.nom * 100, 0)}</td><td><strong>${pctTxt(r.pm * 100, 0)}</strong></td><td>${pctTxt(r.model * 100, 0)}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- målingene ----------
function renderPollTable() {
  const ps = D.oppgjor.slice(0, state.shown);
  document.getElementById("poll-table").innerHTML = `<table class="data polls"><thead><tr><th>Institutt</th><th>Dato</th><th>Utvalg</th><th>Republikaner</th><th>Demokrat</th><th>Tredje</th><th>Margin</th></tr></thead><tbody>${ps.map((p) => `<tr${p.tredje ? ' class="muted"' : ""}><td>${p.url ? `<a href="${escapeHtml(p.url)}" rel="noopener">${escapeHtml(p.firma)}</a>` : escapeHtml(p.firma)}</td><td>${date(p.slutt)}</td><td>${p.n ? fmt.int(p.n) : "–"} ${p.pop ? `<span class="muted small">${p.pop}</span>` : ""}</td><td class="${p.r > p.d ? "lead" : ""}">${escapeHtml(p.par[0])} ${p.r}</td><td class="${p.d > p.r ? "lead" : ""}">${escapeHtml(p.par[1])} ${p.d}</td><td>${p.tredje ? `${escapeHtml(p.tredje)} ${p.tredjeV ?? ""}` : ""}</td><td>${marginTxt(p.d - p.r)}</td></tr>`).join("")}</tbody></table>`;
  document.getElementById("more-polls").hidden = state.shown >= D.oppgjor.length;
  document.getElementById("state-table").innerHTML = D.delstater.length ? `<table class="data polls"><thead><tr><th>Delstat</th><th>Institutt</th><th>Dato</th><th>Republikaner</th><th>Demokrat</th><th>Margin</th><th>2024</th></tr></thead><tbody>${D.delstater.map((p) => {
    const e = D.grunnlag.enheter.find((u) => u.navn === p.stat);
    return `<tr><td>${escapeHtml(p.stat)}</td><td>${escapeHtml(p.firma)}</td><td>${date(p.slutt)}</td><td>${escapeHtml(p.par[0])} ${p.r}</td><td>${escapeHtml(p.par[1])} ${p.d}</td><td>${marginTxt(p.d - p.r)}</td><td>${e ? marginTxt(margin(e.d2024)) : "–"}</td></tr>`;
  }).join("")}</tbody></table>` : '<p class="muted">Ingen ennå.</p>';
  document.getElementById("events").innerHTML = D.hendelser.map((e) => `<li><time>${date(e.dato)}</time>${escapeHtml(e.tekst)}</li>`).join("");
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderSvar(); renderModel(); renderH2H(); renderMatrix(); renderNom(); renderMarket(); renderPollTable();
}
async function main() {
  D = await fetch("data/usa2028.json").then((r) => r.json());
  NOW = D.meta.hentet.slice(0, 10);
  P = prognose(D, NOW);
  initControls();
  bindSeg("party", (v) => { state.party = v; renderNom(); });
  document.getElementById("more-polls").addEventListener("click", () => { state.shown += 30; renderPollTable(); });
  run();
  renderAll();
  fetch("../../land/usa/data/distriktskart.json").then((r) => r.json()).then((t) => { topo = t; buildMap(); })
    .catch((err) => { console.error(err); document.getElementById("us-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
  setTimeout(() => { modelHist = computeModelHistory(); renderMarket(); }, 50);
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); if (topo) buildMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (topo) buildMap(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
