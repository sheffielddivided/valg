// Presidentvalget i Frankrike 2027: målingssnitt, Polymarket og sammenligning.
import { initTheme, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, bindSeg, kpi } from "../../assets/js/figurer.js";
import { snitt, serie, datoer, andreRunde, hovedHypotese, normaliser } from "./snitt.js";

initTheme();
const tip = tooltip();

const FRYS = [["2027-04-17", "2027-04-18"], ["2027-05-01", "2027-05-02"]];
const state = { range: "180", market: "vinner", chosen: null, shown: 15 };
let D; let NOW; let AVG; let PREV;

const info = (n) => D.kandidater[n] ?? { parti: "", farge: "#9a9a9a" };
const color = (n) => info(n).farge;
const swatch = (n) => swatchHtml(color(n));
const kort = (n) => (n.includes(" ") ? n.split(" ").slice(1).join(" ") : n);
const dFmt = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });
const dShort = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short" });
const date = (iso) => dFmt.format(new Date(`${iso}T12:00:00Z`));
const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
const pctTxt = (x, d = 1) => (x == null ? "–" : `${d ? fmt.dec1(x) : Math.round(x)} %`);
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const ranked = () => Object.entries(AVG).sort((a, b) => b[1].snitt - a[1].snitt);
// «Videre til andre runde» har mange tynne kontrakter med høye salgskurser, så der brukes midtkursen uten normalisering.
const pm = (key, total) => (key === "andre_runde" ? Object.fromEntries(D.marked[key].kurser.map((r) => [r.navn, r.p])) : normaliser(D.marked[key].kurser, total));

// ---------- tidsfigur ----------
function timeChart(el, { series, dots = [], events = [], from, to, yMax, yFmt = (v) => `${Math.round(v)} %`, height = 360 }) {
  const w = widthOf(el);
  const h = height;
  const m = { l: 40, r: w > 640 ? 110 : 14, t: 10, b: events.length ? 40 : 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleUtc().domain([new Date(from), new Date(to)]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([h - m.b, m.t]);
  const axisY = h - m.b + (events.length ? 0 : 0);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(yFmt)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${axisY})`).call(d3.axisBottom(x).ticks(w < 520 ? 4 : 8).tickFormat(d3.utcFormat("%b %y")));
  const inRange = (d) => d >= from && d <= to;
  svg.append("g").selectAll("circle").data(dots.filter((p) => inRange(p.d))).join("circle")
    .attr("cx", (p) => x(new Date(p.d))).attr("cy", (p) => y(p.y)).attr("r", 2.6).attr("fill", (p) => p.color).attr("opacity", 0.35);
  const line = d3.line().x((v) => x(new Date(v.d))).y((v) => y(v.y)).curve(d3.curveMonotoneX);
  for (const s of series) {
    const vals = s.values.filter((v) => inRange(v.d));
    svg.append("path").attr("d", line(vals)).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 2.4).attr("stroke-linejoin", "round");
  }
  if (m.r > 20) {
    const last = series.map((s) => ({ s, v: s.values.filter((v) => inRange(v.d)).at(-1) })).filter((o) => o.v).map((o) => ({ ...o, pos: y(o.v.y) })).sort((a, b) => a.pos - b.pos);
    for (let i = 1; i < last.length; i++) last[i].pos = Math.max(last[i].pos, last[i - 1].pos + 13);
    svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", (o) => x(new Date(o.v.d)) + 6).attr("y", (o) => o.pos + 4)
      .text((o) => `${kort(o.s.name)} ${yFmt(o.v.y)}`);
  }
  const ev = events.filter((e) => inRange(e.dato));
  svg.append("g").selectAll("line").data(ev).join("line").attr("x1", (e) => x(new Date(e.dato))).attr("x2", (e) => x(new Date(e.dato)))
    .attr("y1", h - 12).attr("y2", h - 4).attr("stroke", cssVar("--text-3")).attr("stroke-width", 2);
  svg.append("g").selectAll("rect").data(ev).join("rect").attr("x", (e) => x(new Date(e.dato)) - 5).attr("y", h - 16).attr("width", 10).attr("height", 16).attr("fill", "transparent")
    .on("pointerenter pointermove", (event, e) => tip.show(`<div class="tt-title">${date(e.dato)}</div><div style="max-width:260px">${escapeHtml(e.tekst)}</div>`, event))
    .on("pointerleave", () => tip.hide());
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  const allD = [...new Set(series.flatMap((s) => s.values.map((v) => v.d)))].filter(inRange).sort();
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointermove", (event) => {
      if (!allD.length) return;
      const t = x.invert(d3.pointer(event)[0]).toISOString().slice(0, 10);
      const d = allD.reduce((a, b) => (Math.abs(Date.parse(b) - Date.parse(t)) < Math.abs(Date.parse(a) - Date.parse(t)) ? b : a));
      hl.attr("x1", x(new Date(d))).attr("x2", x(new Date(d))).style("opacity", 1);
      const rows = series.map((s) => ({ s, v: s.values.find((q) => q.d === d) })).filter((o) => o.v).sort((a, b) => b.v.y - a.v.y)
        .map((o) => ttRow(`${swatchHtml(o.s.color)}${escapeHtml(kort(o.s.name))}`, yFmt(o.v.y, true))).join("");
      tip.show(`<div class="tt-title">${date(d)}</div>${rows}`, event);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
}

// ---------- toppen ----------
function renderHero() {
  const r = ranked();
  const [l, s] = r;
  const win = pm("vinner", 1);
  const fav = Object.entries(win).sort((a, b) => b[1] - a[1])[0];
  const days = Math.ceil((Date.parse(`${D.meta.forsteRunde}T06:00:00Z`) - Date.now()) / 86400000);
  const since = addDays(NOW, -30);
  kpiHost("hero-kpis", [
    kpi("Størst i målingene", `${escapeHtml(kort(l[0]))} ${pctTxt(l[1].snitt)}`, `${escapeHtml(kort(s[0]))} ${pctTxt(s[1].snitt)} på andreplass`),
    kpi("Favoritt på Polymarket", `${escapeHtml(kort(fav[0]))} ${pctTxt(fav[1] * 100, 0)}`, "sannsynlighet for å vinne valget"),
    kpi("Målinger siste 30 dager", D.forste.filter((p) => p.slutt > since).length, `${D.forste.length} siden ${new Date(D.forste.at(-1).slutt).getFullYear()}`),
    kpi("Dager til første runde", days > 0 ? days : "–", date(D.meta.forsteRunde)),
  ]);
  document.getElementById("status").textContent = `Data hentet ${date(D.meta.hentet.slice(0, 10))} kl. ${D.meta.hentet.slice(11, 16)} UTC · siste måling ${date(D.forste[0].slutt)}`;
  document.getElementById("footer-time").textContent = `Sist oppdatert ${date(D.meta.hentet.slice(0, 10))}.`;
  const today = new Date().toISOString().slice(0, 10);
  const frys = FRYS.find(([a, b]) => today >= a && today <= b);
  if (frys) {
    const el = document.getElementById("frys");
    el.hidden = false;
    el.textContent = "Fransk lov forbyr publisering av målinger fra lørdagen før valget til valglokalene stenger. Tallene på siden er derfor ikke oppdatert i dag og i går.";
  }
}
function renderSvar() {
  const r = ranked();
  const adv = pm("andre_runde");
  const win = pm("vinner", 1);
  const [l, s, t] = r;
  const cards = [];
  cards.push(`<div><h3>${escapeHtml(l[0])} leder i målingene</h3><p>${escapeHtml(kort(l[0]))} har ${pctTxt(l[1].snitt)} i snittet for første runde, ${fmt.dec1(l[1].snitt - s[1].snitt)} poeng foran ${escapeHtml(s[0])} (${pctTxt(s[1].snitt)}). Polymarket gir ${escapeHtml(kort(l[0]))} ${pctTxt((adv[l[0]] || 0) * 100, 0)} sjanse for å gå videre til andre runde.</p></div>`);
  const contenders = r.slice(1, 5).map(([n, v]) => `${escapeHtml(kort(n))} ${pctTxt(v.snitt)}`).join(", ");
  cards.push(`<div><h3>Kampen om andreplassen</h3><p>Etter ${escapeHtml(kort(l[0]))} følger ${contenders}. Forskjellen mellom ${escapeHtml(kort(s[0]))} og ${escapeHtml(kort(t[0]))} er ${fmt.dec1(s[1].snitt - t[1].snitt)} poeng, og flere av kandidatene måles bare i noen av oppsettene.</p></div>`);
  const pairs = currentPairs();
  if (pairs.length) {
    const closest = pairs[0];
    cards.push(`<div><h3>Andre runde</h3><p>${escapeHtml(closest.a)} er den som ligger best an mot ${escapeHtml(closest.b)}, med ${pctTxt(closest.r.a)} mot ${pctTxt(100 - closest.r.a)} i snittet av ${closest.r.antall} ${closest.r.antall === 1 ? "måling" : "målinger"}. ${pairs.length > 1 ? `Svakest står ${escapeHtml(kort(pairs.at(-1).a))} med ${pctTxt(pairs.at(-1).r.a)}.` : ""}</p></div>`);
  }
  const rank = Object.fromEntries(r.map(([n], i) => [n, i + 1]));
  const gap = Object.entries(win).filter(([n]) => rank[n] && rank[n] > 2).sort((a, b) => b[1] - a[1])[0];
  if (gap) {
    const [n, p] = gap;
    cards.push(`<div><h3>Markedet tror mer på ${escapeHtml(kort(n))}</h3><p>Polymarket gir ${escapeHtml(n)} ${pctTxt(p * 100, 0)} sjanse til å vinne valget og ${pctTxt((adv[n] || 0) * 100, 0)} til å gå videre, selv om ${escapeHtml(kort(n))} er nummer ${rank[n]} i målingene med ${pctTxt(AVG[n].snitt)}. Markedet ser ut til å vente at ${escapeHtml(kort(n))} vil stige.</p></div>`);
  }
  document.getElementById("svar").innerHTML = cards.join("");
}

// ---------- første runde ----------
function defaultChosen() {
  return ranked().filter(([, v]) => v.antall >= 5).slice(0, 7).map(([n]) => n);
}
function renderChips() {
  const host = document.getElementById("cand-chips");
  const list = ranked().filter(([, v]) => v.antall >= 3).slice(0, 14).map(([n]) => n);
  host.innerHTML = list.map((n) => `<button type="button" class="chip" data-k="${escapeHtml(n)}" aria-pressed="${state.chosen.includes(n)}">${swatch(n)}${escapeHtml(kort(n))}</button>`).join("");
}
function renderPolls() {
  const from = state.range === "all" ? D.forste.at(-1).slutt : addDays(NOW, -+state.range);
  const ds = datoer(addDays(from, -7), NOW, state.range === "all" ? 14 : 3);
  const S = serie(D.forste, ds);
  const chosen = state.chosen;
  const series = chosen.filter((n) => S[n]).map((n) => ({ name: n, color: color(n), values: S[n].map((v) => ({ d: v.dato, y: v.snitt })) }));
  const dots = [];
  for (const p of D.forste) {
    const h = hovedHypotese(p);
    for (const n of chosen) if (h[n] != null) dots.push({ d: p.slutt, y: h[n], color: color(n) });
  }
  const yMax = Math.max(20, d3.max(dots.filter((p) => p.d >= from), (p) => p.y) || 0, d3.max(series.flatMap((s) => s.values.map((v) => v.y))) || 0);
  timeChart(document.getElementById("poll-chart"), { series, dots, events: D.hendelser, from, to: NOW, yMax });
  document.getElementById("poll-legend").innerHTML = chosen.map((n) => `<span>${swatch(n)}${escapeHtml(n)}${info(n).parti ? ` <span class="muted">(${escapeHtml(info(n).parti)})</span>` : ""}</span>`).join("");
}
function renderAvgTable() {
  const adv = pm("andre_runde");
  const win = pm("vinner", 1);
  const rows = ranked().filter(([n, v]) => v.snitt >= 1 || (win[n] || 0) >= 0.01);
  const pmOnly = Object.keys(win).filter((n) => !AVG[n] && win[n] >= 0.01);
  const ch = (n) => (PREV[n] ? AVG[n].snitt - PREV[n].snitt : null);
  const tr = ([n, v]) => `<tr><td>${swatch(n)}${escapeHtml(n)} <span class="muted small">${escapeHtml(info(n).parti)}</span></td><td><strong>${fmt.dec1(v.snitt)}</strong></td><td class="muted">${fmt.dec1(v.min)}–${fmt.dec1(v.max)}</td><td>${v.antall}${v.antall < 3 ? ' <span class="muted">(få)</span>' : ""}</td><td class="${ch(n) > 0.5 ? "pos" : ch(n) < -0.5 ? "neg" : ""}">${ch(n) == null ? "–" : fmt.pp(ch(n))}</td><td>${pctTxt((adv[n] ?? 0) * 100, 0)}</td><td>${pctTxt((win[n] ?? 0) * 100, 0)}</td></tr>`;
  document.getElementById("avg-table").innerHTML = `<table class="data"><thead><tr><th>Kandidat</th><th>Snitt %</th><th>Spenn</th><th>Målinger</th><th>30 dager</th><th>Videre (PM)</th><th>Vinner (PM)</th></tr></thead><tbody>${rows.map(tr).join("")}${pmOnly.map((n) => `<tr><td>${swatch(n)}${escapeHtml(n)} <span class="muted small">ikke i målingene nå</span></td><td>–</td><td></td><td>0</td><td></td><td>${pctTxt((adv[n] ?? 0) * 100, 0)}</td><td>${pctTxt(win[n] * 100, 0)}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- andre runde ----------
function pairsOf(aktuell) {
  const keys = [...new Set(D.andre.filter((p) => p.aktuell === aktuell).map((p) => p.par.join("|")))];
  return keys.map((k) => {
    const [a, b] = k.split("|");
    const r = andreRunde(D.andre, a, b, NOW, aktuell ? undefined : { halvering: 60, vindu: 2000 });
    return r && { a, b, r };
  }).filter(Boolean).sort((p, q) => q.r.a - p.r.a);
}
function currentPairs() { return pairsOf(true); }
function renderH2H(id, pairs) {
  document.getElementById(id).innerHTML = pairs.map(({ a, b, r }) => `<div class="h2h-row">
    <div class="h2h-names"><span>${swatch(a)}<strong>${escapeHtml(a)}</strong></span><span><strong>${escapeHtml(b)}</strong>${swatch(b)}</span></div>
    <div class="h2h-bar"><span style="width:${r.a}%;background:${color(a)}">${fmt.dec1(r.a)} %</span><span style="width:${100 - r.a}%;background:${color(b)}">${fmt.dec1(100 - r.a)} %</span><i class="h2h-mid"></i></div>
    <div class="h2h-sub">${r.antall} ${r.antall === 1 ? "måling" : "målinger"} i snittet · siste: ${escapeHtml(r.siste.firma)} ${date(r.siste.slutt)}</div></div>`).join("") || '<p class="muted">Ingen målinger.</p>';
}

// ---------- Polymarket ----------
const MARKET = {
  vinner: { t: "Sannsynlighet for å vinne valget", d: "Normalisert så kandidatene summerer til 100 prosent.", total: 1 },
  andre_runde: { t: "Sannsynlighet for å gå videre", d: "Midtkursen uten normalisering. To kandidater går videre, så kursene burde summere til 200 prosent. De gjør ikke det, fordi de mange tynne kontraktene for kandidater med små sjanser handles over verdien.", total: null },
  forste_runde: { t: "Sannsynlighet for flest stemmer i første runde", d: "Normalisert til 100 prosent. Markedet har mindre omsetning enn hovedmarkedet.", total: 1 },
};
function renderMarket() {
  const M = D.marked[state.market];
  const c = MARKET[state.market];
  const norm = pm(state.market, c.total);
  const raw = M.kurser.reduce((a, r) => a + r.p, 0);
  kpiHost("market-kpis", [
    kpi("Omsetning i alt", `${fmt.dec1(M.volum / 1e6)} mill. $`, `<a href="${M.url}" rel="noopener">${escapeHtml(M.tittel)}</a>`),
    kpi("Likviditet nå", `${fmt.dec1(M.likviditet / 1e6)} mill. $`, "ordre som ligger i markedet"),
    kpi("Sum av kursene", `${Math.round(raw * 100)} %`, c.total ? `skal være ${c.total * 100} %, overskuddet er normalisert bort` : "skal være 200 %, ikke normalisert"),
  ]);
  document.getElementById("market-title").textContent = c.t;
  document.getElementById("market-desc").textContent = c.d;
  const rows = M.kurser.filter((r) => norm[r.navn] >= 0.005).slice(0, 14);
  const el = document.getElementById("market-bars");
  const w = widthOf(el);
  const rowH = 26;
  const m = { l: 104, r: 52, t: 4, b: 22 };
  const h = m.t + m.b + rows.length * rowH;
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, Math.max(0.1, d3.max(rows, (r) => norm[r.navn]))]).nice().range([m.l, w - m.r]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((v) => `${Math.round(v * 100)} %`)).call((g) => g.select(".domain").remove());
  const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").text((r) => kort(r.navn));
  g.append("path").attr("d", (r) => roundedBar(x(0), 6, x(norm[r.navn]) - x(0), 14)).attr("fill", (r) => color(r.navn));
  g.append("text").attr("class", "label tabular").attr("x", w - m.r + 6).attr("y", 17).text((r) => `${fmt.dec1(norm[r.navn] * 100)} %`);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.navn)}${escapeHtml(r.navn)}</div>${ttRow(c.total ? "Normalisert" : "Sannsynlighet", fmt.pct(norm[r.navn] * 100))}${ttRow("Kurs (midt)", `${fmt.dec1(r.p * 100)} ¢`)}${ttRow("Kjøp / salg", `${fmt.dec1(r.bud * 100)} / ${fmt.dec1(r.salg * 100)} ¢`)}${ttRow("Endring siste uke", `${fmt.pp(r.uke * 100)} poeng`)}${ttRow("Omsetning", `${fmt.int(r.volum)} $`)}`, ev))
    .on("pointerleave", () => tip.hide());
  const H = M.historikk;
  const names = Object.keys(H).filter((n) => H[n].length).sort((a, b) => (H[b].at(-1)[1] - H[a].at(-1)[1])).slice(0, 7);
  const allD = names.flatMap((n) => H[n].map(([d]) => d)).sort();
  if (!allD.length) { document.getElementById("market-chart").innerHTML = '<p class="muted">Ingen historikk.</p>'; return; }
  const series = names.map((n) => ({ name: n, color: color(n), values: H[n].map(([d, p]) => ({ d, y: p * 100 })) }));
  timeChart(document.getElementById("market-chart"), { series, from: allD[0], to: allD.at(-1), yMax: Math.max(20, d3.max(series.flatMap((s) => s.values.map((v) => v.y)))), height: 320 });
  document.getElementById("market-legend").innerHTML = names.map((n) => `<span>${swatch(n)}${escapeHtml(kort(n))}</span>`).join("");
}

// ---------- sammenligning ----------
function renderCompare() {
  const adv = pm("andre_runde");
  const win = pm("vinner", 1);
  const pts = Object.entries(AVG).filter(([n, v]) => v.snitt >= 1.5 || (adv[n] || 0) >= 0.03).map(([n, v]) => ({ n, x: v.snitt, y: (adv[n] || 0) * 100, w: (win[n] || 0) * 100, few: v.antall < 3 }));
  const el = document.getElementById("cmp-chart");
  const w = widthOf(el);
  const h = Math.min(420, Math.max(300, w * 0.55));
  const m = { l: 46, r: 16, t: 12, b: 40 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([0, Math.max(40, d3.max(pts, (p) => p.x) + 3)]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${v} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 4 : 8).tickFormat((v) => `${v} %`));
  svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("snitt i målingene, første runde");
  svg.append("text").attr("class", "label").attr("x", m.l + 4).attr("y", m.t + 10).text("Polymarket: videre til andre runde");
  const r = d3.scaleSqrt().domain([0, 60]).range([4, 18]);
  const g = svg.append("g").selectAll("g").data(pts.sort((a, b) => b.w - a.w)).join("g").attr("transform", (p) => `translate(${x(p.x)},${y(p.y)})`);
  g.append("circle").attr("r", (p) => r(p.w)).attr("fill", (p) => color(p.n)).attr("fill-opacity", 0.75).attr("stroke", cssVar("--surface"));
  g.filter((p) => p.x >= 4 || p.y >= 8).append("text").attr("class", "label").attr("x", (p) => r(p.w) + 4).attr("y", 4).text((p) => kort(p.n) + (p.few ? " *" : ""));
  g.append("circle").attr("r", (p) => r(p.w) + 4).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, p) => tip.show(`<div class="tt-title">${swatch(p.n)}${escapeHtml(p.n)}</div>${ttRow("Snitt første runde", fmt.pct(p.x))}${ttRow("Videre (Polymarket)", fmt.pct(p.y))}${ttRow("Vinner (Polymarket)", fmt.pct(p.w))}${p.few ? '<div class="small muted">Med i få målinger</div>' : ""}`, ev))
    .on("pointerleave", () => tip.hide());
  svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", m.t + 10).attr("text-anchor", "end").text("størrelse: sannsynlighet for å vinne");
}

// ---------- enkeltmålinger ----------
function renderPollTable() {
  const cols = ranked().slice(0, 9).map(([n]) => n);
  const polls = D.forste.slice(0, state.shown);
  const cells = (h) => {
    const top = Math.max(...Object.values(h));
    return cols.map((n) => `<td class="v${h[n] === top ? " lead" : ""}">${h[n] == null ? '<span class="muted">–</span>' : fmt.dec1(h[n])}</td>`).join("");
  };
  const range = (p) => (p.start === p.slutt ? dShort.format(new Date(p.slutt)) : `${dShort.format(new Date(p.start))}–${dShort.format(new Date(p.slutt))}`);
  const body = polls.map((p, i) => {
    const main = hovedHypotese(p);
    const others = p.hyp.filter((h) => h !== main);
    const firm = p.url ? `<a href="${escapeHtml(p.url)}" rel="noopener">${escapeHtml(p.firma)}</a>` : escapeHtml(p.firma);
    return `<tr><td>${firm}</td><td>${range(p)}</td><td>${p.n ? fmt.int(p.n) : "–"}</td>${cells(main)}<td>${others.length ? `<button type="button" class="expand" data-i="${i}">+${others.length} oppsett</button>` : ""}</td></tr>${others.map((h) => `<tr class="hyp" data-of="${i}" hidden><td></td><td colspan="2">annet oppsett</td>${cells(h)}<td></td></tr>`).join("")}`;
  }).join("");
  document.getElementById("poll-table").innerHTML = `<table class="data polls"><thead><tr><th>Institutt</th><th>Felt</th><th>Utvalg</th>${cols.map((n) => `<th title="${escapeHtml(n)}">${escapeHtml(kort(n))}</th>`).join("")}<th></th></tr></thead><tbody>${body}</tbody></table>`;
  document.getElementById("more-polls").hidden = state.shown >= D.forste.length;
}

function renderEvents() {
  document.getElementById("events").innerHTML = D.hendelser.map((e) => `<li><time datetime="${e.dato}">${date(e.dato)}</time>${escapeHtml(e.tekst)}</li>`).join("");
}

// ---------- oppstart ----------
function renderAll() {
  renderHero(); renderSvar(); renderChips(); renderPolls(); renderAvgTable();
  renderH2H("h2h", currentPairs()); renderH2H("h2h-old", pairsOf(false));
  renderMarket(); renderCompare(); renderPollTable(); renderEvents();
}
async function main() {
  D = await fetch("data/frankrike2027.json").then((r) => r.json());
  NOW = D.meta.hentet.slice(0, 10);
  AVG = snitt(D.forste, NOW);
  PREV = snitt(D.forste, addDays(NOW, -30));
  state.chosen = defaultChosen();
  bindSeg("range", (v) => { state.range = v; renderPolls(); });
  bindSeg("market", (v) => { state.market = v; renderMarket(); });
  document.getElementById("cand-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    const n = b.dataset.k;
    state.chosen = state.chosen.includes(n) ? state.chosen.filter((x) => x !== n) : [...state.chosen, n];
    renderChips(); renderPolls();
  });
  document.getElementById("poll-table").addEventListener("click", (ev) => {
    const b = ev.target.closest(".expand");
    if (!b) return;
    const rows = document.querySelectorAll(`tr.hyp[data-of="${b.dataset.i}"]`);
    const open = rows[0]?.hidden;
    rows.forEach((r) => { r.hidden = !open; });
    b.textContent = open ? "skjul" : `+${rows.length} oppsett`;
  });
  document.getElementById("more-polls").addEventListener("click", () => { state.shown += 20; renderPollTable(); });
  renderAll();
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); } }, 150);
  });
  document.addEventListener("themechange", renderAll);
}
main().catch((err) => {
  console.error(err);
  document.querySelector("main").insertAdjacentHTML("afterbegin", '<p class="wrap" style="padding:16px">Klarte ikke å laste dataene.</p>');
});
