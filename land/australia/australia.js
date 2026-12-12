// Australia-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, proportional, pluralityWins } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { LIB: "#5b8fe0", NAT: "#3aa36f", COA: "#5b8fe0", IND: "#a3a3a3", DLP: "#c0566a" };
const MAP_YEARS = ["2004", "2007", "2010", "2013", "2016", "2019", "2022", "2025"];
const ZOOM = { syd: [150.6, -34.15, 151.35, -33.55], mel: [144.55, -38.15, 145.45, -37.55], bri: [152.75, -27.75, 153.3, -27.2], per: [115.65, -32.3, 116.1, -31.7], ade: [138.45, -35.2, 138.8, -34.65] };
const STATE_NAME = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", WA: "Vest-Australia", SA: "Sør-Australia", TAS: "Tasmania", ACT: "Australian Capital Territory", NT: "Nordterritoriet" };
const state = { year: "2025", distYear: "2025", mapYear: "2025", senateYear: "2025", dispro: "gallagher", strength: "votes", count: null, map: { metric: "winner", zoom: "all", sel: null } };
let D; const A = new Map(); const topos = new Map(); let opptelling = null;

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const ids = () => D.elections.map((e) => e.id);
const E = (id) => A.get(id).e;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const norm = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const kretser = (id) => D.divisions[id];
const toElection = (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); };
const coa = (o) => (o.LIB || 0) + (o.NAT || 0);
const govName = (g) => (g === "ALP" ? "Labor" : "koalisjonen");

function analyze(e) {
  const kk = kretser(e.id);
  const total = sum(e.votes);
  const S = e.seatsTotal;
  const pure = proportional(e.votes, S);
  const parties = Object.keys(e.seats).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((a, b) => e.seats[b] - e.seats[a] || (e.votes[b] || 0) - (e.votes[a] || 0))[0];
  const contested = kk.filter((k) => !k.uc && k.pw != null);
  const tppWinner = e.tpp ? (e.tpp.ALP > 50 ? "ALP" : "COA") : null;
  return {
    e, kk, total, S, pure, top, contested,
    gallagher: gallagher(e.votes, e.seats),
    bonus: (e.seats[top] / S) * 100 - ((e.votes[top] || 0) / total) * 100,
    majority: e.seats[top] * 2 > S,
    major: ((e.votes.ALP || 0) + coa(e.votes)) / total * 100,
    cross: S - (e.seats.ALP || 0) - coa(e.seats),
    prefShare: contested.length ? (contested.filter((k) => k.pref).length / contested.length) * 100 : null,
    prefN: contested.filter((k) => k.pref).length,
    bakN: contested.filter((k) => k.bak).length,
    bakShare: contested.length ? (contested.filter((k) => k.bak).length / contested.length) * 100 : null,
    nonClassic: kk.filter((k) => k.klass === 0),
    tppWinner,
    wrong: tppWinner && e.gov && tppWinner !== e.gov,
  };
}
const pct = (a, k) => ((a.e.votes[k] || 0) / a.total) * 100;
const seatPct = (a, k) => ((a.e.seats[k] || 0) / a.S) * 100;

// ---------- årvelgere ----------
function buildPickers() {
  const mk = (name, list, on) => {
    const host = document.querySelector(`[data-picker="${name}"]`);
    host.innerHTML = list.map((id) => `<button type="button" role="tab" data-year="${id}">${id}</button>`).join("");
    host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(b.dataset.year); });
  };
  mk("main", ids(), (y) => setYear(y));
  mk("dist", ids(), (y) => { state.distYear = y; sync(); renderDistricts(); });
  mk("map", MAP_YEARS, (y) => { state.mapYear = y; state.map.sel = null; sync(); drawMap(); });
  mk("senate", MAP_YEARS, (y) => { state.senateYear = y; sync(); renderSenateTable(); });
}
function sync() {
  for (const [name, val] of [["main", state.year], ["dist", state.distYear], ["map", state.mapYear], ["senate", state.senateYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = state.distYear; });
  document.querySelectorAll(".senate-year").forEach((el) => { el.textContent = state.senateYear; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.distYear = y; renderDistricts();
  if (MAP_YEARS.includes(y)) {
    if (state.mapYear !== y) { state.mapYear = y; state.map.sel = null; drawMap(); }
    if (state.senateYear !== y) { state.senateYear = y; renderSenateTable(); }
    if (opptelling) { state.count = null; renderCount(); }
  }
  sync();
  renderYear();
}

// ---------- toppen og kort svar ----------
const list = () => [...A.values()];
const wrongList = () => list().filter((a) => a.wrong);
function renderHero() {
  const last = A.get(ids().at(-1));
  const first = A.get(ids()[0]);
  const withPref = list().filter((a) => a.prefShare != null);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt", fmt.dec1(d3.mean(list(), (a) => a.gallagher)), `${fmt.dec1(last.gallagher)} i ${last.e.year} · høyest ${fmt.dec1(d3.max(list(), (a) => a.gallagher))}`),
    kpi("Feil vinner på TPP", `${wrongList().length} av ${list().length}`, wrongList().map((a) => a.e.year).join(", ")),
    kpi("Avgjort på preferanser", `${fmt.dec1(withPref[0].prefShare)} → ${fmt.dec1(last.prefShare)} %`, `av kretsene, ${withPref[0].e.year} → ${last.e.year}`),
    kpi("Labor + koalisjonen", `${fmt.dec1(first.major)} → ${fmt.dec1(last.major)} %`, `av førstepreferansene, ${first.e.year} → ${last.e.year}`),
  ]);
}
function renderSvar() {
  const a25 = A.get("2025");
  const w = wrongList();
  const withPref = list().filter((a) => a.prefShare != null);
  const p0 = withPref[0];
  const bakAll = d3.sum(withPref, (a) => a.bakN);
  const senate = list().filter((a) => a.e.senate);
  const gH = d3.mean(senate, (a) => houseCoaGallagher(a));
  const gS = d3.mean(senate, (a) => senateGallagher(a.e.senate));
  const minT = list().reduce((p, q) => ((q.e.turnout ?? 999) < (p.e.turnout ?? 999) ? q : p));
  document.getElementById("svar").innerHTML = `
    <div><h3>Et flertallssystem, selv med rangering</h3><p>Preferansevalg gir flertall til den som har bredest støtte i kretsen, men landet sett under ett blir resultatet like skjevt som i andre enmannskretssystemer. Gallagher-indeksen har i snitt vært ${fmt.dec1(d3.mean(list(), (a) => a.gallagher))}. I 2025 fikk Labor ${fmt.dec1(pct(a25, "ALP"))} prosent av førstepreferansene og ${a25.e.seats.ALP} av ${a25.S} seter (${fmt.dec1(seatPct(a25, "ALP"))} prosent).</p></div>
    <div><h3>${w.length} valg vunnet av blokken med færrest stemmer</h3><p>Den topartipreferte stemmen (TPP) viser hvordan alle stemmene fordeler seg mellom Labor og koalisjonen etter preferansene. I ${w.map((a) => a.e.year).join(", ").replace(/, (\d+)$/, " og $1")} dannet blokken med under halvparten av TPP-stemmene likevel regjering, ${w.map((a) => `${govName(a.e.gov)} i ${a.e.year} med ${fmt.dec1(a.e.tpp[a.e.gov])} %`).join(", ")}.</p></div>
    <div><h3>Preferansene teller mer og mer</h3><p>I ${p0.e.year} ble ${fmt.dec1(p0.prefShare)} prosent av kretsene avgjort på preferanser. I 2025 var det ${fmt.dec1(a25.prefShare)} prosent (${a25.prefN} av ${a25.contested.length}). Labor og koalisjonen fikk ${fmt.dec1(A.get(ids()[0]).major)} prosent av førstepreferansene i ${ids()[0]}, men ${fmt.dec1(a25.major)} prosent i 2025. ${bakAll} ganger fra ${p0.e.year} har kandidaten som lå bak etter førstepreferansene, vunnet kretsen. I 2025 skjedde det i ${a25.bakN} kretser.</p></div>
    <div><h3>Stemmeplikt og et proporsjonalt senat</h3><p>Stemmeplikt ble innført i 1924. Valgdeltakelsen har ligget rundt 95 prosent av de innskrevne, men falt til ${fmt.dec1(minT.e.turnout)} prosent i ${minT.e.year}. Senatet velges med STV i hver delstat og er mer proporsjonalt: fra 2004 til 2025 var Gallagher-indeksen i snitt ${fmt.dec1(gS)} for senatorene mot ${fmt.dec1(gH)} for huset (med koalisjonen samlet). Små partier og uavhengige har ofte hatt vippemakten i Senatet.</p></div>`;
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const uc = a.kk.filter((k) => k.uc).length;
  document.getElementById("rules-note").textContent = `${e.year}: ${a.S} seter i like mange enmannskretser · preferansevalg med full rangering · stemmeplikt${uc ? ` · ${uc} ${uc === 1 ? "krets" : "kretser"} uten motkandidat` : ""} · regjering: ${govName(e.gov)}.${e.sharesOnly ? " Stemmene for dette valget er bare kjent som prosentandeler i datagrunnlaget." : ""}${!a.kk.length ? " Kretsresultatene finnes i studien fra 2004." : ""}`;
  const t = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "lav skjevhet" : a.gallagher < 10 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(t).short})`, `${fmt.dec1(pct(a, t))} → ${fmt.dec1(seatPct(a, t))} %`, `${e.seats[t]} av ${a.S} seter${a.majority ? " · rent flertall" : ""}`),
    kpi("Topartipreferert, Labor", e.tpp ? `${fmt.dec1(e.tpp.ALP)} %` : "–", e.tpp ? `koalisjonen ${fmt.dec1(e.tpp.COA)} %${a.wrong ? ` · ${govName(e.gov)} dannet regjering likevel` : ""}` : ""),
    kpi("Avgjort på preferanser", a.prefShare != null ? `${a.prefN} av ${a.contested.length}` : "–", a.prefShare != null ? `${a.bakN} vunnet bakfra · valgdeltakelse ${e.turnout ? `${fmt.dec1(e.turnout)} %` : "–"}` : ""),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Rent proporsjonalt" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';
  const rows = order(Object.keys({ ...e.votes, ...e.seats })).filter((k) => pct(a, k) >= 0.5 || e.seats[k]).map((k) => ({ k, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const mg = { l: 58, r: 52, t: 6, b: 22 };
  const h = mg.t + mg.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), seatPct(a, r.k)));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([mg.l, w - mg.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - mg.t - mg.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${mg.t + i * rowH})`);
  g.append("text").attr("x", mg.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x(seatPct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - mg.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Førstepreferanser", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct(seatPct(a, r.k))})`)}${ttRow("Rent proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const tk = order(Object.keys({ ...e.votes, ...e.seats }));
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Førstepreferanser</th><th>%</th><th>Seter</th><th>Seter %</th></tr></thead><tbody>${tk.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${e.sharesOnly ? "–" : fmt.int(e.votes[k] || 0)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${e.seats[k] || 0}</td><td>${fmt.dec1(seatPct(a, k))}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom partienes andel av førstepreferansene og setene. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 25] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn førstepreferanser for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [-2, 30] },
  major: { t: "Labor og koalisjonen", d: "Labor, Liberal og Nationals sin samlede andel av førstepreferansene.", get: (a) => a.major, f: (v) => `${fmt.dec1(v)} %`, dom: [60, 100] },
  cross: { t: "Andre i huset", d: "Antall seter som ikke gikk til Labor, Liberal eller Nationals: Grønne, uavhengige og småpartier («crossbench»).", get: (a) => a.cross, f: (v) => `${Math.round(v)}`, dom: [0, 20] },
  turnout: { t: "Valgdeltakelse", d: "Andelen innskrevne velgere som stemte. Det har vært stemmeplikt siden 1924, og manglende oppmøte gir en bot.", get: (a) => a.e.turnout, f: (v) => `${fmt.dec1(v)} %`, dom: [85, 100] },
  informal: { t: "Ugyldige stemmer", d: "Andelen av de avgitte stemmene som var ugyldige (informal), for eksempel fordi ikke alle kandidatene var rangert. Det høye tallet i 1984 kom etter at Senatets stemmeseddel ble endret samtidig.", get: (a) => a.e.informal, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 8] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), tip, yFormat: c.f, yDomain: c.dom, zero: state.dispro === "bonus",
    series: [{ name: c.t, color: cssVar("--accent"), values: list().map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }],
    onClick: toElection,
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order.filter((k) => k !== "COA");
  const rows = list().map((a) => { const o = { y: a.e.id }; for (const k of keys) o[k] = useSeats ? seatPct(a, k) : pct(a, k); return o; });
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
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  const nearest = (px) => rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent").style("cursor", "pointer")
    .on("pointermove", (ev) => {
      const r = nearest(d3.pointer(ev)[0]);
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "førstepreferanser"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); })
    .on("click", (ev) => toElection(nearest(d3.pointer(ev)[0]).y));
  const used = keys.filter((k) => rows.some((r) => r[k] > 0));
  document.getElementById("strength-legend").innerHTML = used.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
}
function renderTpp() {
  const el = document.getElementById("tpp-chart");
  const xs = ids();
  const seatsAlp = (a) => { const t = (a.e.seats.ALP || 0) + coa(a.e.seats); return t ? ((a.e.seats.ALP || 0) / t) * 100 : null; };
  lineChart(el, {
    xs, tip, height: 280, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [25, 75], refLine: 50,
    series: [
      { name: "Labor, TPP", color: color("ALP"), values: list().map((a) => ({ x: a.e.id, y: a.e.tpp?.ALP ?? null })) },
      { name: "Labor, andel av blokkenes seter", color: color("ALP"), dashed: true, values: list().map((a) => ({ x: a.e.id, y: seatsAlp(a) })) },
    ],
    onClick: toElection,
  });
  // Ringer rundt valgene der TPP-vinneren ikke dannet regjering.
  const svg = d3.select(el).select("svg");
  const w = widthOf(el);
  const x = d3.scalePoint().domain(xs).range([46, w - 16]);
  const y = d3.scaleLinear().domain([25, 75]).range([280 - 26, 10]);
  svg.append("g").selectAll("circle").data(wrongList()).join("circle").attr("cx", (a) => x(a.e.id)).attr("cy", (a) => y(a.e.tpp.ALP)).attr("r", 9)
    .attr("fill", "none").attr("stroke", cssVar("--warn")).attr("stroke-width", 1.6).style("pointer-events", "none");
  document.getElementById("tpp-legend").innerHTML = `<span><i class="key" style="background:${color("ALP")}"></i>Labor, TPP</span><span><i class="key" style="background:repeating-linear-gradient(90deg,${color("ALP")} 0 5px,transparent 5px 9px)"></i>Labor, andel av setene til Labor + koalisjonen</span><span><i class="key" style="border:1.6px solid ${cssVar("--warn")};border-radius:50%;background:none"></i>Taperen på TPP dannet regjering</span>`;
}

// ---------- preferanser ----------
function renderPref() {
  const withPref = list().filter((a) => a.prefShare != null);
  const xs = withPref.map((a) => a.e.id);
  lineChart(document.getElementById("pref-chart"), {
    xs, tip, height: 260, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 100],
    series: [
      { name: "Avgjort på preferanser", color: cssVar("--accent"), values: withPref.map((a) => ({ x: a.e.id, y: a.prefShare })) },
      { name: "Vunnet bakfra", color: cssVar("--warn"), values: withPref.map((a) => ({ x: a.e.id, y: a.bakShare })) },
    ],
    onClick: toElection,
  });
  document.getElementById("pref-legend").innerHTML = `<span><i class="key" style="background:${cssVar("--accent")}"></i>Vinneren under 50 % av førstepreferansene</span><span><i class="key" style="background:${cssVar("--warn")}"></i>Vinneren lå bak etter førstepreferansene</span>`;
  // Ikke-klassiske dueller, stablet på vinnerens parti.
  const el = document.getElementById("nonclassic-chart");
  // Før 1984 mangler to-kandidat-tallene for mange kretser, så figuren starter da.
  const ncIds = ids().filter((id) => +id >= 1984);
  const rows = list().filter((a) => a.e.year >= 1984).map((a) => { const o = { y: a.e.id }; for (const k of a.nonClassic) if (k.wp) o[k.wp] = (o[k.wp] || 0) + 1; return o; });
  const keys = order(new Set(rows.flatMap((r) => Object.keys(r).filter((k) => k !== "y"))));
  for (const r of rows) for (const k of keys) r[k] ||= 0;
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 260;
  const m = { l: 30, r: 8, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ncIds).range([m.l, w - m.r]).padding(0.18);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => d3.sum(keys, (k) => r[k])) || 1]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 4 : 2;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ncIds.filter((_, i) => i % step === 0 || i === ncIds.length - 1)));
  svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
    .attr("x", (d) => x(d.data.y)).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => y(d[0]) - y(d[1])).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.6).style("cursor", "pointer")
    .on("pointerenter pointermove", (ev, d) => {
      const kk = A.get(d.data.y).nonClassic;
      tip.show(`<div class="tt-title">${d.data.y} · ${kk.length} kretser</div>${kk.slice(0, 16).map((k) => ttRow(`${swatch(k.wp)}${escapeHtml(k.n)}`, `${info(k.wp).short} mot ${info(k.ru).short}`)).join("")}${kk.length > 16 ? `<div class="small muted">… og ${kk.length - 16} til</div>` : ""}`, ev);
    })
    .on("pointerleave", () => tip.hide())
    .on("click", (_, d) => toElection(d.data.y));
  document.getElementById("nonclassic-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short}</span>`).join("");
  // Preferanseflyt.
  const fy = Object.keys(D.flows).sort();
  const fk = ["GRN", "DEM", "ONP", "UAP", "IND", "OTH"].filter((k) => fy.filter((y) => D.flows[y][k] && sum(D.flows[y][k]) > 20000).length >= 2);
  lineChart(document.getElementById("flow-chart"), {
    xs: fy, tip, height: 260, yFormat: (v) => `${Math.round(v)} %`, yDomain: [0, 100], refLine: 50,
    series: fk.map((k) => ({ name: info(k).short, color: color(k), values: fy.map((y) => { const f = D.flows[y][k]; return { x: y, y: f && sum(f) > 20000 ? (f[1] / (f[0] + f[1])) * 100 : null }; }) })),
    onClick: toElection,
  });
  document.getElementById("flow-legend").innerHTML = fk.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
}
async function loadCounts() {
  opptelling = await fetch("data/opptelling.json").then((r) => r.json());
  document.getElementById("count-div").addEventListener("input", (ev) => { state.count = ev.target.value; renderCount(); });
  renderCount();
}
function renderCount() {
  const y = MAP_YEARS.includes(state.year) ? state.year : MAP_YEARS.at(-1);
  const kk = kretser(y);
  const sel = document.getElementById("count-div");
  // Standard: kretsen med mest dramatisk opptelling (vunnet bakfra med størst underskudd), ellers den jevneste.
  if (!state.count || !kk.find((k) => k.n === state.count)) {
    const bak = kk.filter((k) => k.bak).sort((p, q) => leadGap(q) - leadGap(p));
    state.count = (bak[0] || [...kk].sort((p, q) => (p.m ?? 99) - (q.m ?? 99))[0]).n;
  }
  sel.innerHTML = [...kk].sort((p, q) => p.n.localeCompare(q.n, "en")).map((k) => `<option value="${escapeHtml(k.n)}"${k.n === state.count ? " selected" : ""}>${escapeHtml(k.n)}${k.bak ? " (vunnet bakfra)" : ""}</option>`).join("");
  const k = kk.find((x) => x.n === state.count);
  const runder = opptelling[y]?.[k.n];
  document.getElementById("count-title").textContent = `Opptellingen i ${k.n}, ${y}`;
  const el = document.getElementById("count-table");
  if (!runder) { el.innerHTML = '<p class="muted small">Ingen opptelling for denne kretsen.</p>'; return; }
  const tot = sum(runder[0]);
  const idx = k.c.map((_, j) => j).sort((p, q) => (runder.at(-1)[q] - runder.at(-1)[p]) || (runder[0][q] - runder[0][p]));
  const ut = (j, r) => r > 0 && runder[r][j] === 0 && runder[r - 1][j] === 0;
  document.getElementById("count-desc").textContent = `${STATE_NAME[k.st] ?? k.st}. ${runder.length - 1} ${runder.length - 1 === 1 ? "runde" : "runder"} med fordeling. ${k.bak ? `${k.w} lå bak etter førstepreferansene, men vant.` : k.pref ? "Ingen hadde over halvparten av førstepreferansene." : "Vinneren hadde over halvparten allerede etter førstepreferansene; hele opptellingen gjøres likevel."} Hver kolonne er én telling, i prosent av de gyldige stemmene.`;
  el.innerHTML = `<table class="data count-table"><thead><tr><th>Kandidat</th>${runder.map((_, r) => `<th>${r === 0 ? "1. pref." : r}</th>`).join("")}</tr></thead><tbody>${idx.map((j) => `<tr class="${k.c[j][3] ? "" : "out"}"><td class="nw">${swatch(k.c[j][1])}${escapeHtml(k.c[j][0])} <span class="muted small">${escapeHtml(info(k.c[j][1]).short)}</span></td>${runder.map((r, n) => (ut(j, n) ? "<td></td>" : `<td class="tabular${runder[n + 1] && runder[n + 1][j] === 0 && r[j] > 0 ? " elim" : ""}">${fmt.dec1((r[j] / tot) * 100)}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
}
const leadGap = (k) => { const v = k.c.map((c) => c[2] || 0); const w = k.c.findIndex((c) => c[3]); return Math.max(...v) - v[w]; };

// ---------- valgkretser ----------
function renderDistricts() {
  const y = state.distYear;
  const kk = kretser(y);
  {
    const el = document.getElementById("maj-chart");
    const rows = kk.filter((k) => k.m != null);
    const bins = d3.bin().value((k) => k.m).domain([0, 30]).thresholds(d3.range(0, 30, 2))(rows.map((k) => ({ ...k, m: Math.min(k.m, 29.99) })));
    const keys = order(new Set(rows.map((k) => k.wp)));
    const data = bins.map((b) => { const o = { x0: b.x0, x1: b.x1, items: b }; for (const k of keys) o[k] = b.filter((r) => r.wp === k).length; return o; });
    const stack = d3.stack().keys(keys)(data);
    const w = widthOf(el);
    const h = 260;
    const m = { l: 32, r: 12, t: 8, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, 30]).range([m.l, w - m.r]);
    const yy = d3.scaleLinear().domain([0, d3.max(data, (d) => d3.sum(keys, (k) => d[k])) || 1]).nice().range([h - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues([0, 6, 10, 20, 30]).tickFormat((d) => (d === 30 ? "30+" : d)));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Margin (prosentpoeng over 50)");
    for (const v of [6, 10]) svg.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "3 3");
    svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
      .attr("x", (d) => x(d.data.x0) + 1).attr("width", (d) => Math.max(0, x(d.data.x1) - x(d.data.x0) - 2)).attr("y", (d) => yy(d[1])).attr("height", (d) => yy(d[0]) - yy(d[1]))
      .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">Margin ${d.data.x0}–${d.data.x1 >= 30 ? "" : d.data.x1} poeng</div>${d.data.items.slice().sort((p, q) => p.m - q.m).slice(0, 14).map((k) => ttRow(`${swatch(k.wp)}${escapeHtml(k.n)}`, fmt.dec1(k.m))).join("")}${d.data.items.length > 14 ? `<div class="small muted">… og ${d.data.items.length - 14} til</div>` : ""}`, ev))
      .on("pointerleave", () => tip.hide());
  }
  const a = A.get(y);
  const marg = kk.filter((k) => k.m != null && k.m < 6).length;
  const utenM = kk.filter((k) => k.m == null && !k.uc).length;
  document.getElementById("dist-desc").textContent = `${kk.length} kretser. ${marg} marginale (under 6 poeng), ${a.prefN} avgjort på preferanser, ${a.bakN} vunnet bakfra (merket B)${a.nonClassic.length ? `, ${a.nonClassic.length} der de to siste ikke var Labor og koalisjonen` : ""}. Sortert etter margin, de jevneste først.${utenM ? ` ${utenM} ${utenM === 1 ? "krets" : "kretser"} har ingen kjent to-kandidat-preferert telling (oftest fordi vinneren fikk flertall på førstepreferansene, og preferansene da ikke ble fordelt). De står sist, uten margin.` : ""}`;
  const rows = [...kk].sort((p, q) => (p.m ?? 1e9) - (q.m ?? 1e9));
  document.getElementById("dist-table").innerHTML = `<table class="data el-table"><thead><tr><th>Krets</th><th>Vinner</th><th class="num">1. pref.</th><th>Nummer to</th><th class="num">Margin</th></tr></thead><tbody>${rows.map((k) => `<tr class="${k.bak ? "bak" : ""}"><td>${escapeHtml(k.n)}${k.st ? ` <span class="muted small">${k.st}</span>` : ""}</td><td>${swatch(k.wp)}${escapeHtml(k.w || "")}</td><td class="num">${k.pw != null ? `${fmt.dec1(k.pw)} %` : "–"}</td><td>${k.ru ? swatch(k.ru) : ""}${escapeHtml(k.r || (k.uc ? "ingen motkandidat" : ""))}</td><td class="num">${k.m != null ? fmt.dec1(k.m) : "–"}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- kart ----------
let mp = null;
const lookup = () => { const o = {}; for (const k of kretser(state.mapYear)) o[norm(k.n)] = k; return o; };
const tppColor = (v) => (v >= 50 ? d3.interpolateRgb(neutral(), color("ALP"))(Math.min(1, (v - 50) / 20 * 0.85 + 0.15)) : d3.interpolateRgb(neutral(), color("COA"))(Math.min(1, (50 - v) / 20 * 0.85 + 0.15)));
function mapFill(f) {
  const k = mp.lookup[norm(f.id)];
  if (!k) return neutral();
  const metric = state.map.metric;
  if (metric === "winner") return color(k.wp);
  if (metric === "margin") return k.m == null ? neutral() : d3.interpolateRgb(neutral(), color(k.wp))(0.2 + 0.8 * Math.min(1, k.m / 20));
  if (metric === "tpp") return k.tpp == null ? neutral() : tppColor(k.tpp);
  if (metric === "first") return color(k.fp ?? k.wp);
  return k.bak ? color(k.wp) : k.pref ? d3.interpolateRgb(neutral(), color(k.wp))(0.35) : neutral();
}
async function loadTopo(y) {
  if (!topos.has(y)) topos.set(y, fetch(`data/kart/${y}.json`).then((r) => r.json()));
  return topos.get(y);
}
async function buildMap() {
  const host = document.getElementById("au-map");
  const y = state.mapYear;
  const topo = await loadTopo(y);
  if (y !== state.mapYear) return;
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 500;
  const height = Math.round(rect.height) || 400;
  const feats = topojson.feature(topo, topo.objects.k).features;
  const all = { type: "FeatureCollection", features: feats };
  const proj = d3.geoConicEqualArea().parallels([-18, -36]).rotate([-134, 0]).fitExtent([[8, 8], [width - 8, height - 8]], all);
  const path = d3.geoPath(proj);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over Australia med valgkretsene");
  const g = svg.append("g");
  const zoom = d3.zoom().scaleExtent([1, 60]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => { g.attr("transform", ev.transform); g.selectAll("path").attr("stroke-width", 0.6 / ev.transform.k); });
  svg.call(zoom);
  mp = { svg, g, zoom, feats, proj, width, height, lookup: lookup() };
  mp.paths = g.selectAll("path").data(feats).join("path").attr("class", "kommune").attr("d", path)
    .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
    .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
  document.getElementById("kom-list").innerHTML = feats.map((f) => f.id).sort((a, b) => a.localeCompare(b, "en")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  document.getElementById("map-note").textContent = y === "2013" ? "Kartet for 2013 bruker grensene fra 2011. Sør-Australia fikk nye grenser før valget, så kretsene der er omtrentlige." : y === "2010" ? "Kartet for 2010 bruker grensene fra 2011, som stort sett var de samme." : "";
  mapZoom(false);
  mapRecolor();
}
const drawMap = () => { buildMap().catch((err) => { console.error(err); document.getElementById("au-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; }); };
function mapZoom(animate = true) {
  if (!mp) return;
  const z = ZOOM[state.map.zoom];
  let t = d3.zoomIdentity;
  if (z) {
    const [x0, y0] = mp.proj([z[0], z[3]]);
    const [x1, y1] = mp.proj([z[2], z[1]]);
    const k = Math.min(60, 0.92 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
    t = d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  }
  (animate ? mp.svg.transition().duration(600) : mp.svg).call(mp.zoom.transform, t);
}
function mapRecolor() {
  if (!mp) return;
  mp.paths.attr("fill", (f) => mapFill(f)).classed("selected", (f) => f.id === state.map.sel);
  mp.paths.filter((f) => f.id === state.map.sel).raise();
  mapLegend();
  mapDetail();
}
function mapTip(ev, f) {
  const k = mp.lookup[norm(f.id)];
  if (!k) { tip.show(`<div class="tt-title">${escapeHtml(f.id)}</div>`, ev); return; }
  tip.show(`<div class="tt-title">${escapeHtml(k.n)} · ${state.mapYear}</div>${ttRow(`${swatch(k.wp)}${escapeHtml(k.w)}`, info(k.wp).short)}${k.pw != null ? ttRow("Førstepreferanser", fmt.pct(k.pw)) : ""}${k.m != null ? ttRow(`Margin mot ${info(k.ru).short}`, `${fmt.dec1(k.m)} poeng`) : ""}${k.tpp != null ? ttRow("Labor, TPP", fmt.pct(k.tpp)) : ""}${k.bak ? '<div class="small muted">Vunnet bakfra</div>' : ""}`, ev);
}
function mapLegend() {
  const lg = document.getElementById("map-legend");
  const kk = Object.values(mp.lookup);
  const metric = state.map.metric;
  const counts = (fn) => { const c = {}; for (const k of kk) { const v = fn(k); if (v) c[v] = (c[v] || 0) + 1; } return c; };
  if (metric === "winner" || metric === "first") {
    const c = counts(metric === "winner" ? (k) => k.wp : (k) => k.fp ?? k.wp);
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(c)).map((k) => `<span>${swatch(k)}${info(k).short} (${c[k]})</span>`).join("")}</div><div class="muted">${metric === "winner" ? "Partiet til kandidaten som vant kretsen." : "Partiet til kandidaten med flest førstepreferanser. Med flertallsvalg ville denne kandidaten ha vunnet."}</div>`;
  } else if (metric === "margin") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${cssVar("--text-3")})"></div><div class="grad-labels"><span>0</span><span>20 poeng eller mer</span></div><div class="muted">Fargen er vinnerens parti, sterkere jo større margin i to-kandidat-preferert stemme.</div>`;
  } else if (metric === "tpp") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${color("COA")},${neutral()},${color("ALP")})"></div><div class="grad-labels"><span>Koalisjonen 70 %</span><span>50</span><span>Labor 70 %</span></div><div class="muted">Topartipreferert stemme: alle stemmene fordelt til enten Labor eller koalisjonen.</div>`;
  } else {
    const p = kk.filter((k) => k.pref).length;
    const b = kk.filter((k) => k.bak).length;
    lg.innerHTML = `<div class="legend-row"><span>${swatchHtml(cssVar("--text-3"))}Vunnet bakfra (${b})</span><span>${swatchHtml(d3.interpolateRgb(neutral(), cssVar("--text-3"))(0.35))}Avgjort på preferanser (${p - b})</span><span>${swatchHtml(neutral())}Over 50 % av førstepreferansene (${kk.length - p})</span></div><div class="muted">Fargen er vinnerens parti.</div>`;
  }
}
function mapDetail() {
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-detail");
  const id = state.map.sel;
  const k = id && mp.lookup[norm(id)];
  if (!k) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; return; }
  name.textContent = `${k.n} · ${state.mapYear}`;
  sub.textContent = `${STATE_NAME[k.st] ?? k.st}${k.el ? ` · ${fmt.int(k.el)} innskrevne` : ""}${k.to && k.el ? ` · valgdeltakelse ${fmt.dec1((k.to / k.el) * 100)} %` : ""}`;
  const tot = k.fv;
  const tcp = Object.fromEntries((k.tcp || []).map(([j, v]) => [j, v]));
  const tcpTot = sum(tcp);
  const rows = k.c.map((c, j) => ({ c, j })).sort((p, q) => (q.c[2] || 0) - (p.c[2] || 0));
  el.innerHTML = `<table class="data"><thead><tr><th>Kandidat</th><th class="num">1. pref.</th><th class="num">TCP</th></tr></thead><tbody>${rows.map(({ c, j }) => `<tr><td class="nw">${swatch(c[1])}${c[3] ? "<strong>" : ""}${escapeHtml(c[0])}${c[3] ? "</strong>" : ""} <span class="muted small">${escapeHtml(info(c[1]).short)}</span></td><td class="num tabular">${fmt.dec1(((c[2] || 0) / tot) * 100)} %</td><td class="num tabular">${tcp[j] != null ? `${fmt.dec1((tcp[j] / tcpTot) * 100)} %` : ""}</td></tr>`).join("")}</tbody></table><p class="small muted" style="margin-top:8px">${k.bak ? "Vinneren lå bak etter førstepreferansene. " : k.pref ? "Avgjort på preferanser. " : ""}${k.tpp != null ? `Topartipreferert: Labor ${fmt.dec1(k.tpp)} %, koalisjonen ${fmt.dec1(100 - k.tpp)} %.` : ""}</p>`;
}
function initMap() {
  bindSeg("mapmetric", (v) => { state.map.metric = v; mapRecolor(); });
  bindSeg("mapzoom", (v) => { state.map.zoom = v; mapZoom(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = norm(ev.target.value.trim());
    if (!q || !mp) return;
    const f = mp.feats.find((x) => norm(x.id) === q) || mp.feats.find((x) => norm(x.id).includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = f.id;
    mapRecolor();
  });
  drawMap();
}

// ---------- Senatet ----------
// Huset med koalisjonen samlet, slik at det kan sammenlignes med Senatet.
const merged = (o) => { const out = {}; for (const [k, v] of Object.entries(o)) { const g = k === "LIB" || k === "NAT" ? "COA" : k; out[g] = (out[g] || 0) + v; } return out; };
const houseCoaGallagher = (a) => gallagher(merged(a.e.votes), merged(a.e.seats));
const senateGallagher = (s) => gallagher(s.votes, s.seats);
function renderSenate() {
  const ys = MAP_YEARS;
  lineChart(document.getElementById("senate-chart"), {
    xs: ys, tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, 25],
    series: [
      { name: "Representantenes hus", color: cssVar("--accent"), values: ys.map((y) => ({ x: y, y: houseCoaGallagher(A.get(y)) })) },
      { name: "Senatet", color: cssVar("--good"), values: ys.map((y) => ({ x: y, y: senateGallagher(E(y).senate) })) },
    ],
    onClick: (y) => { state.senateYear = y; sync(); renderSenateTable(); },
  });
  document.getElementById("senate-legend").innerHTML = `<span><i class="key" style="background:${cssVar("--accent")}"></i>Representantenes hus</span><span><i class="key" style="background:${cssVar("--good")}"></i>Senatet</span>`;
  renderSenateTable();
}
function renderSenateTable() {
  const e = E(state.senateYear);
  const s = e.senate;
  const vt = sum(s.votes);
  const keys = order(Object.keys({ ...s.votes, ...s.seats })).filter((k) => s.seats[k] || s.votes[k] / vt >= 0.01);
  const hs = merged(e.seats);
  const hv = merged(e.votes);
  const ht = sum(hv);
  document.getElementById("senate-desc").textContent = `${s.total} senatorer${e.year === 2016 ? " (begge kamre oppløst, hele Senatet på valg)" : " (halve Senatet)"}. Gallagher ${fmt.dec1(senateGallagher(s))} mot ${fmt.dec1(houseCoaGallagher(A.get(e.id)))} i huset.${e.year === 2013 ? " Senatsvalget i Vest-Australia ble kjent ugyldig og holdt på nytt i 2014; tallene her er fra det opprinnelige valget." : ""}`;
  document.getElementById("senate-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Senatet %</th><th>Senatorer</th><th>Huset %</th><th>Seter i huset</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).short)}</td><td>${fmt.dec1(((s.votes[k] || 0) / vt) * 100)}</td><td><strong>${s.seats[k] || 0}</strong></td><td>${fmt.dec1(((hv[k] || 0) / ht) * 100)}</td><td>${hs[k] || 0}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- simulator ----------
const sim = {};
const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
const simRun = (id, rules) => simulate(E(id), kretser(id), rules);
function renderSim() {
  const y = sim.year.value;
  const sys = sim.system.value;
  const pr = sys === "state" || sys === "pr";
  const noDiv = !kretser(y).length;
  for (const o of sim.system.options) o.disabled = noDiv && (o.value === "fptp" || o.value === "state");
  if (noDiv && (sys === "fptp" || sys === "state")) { sim.system.value = "pref"; renderSim(); return; }
  sim.method.disabled = !pr;
  sim.thr.disabled = !pr;
  sim.thrOut.textContent = !pr || +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const a = A.get(y);
  const res = simRun(y, simRules());
  const act = a.e.seats;
  const parties = Object.keys(res.seats).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((p, q) => res.seats[q] - res.seats[p])[0];
  const resBloc = (res.seats.ALP || 0) - coa(res.seats);
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.e.votes, res.seats)), `ved valget: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(top).short})`, `${res.seats[top]} av ${res.total}`, `${res.seats[top] * 2 > res.total ? "rent flertall" : `flertall krever ${Math.floor(res.total / 2) + 1}`} · faktisk ${act[top] || 0}`),
    kpi("Labor mot koalisjonen", `${res.seats.ALP || 0} – ${coa(res.seats)}`, `faktisk ${act.ALP || 0} – ${coa(act)} · ${resBloc > 0 ? "Labor størst" : resBloc < 0 ? "koalisjonen størst" : "likt"}`),
  ]);
  const keys = order(new Set([...Object.keys(res.seats), ...Object.keys(act), ...Object.keys(a.e.votes).filter((k) => pct(a, k) >= 1)]));
  const fptp = a.kk.length ? pluralityWins(a.kk) : null;
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>1. pref. %</th><th>Ledet i kretser</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${fptp ? fptp[k] || 0 : "–"}</td><td>${act[k] || 0}</td><td><strong>${res.seats[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 25],
    series: [
      { name: "Preferansevalg", color: cssVar("--text-3"), dashed: true, values: ids().map((id) => ({ x: id, y: A.get(id).gallagher })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: ids().map((id) => ({ x: id, y: !kretser(id).length && ["fptp", "state"].includes(sim.system.value) ? null : gallagher(E(id).votes, simRun(id, simRules()).seats) })) },
    ],
    onClick: (id) => { sim.year.value = id; renderSim(); },
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...ids()].reverse().map((id) => `<option value="${id}">${id}</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "pref"; sim.method.value = "sainte-lague"; sim.thr.value = 0; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderSvar(); renderYear(); renderDispro(); renderStrength(); renderTpp(); renderPref(); if (opptelling) renderCount(); renderDistricts(); renderSenate(); renderSim(); }
async function main() {
  D = await fetch("data/australia.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.id, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap();
  loadCounts().catch((err) => { console.error(err); document.getElementById("count-table").innerHTML = '<p class="muted small">Opptellingen kunne ikke lastes.</p>'; });
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); drawMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (mp) mapRecolor(); });
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
