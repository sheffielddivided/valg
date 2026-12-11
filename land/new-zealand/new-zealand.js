// New Zealand-studien: analyse og figurer.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { gallagher } from "../../assets/js/valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "../../assets/js/figurer.js";
import { simulate, proportional, electorateWins, CURRENT } from "./valgsystem.js";

initTheme();
const tip = tooltip();

const DARK = { NZF: "#a3a3a3", NAT: "#4f8ef0", MANA: "#c0475a", CTY: "#a8945a", MAO: "#c8744a" };
const MAP_YEARS = ["2008", "2011", "2014", "2017", "2020", "2023"];
const BOUNDS = { 2008: "2007", 2011: "2007", 2014: "2014", 2017: "2014", 2020: "2020", 2023: "2020" };
const MAIN = ["NAT", "LAB", "GRN", "ACT", "NZF", "MAO", "TOP"];
const state = { year: "2023", distYear: "2023", mapYear: "2023", dispro: "gallagher", strength: "votes", map: { layer: "g", metric: "winner", party: "NAT", sel: null } };
let D; let topo; const A = new Map();

const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
const color = (k) => (isDark() && DARK[k]) || info(k).color;
const swatch = (k) => swatchHtml(color(k));
const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
const ids = () => D.elections.map((e) => e.id);
const mmpIds = () => D.elections.filter((e) => e.system === "MMP").map((e) => e.id);
const E = (id) => A.get(id).e;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
const seatsWord = (n) => `${n} ${n === 1 ? "sete" : "seter"}`;
const norm = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^mt /, "mount ").replace(/[^a-z]/g, "");
const kretser = (id) => D.electorates[id];
const toElection = (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); };

function analyze(e) {
  const kk = kretser(e.id);
  const total = sum(e.votes);
  const S = e.seatsTotal;
  const pure = proportional(e.votes, S, { threshold: 0 });
  const parties = Object.keys(e.seats).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((a, b) => e.seats[b] - e.seats[a] || (e.votes[b] || 0) - (e.votes[a] || 0))[0];
  const votesTop = order(Object.keys(e.votes)).sort((a, b) => e.votes[b] - e.votes[a])[0];
  const wasted = Object.entries(e.votes).filter(([k]) => !e.seats[k]).reduce((n, [, v]) => n + v, 0);
  return {
    e, kk, total, S, pure, top, votesTop,
    gallagher: gallagher(e.votes, e.seats),
    bonus: (e.seats[top] / S) * 100 - ((e.votes[top] || 0) / total) * 100,
    majority: e.seats[top] * 2 > S,
    wastedPct: (wasted / total) * 100,
    enp: 1 / d3.sum(Object.values(e.seats), (s) => (s / S) ** 2),
    overhang: e.system === "MMP" ? S - 120 : 0,
    evTotal: e.evotes ? sum(e.evotes) : null,
  };
}
const pct = (a, k) => ((a.e.votes[k] || 0) / a.total) * 100;
const seatPct = (a, k) => ((a.e.seats[k] || 0) / a.S) * 100;
const epct = (a, k) => (a.evTotal ? ((a.e.evotes[k] || 0) / a.evTotal) * 100 : null);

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
}
function sync() {
  for (const [name, val] of [["main", state.year], ["dist", state.distYear], ["map", state.mapYear]]) {
    document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
  }
  document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
  document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = state.distYear; });
  for (const host of document.querySelectorAll("[data-picker]")) {
    const b = host.querySelector('[aria-selected="true"]');
    if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  }
}
function setYear(y) {
  state.year = y;
  state.distYear = y;
  renderDistricts();
  if (MAP_YEARS.includes(y) && state.mapYear !== y) { state.mapYear = y; state.map.sel = null; drawMap(); }
  sync();
  renderYear();
}

// ---------- toppen og kort svar ----------
const fppList = () => [...A.values()].filter((a) => a.e.system === "FPP");
const mmpList = () => [...A.values()].filter((a) => a.e.system === "MMP");
function coattails() {
  const out = [];
  for (const a of mmpList()) {
    const e = a.e;
    for (const k of order(Object.keys(e.seats))) {
      if (k === "IND" || k === "OTH") continue;
      if (pct(a, k) < 5 && e.seats[k] > (e.eseats[k] || 0)) out.push({ a, k, wins: e.eseats[k] || 0, seats: e.seats[k] });
    }
  }
  return out;
}
function renderHero() {
  const last = A.get(ids().at(-1));
  const gF = d3.mean(fppList(), (a) => a.gallagher);
  const gM = d3.mean(mmpList(), (a) => a.gallagher);
  const majF = fppList().filter((a) => a.majority).length;
  const majM = mmpList().filter((a) => a.majority);
  kpiHost("hero-kpis", [
    kpi("Gallagher-indeks, snitt", `${fmt.dec1(gF)} → ${fmt.dec1(gM)}`, `FPP 1935–1993 → MMP 1996–2023`),
    kpi("Ettpartiflertall", `${majF}/${fppList().length} → ${majM.length}/${mmpList().length}`, `under MMP bare ${majM.map((a) => `${info(a.top).short} ${a.e.year}`).join(", ") || "ingen"}`),
    kpi("Partier i parlamentet 2023", Object.keys(last.e.seats).filter((k) => k !== "IND").length, `effektivt antall ${fmt.dec1(last.enp)} · ${fmt.dec1(A.get("1990").enp)} i 1990`),
    kpi("Seter i 2023", last.S, `120 + ${last.overhang} overheng · 123 etter suppleringsvalget i Port Waikato`),
  ]);
}
function renderSvar() {
  const gF = d3.mean(fppList(), (a) => a.gallagher);
  const gM = d3.mean(mmpList(), (a) => a.gallagher);
  const a93 = A.get("1993"); const a78 = A.get("1978"); const a81 = A.get("1981");
  const a08 = A.get("2008"); const a20 = A.get("2020"); const a23 = A.get("2023");
  const ct = coattails();
  const overYears = mmpList().filter((a) => a.overhang > 0);
  document.getElementById("svar").innerHTML = `
    <div><h3>Skjevheten falt med to tredjedeler</h3><p>Under FPP var Gallagher-indeksen i snitt ${fmt.dec1(gF)}. Under MMP har den vært ${fmt.dec1(gM)}. Ved det siste FPP-valget i 1993 fikk National ${fmt.dec1(pct(a93, "NAT"))} prosent av stemmene og ${a93.e.seats.NAT} av ${a93.S} seter, et knapt flertall. Alliance fikk ${fmt.dec1(pct(a93, "ALL"))} prosent og ${a93.e.seats.ALL} seter. Under MMP har bare Labour i 2020 fått rent flertall, med ${fmt.dec1(pct(a20, "LAB"))} prosent av partistemmene og ${a20.e.seats.LAB} av 120 seter.</p></div>
    <div><h3>To valg vunnet av taperen</h3><p>I 1978 fikk Labour ${fmt.dec1(pct(a78, "LAB"))} prosent og National ${fmt.dec1(pct(a78, "NAT"))}, men National fikk ${a78.e.seats.NAT} seter mot Labours ${a78.e.seats.LAB}. I 1981 skjedde det igjen (${fmt.dec1(pct(a81, "LAB"))} mot ${fmt.dec1(pct(a81, "NAT"))} prosent, ${a81.e.seats.NAT} mot ${a81.e.seats.LAB} seter). Social Credit fikk ${fmt.dec1(pct(a78, "SC"))} og ${fmt.dec1(pct(a81, "SC"))} prosent, men bare ${a78.e.seats.SC} og ${a81.e.seats.SC} seter. En kongelig kommisjon anbefalte MMP i 1986. I en rådgivende folkeavstemning i 1992 ville 84,7 prosent bytte system, og i den bindende avstemningen i 1993 vant MMP med 53,9 prosent.</p></div>
    <div><h3>Ett kretssete teller mer enn fire prosent</h3><p>I 2008 fikk New Zealand First ${fmt.dec1(pct(a08, "NZF"))} prosent av partistemmene og ingen seter. ACT fikk ${fmt.dec1(pct(a08, "ACT"))} prosent, vant Epsom og fikk ${a08.e.seats.ACT} seter. ${ct.length} ganger fra 1996 til 2023 har et parti under 5 prosent fått listeseter fordi det vant en krets. Valgkommisjonen anbefalte i 2012 å fjerne denne regelen og senke sperregrensen til 4 prosent, men loven ble ikke endret.</p></div>
    <div><h3>Overheng fra Māori-kretsene</h3><p>Parlamentet har hatt flere enn 120 seter etter ${overYears.length} av ${mmpList().length} MMP-valg. Overhenget kommer nesten alltid fra Te Pāti Māori, som vinner Māori-kretser med en liten andel av partistemmene: i 2023 vant partiet ${a23.e.eseats.MAO} kretser med ${fmt.dec1(pct(a23, "MAO"))} prosent av partistemmene, nok til ${a23.e.seats.MAO - a23.overhang} seter, og parlamentet fikk ${a23.S} seter.</p></div>`;
}

// ---------- ett valg ----------
function renderYear() {
  const a = A.get(state.year);
  const e = a.e;
  const n = a.kk.length;
  const m = a.kk.filter((k) => k.maori).length;
  const mmp = e.system === "MMP";
  document.getElementById("rules-note").textContent = mmp
    ? `${e.year}: ${a.S} seter, ${n} fra valgkretsene (${m} Māori-kretser) og ${a.S - n} fra partilistene · sperregrense 5 % eller ett kretssete · Sainte-Laguë${a.overhang ? ` · ${a.overhang} ${a.overhang === 1 ? "overhengssete" : "overhengsseter"}` : ""}${e.year === 2023 ? " · Port Waikato valgt ved suppleringsvalg" : ""}.`
    : `${e.year}: ${a.S} seter i ${n} enmannskretser (${m} Māori-kretser) · flertallsvalg (FPP), én stemme.`;
  const t = a.top;
  kpiHost("year-kpis", [
    kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "lav skjevhet" : a.gallagher < 10 ? "moderat skjevhet" : "høy skjevhet"),
    kpi(`Største parti (${info(t).short})`, `${fmt.dec1(pct(a, t))} → ${fmt.dec1(seatPct(a, t))} %`, `${e.seats[t]} av ${a.S} seter${a.majority ? " · rent flertall" : ""}${a.votesTop !== t ? ` · ${info(a.votesTop).short} fikk flest stemmer` : ""}`),
    mmp ? kpi("Kretsseter / listeseter", `${n} / ${a.S - n}`, `${fmt.dec1(a.wastedPct)} % av partistemmene ga ikke sete`)
      : kpi("Stemmer uten sete", `${fmt.dec1(a.wastedPct)} %`, "til partier som ikke vant en krets"),
    kpi("Valgdeltakelse", e.turnout ? `${fmt.dec1(e.turnout)} %` : "–", e.year === 1978 ? "manntallet var overdrevet" : "av registrerte velgere"),
  ]);
  const host = document.getElementById("hemis");
  host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
  const common = { order: D.order, color, label: (k) => info(k).name, tip };
  hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
  hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Rent proporsjonalt" });
  const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
  document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';
  document.getElementById("bars-title").textContent = mmp ? "Partistemmer og seter" : "Stemmer og seter";
  document.getElementById("bars-desc").textContent = mmp
    ? "Lys stolpe viser andelen av partistemmene, mørk stolpe seteandelen, delt i kretsseter (heltrukket) og listeseter (lysere). Tallet til høyre er seter i forhold til ren forholdstallsfordeling."
    : "Lys stolpe viser andelen av stemmene, mørk stolpe seteandelen. Tallet til høyre er seter i forhold til ren forholdstallsfordeling.";
  document.getElementById("bars-legend").innerHTML = mmp
    ? '<span><i class="key key-votes"></i>Partistemmer</span><span><i class="key key-seats"></i>Kretsseter</span><span><i class="key key-seats" style="opacity:.55"></i>Listeseter</span>'
    : '<span><i class="key key-votes"></i>Stemmer</span><span><i class="key key-seats"></i>Seter</span>';
  const rows = order(Object.keys({ ...e.votes, ...e.seats })).filter((k) => pct(a, k) >= 0.5 || e.seats[k]).map((k) => ({ k, s: e.seats[k] || 0, p: a.pure[k] || 0, el: mmp ? e.eseats[k] || 0 : e.seats[k] || 0 }));
  const el = document.getElementById("bars");
  const w = widthOf(el);
  const rowH = 28;
  const mg = { l: 66, r: 52, t: 6, b: 22 };
  const h = mg.t + mg.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const max = d3.max(rows, (r) => Math.max(pct(a, r.k), seatPct(a, r.k)));
  const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([mg.l, w - mg.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - mg.t - mg.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${mg.t + i * rowH})`);
  g.append("text").attr("x", mg.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
  g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
  g.append("path").attr("d", (r) => roundedBar(x(0), 15, x(seatPct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", mmp ? 0.55 : 1);
  if (mmp) g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.el / a.S) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
  g.append("text").attr("x", w - mg.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
    .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
    .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow(mmp ? "Partistemmer" : "Stemmer", fmt.pct(pct(a, r.k)))}${mmp ? ttRow("Kretsstemmer", fmt.pct(epct(a, r.k))) : ""}${ttRow("Seter", `${r.s} (${fmt.pct(seatPct(a, r.k))})`)}${mmp ? ttRow("Kretsseter / listeseter", `${r.el} / ${r.s - r.el}`) : ""}${ttRow("Rent proporsjonalt", r.p)}`, ev))
    .on("pointerleave", () => tip.hide());
  const tk = order(Object.keys({ ...e.votes, ...e.seats }));
  document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>${mmp ? "Partistemmer" : "Stemmer"}</th><th>%</th>${mmp ? "<th>Kretsstemmer %</th><th>Kretsseter</th><th>Listeseter</th>" : ""}<th>Seter</th><th>Seter %</th></tr></thead><tbody>${tk.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.int(e.votes[k] || 0)}</td><td>${fmt.dec1(pct(a, k))}</td>${mmp ? `<td>${fmt.dec1(epct(a, k))}</td><td>${e.eseats[k] || 0}</td><td>${(e.seats[k] || 0) - (e.eseats[k] || 0)}</td>` : ""}<td>${e.seats[k] || 0}</td><td>${fmt.dec1(seatPct(a, k))}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- over tid ----------
const DISPRO = {
  gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom partienes andel av stemmene (under MMP: partistemmene) og setene. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 20] },
  bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn stemmer for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [-2, 25] },
  wasted: { t: "Stemmer uten sete", d: "Andelen av stemmene (under MMP: partistemmene) til partier som ikke fikk noe sete. Under FPP er dette bare partier som ikke vant en eneste krets; stemmene som ikke ga uttelling i kretsene, er langt flere.", get: (a) => a.wastedPct, f: (v) => `${fmt.dec1(v)} %`, dom: [0, 16] },
  enp: { t: "Effektivt antall partier i parlamentet", d: "Laakso–Taagepera-indeksen på seteandelene: 2 betyr to like store partier.", get: (a) => a.enp, f: (v) => fmt.dec1(v), dom: [1.5, 4] },
  turnout: { t: "Valgdeltakelse", d: "Andelen registrerte velgere som stemte. Manntallet i 1978 var sterkt overdrevet, så tallet det året er for lavt.", get: (a) => a.e.turnout, f: (v) => `${Math.round(v)} %`, dom: [60, 100] },
};
function renderDispro() {
  const c = DISPRO[state.dispro];
  document.getElementById("dispro-title").textContent = c.t;
  document.getElementById("dispro-desc").textContent = c.d;
  lineChart(document.getElementById("dispro-chart"), {
    xs: ids(), tip, yFormat: c.f, yDomain: c.dom, zero: state.dispro === "bonus", annotations: [{ x: "1996", text: "MMP" }],
    series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }],
    onClick: toElection,
  });
}
function renderStrength() {
  const el = document.getElementById("strength-chart");
  const useSeats = state.strength === "seats";
  const keys = D.order;
  const rows = [...A.values()].map((a) => { const o = { y: a.e.id }; for (const k of keys) o[k] = useSeats ? seatPct(a, k) : pct(a, k); return o; });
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
  svg.append("line").attr("x1", x("1996")).attr("x2", x("1996")).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 6 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)));
  if (m.r > 20) {
    const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent").style("cursor", "pointer")
    .on("pointermove", (ev) => {
      const px = d3.pointer(ev)[0];
      const r = rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
      hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
      tip.show(`<div class="tt-title">${r.y} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); })
    .on("click", (ev) => { const px = d3.pointer(ev)[0]; toElection(rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p)).y); });
  document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
}

// ---------- MMP ----------
function renderCoattail() {
  const ct = coattails();
  const near = [];
  for (const a of mmpList()) for (const k of Object.keys(a.e.votes)) if (k !== "OTH" && k !== "IND" && !a.e.seats[k] && pct(a, k) >= 3) near.push({ a, k });
  document.getElementById("coattail").innerHTML = `<table class="data"><thead><tr><th>Valg</th><th>Parti</th><th>Partistemmer</th><th>Kretser vunnet</th><th>Seter</th></tr></thead><tbody>${ct.map((r) => `<tr><td>${r.a.e.year}</td><td>${swatch(r.k)}${escapeHtml(info(r.k).short)}</td><td>${fmt.dec1(pct(r.a, r.k))} %</td><td>${r.wins}</td><td><strong>${r.seats}</strong></td></tr>`).join("")}</tbody></table><p class="small muted">Over 3 prosent uten noe sete: ${near.map((r) => `${info(r.k).short} ${r.a.e.year} (${fmt.dec1(pct(r.a, r.k))} %)`).join(", ")}.</p>`;
}
function renderWasted() {
  const el = document.getElementById("wasted-bars");
  const list = mmpList();
  const keysAll = order(new Set(list.flatMap((a) => Object.keys(a.e.votes).filter((k) => !a.e.seats[k]))));
  const rows = list.map((a) => { const o = { y: a.e.id }; for (const k of keysAll) o[k] = a.e.seats[k] ? 0 : pct(a, k); return o; });
  const stack = d3.stack().keys(keysAll)(rows);
  const w = widthOf(el);
  const rowH = 24;
  const m = { l: 44, r: 44, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, 10]).range([m.l, w - m.r]);
  const y = d3.scaleBand().domain(rows.map((r) => r.y)).range([m.t, h - m.b]).padding(0.25);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").selectAll("text").data(rows).join("text").attr("class", "label").attr("x", m.l - 8).attr("y", (r) => y(r.y) + y.bandwidth() / 2 + 4).attr("text-anchor", "end").text((r) => r.y);
  svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
    .attr("x", (d) => x(d[0])).attr("width", (d) => Math.max(0, x(d[1]) - x(d[0]))).attr("y", (d) => y(d.data.y)).attr("height", y.bandwidth())
    .attr("stroke", cssVar("--surface")).attr("stroke-width", 0.6).style("cursor", "pointer")
    .on("pointerenter pointermove", (ev, d) => {
      const a = A.get(d.data.y);
      tip.show(`<div class="tt-title">${a.e.year} · partistemmer uten sete</div>${keysAll.filter((k) => d.data[k] >= 0.05).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(d.data[k]))).join("")}${ttRow("I alt", fmt.pct(a.wastedPct))}`, ev);
    })
    .on("pointerleave", () => tip.hide())
    .on("click", (_, d) => toElection(d.data.y));
  svg.append("g").selectAll("text").data(list).join("text").attr("class", "label tabular").attr("x", (a) => x(a.wastedPct) + 5).attr("y", (a) => y(a.e.id) + y.bandwidth() / 2 + 4).text((a) => fmt.dec1(a.wastedPct));
}
function renderSplit() {
  const xs = mmpIds();
  const keys = ["NAT", "LAB", "GRN", "ACT", "NZF", "MAO"];
  lineChart(document.getElementById("split-chart"), {
    xs, tip, height: 280, zero: true, yFormat: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, yDomain: [-8, 12],
    series: keys.map((k) => ({ name: info(k).short, color: color(k), values: xs.map((id) => { const a = A.get(id); return { x: id, y: a.e.votes[k] ? epct(a, k) - pct(a, k) : null }; }) })),
    onClick: toElection,
  });
  document.getElementById("split-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short}</span>`).join("");
}

// ---------- valgkretser ----------
function renderMaori() {
  const el = document.getElementById("maori-chart");
  const rows = [...A.values()].map((a) => { const o = { y: a.e.id }; for (const k of a.kk.filter((x) => x.maori)) o[k.wp] = (o[k.wp] || 0) + 1; return o; });
  const keys = order(new Set(rows.flatMap((r) => Object.keys(r).filter((k) => k !== "y"))));
  for (const r of rows) for (const k of keys) r[k] ||= 0;
  const stack = d3.stack().keys(keys)(rows);
  const w = widthOf(el);
  const h = 240;
  const m = { l: 28, r: 8, t: 8, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleBand().domain(ids()).range([m.l, w - m.r]).padding(0.18);
  const y = d3.scaleLinear().domain([0, 7]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(7)).call((g) => g.select(".domain").remove());
  const step = w < 520 ? 6 : 3;
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => i % step === 0 || i === ids().length - 1)));
  svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
    .attr("x", (d) => x(d.data.y)).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => y(d[0]) - y(d[1])).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8)
    .on("pointerenter pointermove", (ev, d) => {
      const kk = A.get(d.data.y).kk.filter((k) => k.maori);
      tip.show(`<div class="tt-title">${d.data.y} · Māori-kretser</div>${kk.map((k) => ttRow(`${swatch(k.wp)}${escapeHtml(k.n)}`, escapeHtml(k.w))).join("")}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  document.getElementById("maori-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short}</span>`).join("");
}
function renderElectShare() {
  const xs = mmpIds();
  const keys = ["NAT", "LAB", "GRN", "ACT", "NZF", "MAO"];
  lineChart(document.getElementById("elect-share"), {
    xs, tip, height: 240, yFormat: (v) => `${Math.round(v)} %`, yDomain: [0, 100],
    series: keys.map((k) => ({ name: info(k).short, color: color(k), values: xs.map((id) => { const e = E(id); return { x: id, y: e.seats[k] ? ((e.eseats[k] || 0) / e.seats[k]) * 100 : null }; }) })),
    onClick: toElection,
  });
  document.getElementById("elect-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short}</span>`).join("");
}
function renderDistricts() {
  const y = state.distYear;
  const kk = kretser(y);
  {
    const el = document.getElementById("maj-chart");
    const rows = kk.filter((k) => k.maj != null);
    const max = d3.max(rows, (k) => k.maj);
    const bins = d3.bin().value((k) => k.maj).domain([0, max]).thresholds(d3.ticks(0, max, 12))(rows);
    const keys = order(new Set(rows.map((k) => k.wp)));
    const data = bins.map((b) => { const o = { x0: b.x0, x1: b.x1, items: b }; for (const k of keys) o[k] = b.filter((r) => r.wp === k).length; return o; });
    const stack = d3.stack().keys(keys)(data);
    const w = widthOf(el);
    const h = 260;
    const m = { l: 32, r: 12, t: 8, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, bins.at(-1).x1]).range([m.l, w - m.r]);
    const yy = d3.scaleLinear().domain([0, d3.max(data, (d) => d3.sum(keys, (k) => d[k]))]).nice().range([h - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 4 : 7).tickFormat((d) => fmt.int(d)));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Flertall (stemmer)");
    svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
      .attr("x", (d) => x(d.data.x0) + 1).attr("width", (d) => Math.max(0, x(d.data.x1) - x(d.data.x0) - 2)).attr("y", (d) => yy(d[1])).attr("height", (d) => yy(d[0]) - yy(d[1]))
      .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">Flertall ${fmt.int(d.data.x0)}–${fmt.int(d.data.x1)}</div>${d.data.items.slice().sort((p, q) => p.maj - q.maj).slice(0, 14).map((k) => ttRow(`${swatch(k.wp)}${escapeHtml(k.n)}`, fmt.int(k.maj))).join("")}${d.data.items.length > 14 ? `<div class="small muted">… og ${d.data.items.length - 14} til</div>` : ""}`, ev))
      .on("pointerleave", () => tip.hide());
  }
  const changed = kk.filter((k) => k.chg).length;
  const uc = kk.filter((k) => k.uc).length;
  document.getElementById("dist-desc").textContent = `${kk.length} kretser, ${kk.filter((k) => k.maori).length} av dem Māori-kretser (merket M). ${changed} skiftet parti${uc ? `, ${uc} hadde ingen motkandidat` : ""}. Sortert etter flertall, de mest marginale først.`;
  const rows = [...kk].sort((p, q) => (p.maj ?? 1e9) - (q.maj ?? 1e9));
  document.getElementById("dist-table").innerHTML = `<table class="data el-table"><thead><tr><th>Krets</th><th>Vinner</th><th>Nummer to</th><th></th><th>Flertall</th></tr></thead><tbody>${rows.map((k) => `<tr class="${k.maori ? "maori" : ""}"><td>${escapeHtml(k.n)}</td><td>${swatch(k.wp)}${escapeHtml(k.w || "")}</td><td>${k.sp ? swatch(k.sp) : ""}${escapeHtml(k.s || (k.uc ? "ingen motkandidat" : ""))}</td><td>${k.chg ? '<span class="small muted" title="Partiet tok kretsen fra et annet parti">skifte</span>' : ""}</td><td>${k.maj != null ? fmt.int(k.maj) : "–"}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- kart ----------
let mp = null;
const mapKretser = () => { const o = {}; for (const k of kretser(state.mapYear)) o[norm(k.n)] = k; return o; };
const partyVote = (k) => D.partyVoteByElectorate[state.mapYear]?.[k.n] ?? (() => { const pv = D.partyVoteByElectorate[state.mapYear]; if (!pv) return null; const key = Object.keys(pv).find((n) => norm(n) === norm(k.n)); return key ? pv[key] : null; })();
const pvTop = (pv) => Object.entries(pv).filter(([g]) => g !== "OTH").sort((a, b) => b[1] - a[1])[0]?.[0];
const hasPV = () => !!D.partyVoteByElectorate[state.mapYear] && Object.keys(D.partyVoteByElectorate[state.mapYear]).length > 0;
function mapFill(f) {
  const k = mp.lookup[norm(f.id)];
  if (!k) return neutral();
  const metric = state.map.metric;
  if (metric === "winner") return color(k.wp);
  if (metric === "majority") return k.maj == null ? neutral() : d3.interpolateRgb(neutral(), color(k.wp))(0.2 + 0.8 * Math.min(1, k.maj / mp.majMax));
  const pv = partyVote(k);
  if (!pv) return neutral();
  if (metric === "party") return color(pvTop(pv));
  if (metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (pv[state.map.party] || 0) / mp.scaleMax));
  return pvTop(pv) !== k.wp ? color(k.wp) : neutral();
}
function buildMap() {
  const host = document.getElementById("nz-map");
  host.innerHTML = "";
  const rect = host.getBoundingClientRect();
  const width = Math.round(rect.width) || 400;
  const height = Math.round(rect.height) || 500;
  const obj = `${state.map.layer}${BOUNDS[state.mapYear]}`;
  const feats = topojson.feature(topo, topo.objects[obj]).features;
  const all = { type: "FeatureCollection", features: feats };
  const proj = () => d3.geoTransverseMercator().rotate([-173, 0]);
  const pMain = proj().fitExtent([[8, 8], [width - 8, height - 8]], all);
  const path = d3.geoPath(pMain);
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", "Kart over New Zealand med valgkretsene");
  const g = svg.append("g");
  const layer = g.append("g");
  let data = feats.map((f) => ({ f, p: path }));
  // Auckland forstørret oppe til venstre (bare de allmenne kretsene; Māori-kretsene er store nok).
  if (state.map.layer === "g") {
    const akl = feats.filter((f) => { const [lon, lat] = d3.geoCentroid(f); return lon > 174.55 && lon < 175.1 && lat > -37.12 && lat < -36.7 && d3.geoArea(f) < 5e-6; });
    const fc = { type: "FeatureCollection", features: akl };
    const pA = proj().fitExtent([[10, 26], [width * 0.44, height * 0.36]], fc);
    const pathA = d3.geoPath(pA);
    const [[x0, y0], [x1, y1]] = pathA.bounds(fc);
    g.append("rect").attr("x", x0 - 6).attr("y", y0 - 18).attr("width", x1 - x0 + 12).attr("height", y1 - y0 + 24).attr("rx", 6).attr("fill", "none").attr("stroke", cssVar("--line"));
    g.append("text").attr("class", "label").style("font-size", "11px").attr("x", x0 - 1).attr("y", y0 - 6).text("Auckland");
    data = [...data, ...akl.map((f) => ({ f, p: pathA }))];
  }
  const zoom = d3.zoom().scaleExtent([1, 8]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
  svg.call(zoom);
  mp = { svg, g, zoom, feats, lookup: mapKretser(), scaleMax: 50, majMax: 15000 };
  mp.paths = layer.selectAll("path").data(data).join("path").attr("class", "kommune").attr("d", (d) => d.p(d.f))
    .on("pointerenter pointermove", (ev, d) => mapTip(ev, d.f)).on("pointerleave", () => tip.hide())
    .on("click", (_, d) => { state.map.sel = d.f.id; mapRecolor(); });
  document.getElementById("kom-list").innerHTML = feats.map((f) => f.id).sort((a, b) => a.localeCompare(b, "en")).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  mapControls();
  mapRecolor();
}
const drawMap = () => { if (topo) buildMap(); };
function mapControls() {
  const pvOk = hasPV();
  document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => { b.disabled = !pvOk && ["party", "share", "split"].includes(b.dataset.v); });
  if (!pvOk && ["party", "share", "split"].includes(state.map.metric)) {
    state.map.metric = "winner";
    document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner"));
  }
  document.getElementById("map-note").textContent = pvOk ? "" : "Partistemmene per krets finnes i datagrunnlaget fra 2017.";
  const host = document.getElementById("map-chips");
  host.hidden = state.map.metric !== "share";
  host.innerHTML = MAIN.filter((k) => D.parties[k]).map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
}
function mapRecolor() {
  if (!mp) return;
  const kk = Object.values(mp.lookup).filter((k) => (state.map.layer === "m") === k.maori);
  const majs = kk.map((k) => k.maj).filter((v) => v != null).sort(d3.ascending);
  mp.majMax = Math.max(2000, Math.ceil((d3.quantile(majs, 0.9) || 10000) / 1000) * 1000);
  if (hasPV()) {
    const vals = kk.map((k) => partyVote(k)?.[state.map.party] || 0).sort(d3.ascending);
    mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
  }
  mp.paths.attr("fill", (d) => mapFill(d.f)).classed("selected", (d) => d.f.id === state.map.sel);
  mp.paths.filter((d) => d.f.id === state.map.sel).raise();
  mapLegend(kk);
  mapDetail();
}
function mapTip(ev, f) {
  const k = mp.lookup[norm(f.id)];
  if (!k) { tip.show(`<div class="tt-title">${escapeHtml(f.id)} · ${state.mapYear}</div><div class="small muted">Kretsvalget ble avlyst etter at en kandidat døde. National vant suppleringsvalget i november.</div>`, ev); return; }
  const pv = partyVote(k);
  tip.show(`<div class="tt-title">${escapeHtml(k.n)} · ${state.mapYear}</div>${ttRow(`${swatch(k.wp)}${escapeHtml(k.w)}`, info(k.wp).short)}${k.maj != null ? ttRow("Flertall", fmt.int(k.maj)) : ""}${k.s ? ttRow(`Nummer to${k.sp ? ` (${info(k.sp).short})` : ""}`, escapeHtml(k.s)) : ""}${pv ? ttRow("Flest partistemmer", `${info(pvTop(pv)).short} ${fmt.pct(pv[pvTop(pv)])}`) : ""}${state.map.metric === "share" && pv ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(pv[state.map.party] || 0)) : ""}`, ev);
}
function mapLegend(kk) {
  const lg = document.getElementById("map-legend");
  const metric = state.map.metric;
  const counts = (fn) => { const c = {}; for (const k of kk) { const v = fn(k); if (v) c[v] = (c[v] || 0) + 1; } return c; };
  if (metric === "winner" || metric === "party") {
    const c = counts(metric === "winner" ? (k) => k.wp : (k) => { const pv = partyVote(k); return pv && pvTop(pv); });
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(c)).map((k) => `<span>${swatch(k)}${info(k).short} (${c[k]})</span>`).join("")}</div><div class="muted">${metric === "winner" ? "Partiet til kandidaten som vant kretsen." : "Partiet med flest partistemmer i kretsen."}</div>`;
  } else if (metric === "majority") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${cssVar("--text-3")})"></div><div class="grad-labels"><span>0</span><span>${fmt.int(mp.majMax)} stemmer eller mer</span></div><div class="muted">Fargen er vinnerens parti, sterkere jo større flertall.</div>`;
  } else if (metric === "share") {
    lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
  } else {
    const c = counts((k) => { const pv = partyVote(k); return pv && pvTop(pv) !== k.wp ? k.wp : null; });
    lg.innerHTML = `<div class="legend-row">${order(Object.keys(c)).map((k) => `<span>${swatch(k)}${info(k).short} (${c[k]})</span>`).join("") || "<span>Ingen</span>"}</div><div class="muted">Kretser der vinneren kom fra et annet parti enn det som fikk flest partistemmer.</div>`;
  }
}
function mapDetail() {
  const name = document.getElementById("map-name");
  const sub = document.getElementById("map-sub");
  const el = document.getElementById("map-detail");
  const id = state.map.sel;
  const k = id && mp.lookup[norm(id)];
  if (!id) { name.textContent = "Velg en valgkrets"; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; return; }
  if (!k) { name.textContent = `${id} · ${state.mapYear}`; sub.textContent = "Kretsvalget ble avlyst etter at en kandidat døde. National vant suppleringsvalget i november 2023."; el.innerHTML = ""; return; }
  name.textContent = `${k.n} · ${state.mapYear}`;
  sub.textContent = `${k.maori ? "Māori-krets" : "Allmenn krets"}${k.chg ? " · skiftet parti" : ""}`;
  const pv = partyVote(k);
  el.innerHTML = `<table class="data"><tbody><tr><th>Vinner</th><td class="nw">${swatch(k.wp)}${escapeHtml(k.w)} (${escapeHtml(info(k.wp).short)})</td></tr>${k.s ? `<tr><th>Nummer to</th><td class="nw">${k.sp ? swatch(k.sp) : ""}${escapeHtml(k.s)}${k.sp ? ` (${escapeHtml(info(k.sp).short)})` : ""}</td></tr>` : ""}<tr><th>Flertall</th><td>${k.maj != null ? fmt.int(k.maj) : "–"}</td></tr></tbody></table>${pv ? `<h4 class="small" style="margin:14px 0 6px">Partistemmer i kretsen</h4><table class="data"><tbody>${order(Object.keys(pv)).sort((p, q) => pv[q] - pv[p]).map((g) => `<tr><td>${swatch(g)}${escapeHtml(info(g).short)}</td><td style="text-align:right">${fmt.dec1(pv[g])} %</td></tr>`).join("")}</tbody></table>` : ""}`;
}
async function initMap() {
  topo = await fetch("data/kart.json").then((r) => r.json());
  bindSeg("mapmetric", (v) => { state.map.metric = v; mapControls(); mapRecolor(); });
  bindSeg("maplayer", (v) => { state.map.layer = v; state.map.sel = null; buildMap(); });
  document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; mapControls(); mapRecolor(); });
  document.getElementById("kom-search").addEventListener("change", (ev) => {
    const q = norm(ev.target.value.trim());
    if (!q || !mp) return;
    const f = mp.feats.find((x) => norm(x.id) === q) || mp.feats.find((x) => norm(x.id).includes(q));
    if (!f) return;
    ev.target.value = "";
    state.map.sel = f.id;
    mapRecolor();
  });
  buildMap();
}

// ---------- simulator ----------
const sim = {};
function simRules(id) {
  const e = E(id);
  const base = sim.base.value === "actual" ? (e.system === "MMP" ? 120 : e.seatsTotal) : +sim.base.value;
  return { system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100, coattail: sim.coat.checked, overhang: sim.over.checked, base };
}
const actualRules = (id) => (E(id).system === "MMP" ? CURRENT : { system: "fpp" });
const simRun = (id, rules) => simulate(E(id), kretser(id), rules);
function renderSim() {
  const y = sim.year.value;
  const sys = sim.system.value;
  sim.method.disabled = sys === "fpp";
  sim.thr.disabled = sys === "fpp";
  sim.coat.disabled = sys !== "mmp";
  sim.over.disabled = sys !== "mmp";
  sim.base.disabled = sys === "fpp";
  sim.thrOut.textContent = sys === "fpp" || +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
  const a = A.get(y);
  const rules = simRules(y);
  const res = simRun(y, rules);
  const act = a.e.seats;
  const wins = electorateWins(a.kk);
  const parties = Object.keys(res.seats).filter((k) => k !== "IND" && k !== "OTH");
  const top = parties.sort((p, q) => res.seats[q] - res.seats[p])[0];
  kpiHost("sim-kpis", [
    kpi("Gallagher, simulert", fmt.dec1(gallagher(a.e.votes, res.seats)), `ved valget: ${fmt.dec1(a.gallagher)}`),
    kpi(`Største parti (${info(top).short})`, `${res.seats[top]} av ${res.total}`, `${res.seats[top] * 2 > res.total ? "rent flertall" : `flertall krever ${Math.floor(res.total / 2) + 1}`} · faktisk ${act[top] || 0} av ${a.S}`),
    kpi("Overheng", res.overhang ? `${res.overhang} ${res.overhang === 1 ? "sete" : "seter"}` : "ingen", sys === "mmp" ? `${a.kk.length} kretser · ${res.total - a.kk.length} listeseter` : sys === "fpp" ? `${a.kk.length} kretser, ingen lister` : "ingen kretser"),
  ]);
  const keys = order(new Set([...Object.keys(res.seats), ...Object.keys(act), ...Object.keys(a.e.votes).filter((k) => pct(a, k) >= 1)]));
  sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Kretser</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${wins[k] || 0}</td><td>${act[k] || 0}</td><td><strong>${res.seats[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
  lineChart(document.getElementById("sim-all-chart"), {
    xs: ids(), tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, 20], annotations: [{ x: "1996", text: "MMP" }],
    series: [
      { name: "Reglene ved valget", color: cssVar("--text-3"), dashed: true, values: ids().map((id) => ({ x: id, y: A.get(id).gallagher })) },
      { name: "Valgte regler", color: cssVar("--accent"), values: ids().map((id) => ({ x: id, y: gallagher(E(id).votes, simRun(id, simRules(id)).seats) })) },
    ],
    onClick: (id) => { sim.year.value = id; renderSim(); },
  });
}
function initSim() {
  for (const k of ["year", "system", "method", "thr", "table", "coat", "over", "base"]) sim[k] = document.getElementById(`sim-${k}`);
  sim.thrOut = document.getElementById("sim-thr-out");
  sim.year.innerHTML = [...ids()].reverse().map((id) => `<option value="${id}">${id} (${E(id).system})</option>`).join("");
  for (const el of [sim.year, sim.system, sim.method, sim.thr, sim.coat, sim.over, sim.base]) el.addEventListener("input", renderSim);
  document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "mmp"; sim.method.value = "sainte-lague"; sim.thr.value = 5; sim.coat.checked = true; sim.over.checked = true; sim.base.value = "120"; renderSim(); });
}

// ---------- oppstart ----------
function renderAll() { renderHero(); renderSvar(); renderYear(); renderDispro(); renderStrength(); renderCoattail(); renderWasted(); renderSplit(); renderMaori(); renderElectShare(); renderDistricts(); renderSim(); }
async function main() {
  D = await fetch("data/new-zealand.json").then((r) => r.json());
  for (const e of D.elections) A.set(e.id, analyze(e));
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap().catch((err) => { console.error(err); document.getElementById("nz-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
