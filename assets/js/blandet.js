// Felles motor for studiene av blandede valgsystemer (Taiwan, Japan, Sør-Korea): enmannskretser og partilister.
// Hver landside gir en konfigurasjon med tekster, kart og en egen seksjon; resten er felles.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "./felles.js";
import { gallagher } from "./valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "./figurer.js";
import { simulate, proportional, enp, nonListSeats, NO_LIST } from "./blandetsystem.js";

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

export async function studie(cfg) {
  initTheme();
  const tip = tooltip();
  const T = { d: "Kretser", l: "Lister", a: "Andre", o: "Utland", ...cfg.tiers };
  let D;
  const A = new Map();
  const state = { year: null, distYear: null, mapYear: null, dispro: "gallagher", strength: "votes", map: { metric: "seats", zoom: "all", sel: null } };

  const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
  const color = (k) => (isDark() && cfg.dark?.[k]) || info(k).color;
  const swatch = (k) => swatchHtml(color(k));
  const order = (keys) => [...keys].sort((a, b) => ((D.order.indexOf(a) + 1) || 99) - ((D.order.indexOf(b) + 1) || 99));
  const ids = () => D.elections.map((e) => e.id);
  const list = () => [...A.values()];
  const E = (id) => A.get(id).e;
  const kretser = (id) => D.divisions[id] || [];
  const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
  const kpiHost = (id, items) => { const el = document.getElementById(id); if (el) el.innerHTML = items.join(""); };
  const toElection = (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); };
  const smdYears = () => ids().filter((id) => kretser(id).some((k) => k.m === 1));
  const mapYears = () => ids().filter((id) => kretser(id).length);
  const duelOf = (y) => (typeof cfg.duel === "function" ? cfg.duel(y) : cfg.duel);
  let [P1, P2] = duelOf(null);

  function analyze(e) {
    const kk = kretser(e.id);
    const total = sum(e.votes);
    const S = e.seatsTotal;
    const pure = proportional(e.votes, S, { method: "sainte-lague" });
    const parties = Object.keys(e.seats).filter((k) => !NO_LIST.has(k));
    const top = parties.sort((a, b) => e.seats[b] - e.seats[a] || (e.votes[b] || 0) - (e.votes[a] || 0))[0];
    const d = e.tiers.d;
    const dTot = sum(d.votes);
    const dSeats = sum(d.seats);
    const smd = kk.filter((k) => k.m === 1 && !k.uc && k.mg != null);
    return {
      e, kk, total, S, pure, top, d, dTot, dSeats, smd,
      gallagher: gallagher(e.votes, e.seats),
      gD: gallagher(d.votes, d.seats),
      gL: e.tiers.l && sum(e.tiers.l.votes) ? gallagher(e.tiers.l.votes, e.tiers.l.seats) : null,
      bonus: (e.seats[top] / S) * 100 - ((e.votes[top] || 0) / total) * 100,
      majority: e.seats[top] * 2 > S,
      enpV: enp(e.votes),
      enpS: enp(e.seats),
      dShare: (k) => (dSeats ? ((d.seats[k] || 0) / dSeats) * 100 : null),
      dVote: (k) => (dTot ? ((d.votes[k] || 0) / dTot) * 100 : null),
      close: smd.filter((k) => k.mg < 5).length,
      minority: smd.length ? (smd.filter((k) => k.pw < 50).length / smd.length) * 100 : null,
    };
  }
  const pct = (a, k) => (a.total ? ((a.e.votes[k] || 0) / a.total) * 100 : 0);
  const seatPct = (a, k) => ((a.e.seats[k] || 0) / a.S) * 100;

  // ---------- årvelgere ----------
  function buildPickers() {
    const mk = (name, xs, on) => {
      const host = document.querySelector(`[data-picker="${name}"]`);
      if (!host) return;
      host.innerHTML = xs.map((id) => `<button type="button" role="tab" data-year="${id}">${id}</button>`).join("");
      host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(b.dataset.year); });
    };
    mk("main", ids(), (y) => setYear(y));
    mk("dist", mapYears(), (y) => { state.distYear = y; sync(); renderDistricts(); });
    mk("map", mapYears(), (y) => { state.mapYear = y; state.map.sel = null; sync(); mapRecolor(); });
  }
  function sync() {
    for (const [name, val] of [["main", state.year], ["dist", state.distYear], ["map", state.mapYear]]) {
      document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
    }
    document.querySelectorAll(".year-out").forEach((el) => { el.textContent = state.year; });
    document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = state.distYear; });
    document.querySelectorAll(".map-year").forEach((el) => { el.textContent = state.mapYear; });
    for (const host of document.querySelectorAll("[data-picker]")) {
      const b = host.querySelector('[aria-selected="true"]');
      if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
    }
  }
  function setYear(y) {
    state.year = y;
    if (mapYears().includes(y)) {
      state.distYear = y; renderDistricts();
      if (state.mapYear !== y) { state.mapYear = y; state.map.sel = null; mapRecolor(); }
    }
    sync();
    renderYear();
    cfg.onYear?.(ctx, y);
  }

  // ---------- ett valg ----------
  function renderYear() {
    const a = A.get(state.year);
    const e = a.e;
    document.getElementById("rules-note").textContent = cfg.rulesNote(e, ctx);
    const t = a.top;
    const dTop = a.dShare(t);
    kpiHost("year-kpis", [
      kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 5 ? "lav skjevhet" : a.gallagher < 10 ? "moderat skjevhet" : "høy skjevhet"),
      kpi(`Største parti (${info(t).short})`, `${fmt.dec1(pct(a, t))} → ${fmt.dec1(seatPct(a, t))} %`, `${cfg.voteShort} → seter · ${e.seats[t]} av ${a.S}${a.majority ? " · rent flertall" : ""}`),
      kpi(`${info(t).short} i ${T.d.toLowerCase()}`, dTop != null ? `${fmt.dec1(a.dVote(t))} → ${fmt.dec1(dTop)} %` : "–", `stemmer → seter · ${e.tiers.d.seats[t] || 0} av ${a.dSeats}`),
      kpi("Valgdeltakelse", e.turnout ? `${fmt.dec1(e.turnout)} %` : "–", `effektivt antall partier ${fmt.dec1(a.enpV)} → ${fmt.dec1(a.enpS)}`),
    ]);
    const host = document.getElementById("hemis");
    host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
    const common = { order: D.order, color, label: (k) => info(k).name, tip };
    hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
    hemicycle(document.getElementById("hemi-b"), { ...common, seats: a.pure, caption: "Rent proporsjonalt" });
    const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(a.pure)])).filter((k) => (e.seats[k] || 0) + (a.pure[k] || 0));
    document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${a.pure[k] || 0}</span>`).join("") + '<span class="muted">(faktisk / proporsjonalt)</span>';
    // Stolper: stemmeandel og seteandel.
    const rows = order(Object.keys({ ...e.votes, ...e.seats })).filter((k) => pct(a, k) >= 1 || e.seats[k]).map((k) => ({ k, s: e.seats[k] || 0, p: a.pure[k] || 0 }));
    const el = document.getElementById("bars");
    const w = widthOf(el);
    const rowH = 28;
    const mg = { l: 74, r: 52, t: 6, b: 22 };
    const h = mg.t + mg.b + rows.length * rowH;
    const svg = svgIn(el, w, h);
    const max = d3.max(rows, (r) => Math.max(pct(a, r.k), seatPct(a, r.k)));
    const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([mg.l, w - mg.r]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - mg.t - mg.b)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((v) => `${v} %`)).call((g) => g.select(".domain").remove());
    const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${mg.t + i * rowH})`);
    g.append("text").attr("x", mg.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
    g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
    g.append("path").attr("d", (r) => roundedBar(x(0), 15, x(seatPct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k));
    g.append("text").attr("x", w - mg.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
      .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
      .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow(cfg.voteLabel, fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct(seatPct(a, r.k))})`)}${ttRow("Rent proporsjonalt", r.p)}`, ev))
      .on("pointerleave", () => tip.hide());
    // De to delene av valget.
    const tiers = Object.keys(e.tiers).filter((t) => e.tiers[t].n);
    const tk = order(new Set(Object.values(e.tiers).flatMap((t) => [...Object.keys(t.seats), ...Object.keys(t.votes).filter((k) => sum(t.votes) && t.votes[k] / sum(t.votes) >= 0.01)])));
    const tp = (t, k) => { const tot = sum(e.tiers[t].votes); return tot ? `${fmt.dec1(((e.tiers[t].votes[k] || 0) / tot) * 100)}` : "–"; };
    document.getElementById("tier-table").innerHTML = `<table class="data"><thead><tr><th>Parti</th>${tiers.map((t) => `<th class="num">${T[t]} %</th><th class="num">${T[t]}: seter</th>`).join("")}<th class="num">Seter</th><th class="num">Seter %</th></tr></thead><tbody>${tk.map((k) => `<tr><td class="nw">${swatch(k)}${escapeHtml(info(k).short)}</td>${tiers.map((t) => `<td class="num tabular">${tp(t, k)}</td><td class="num tabular">${e.tiers[t].seats[k] || 0}</td>`).join("")}<td class="num tabular"><strong>${e.seats[k] || 0}</strong></td><td class="num tabular">${fmt.dec1(seatPct(a, k))}</td></tr>`).join("")}<tr class="sum"><td>Sum</td>${tiers.map((t) => `<td></td><td class="num tabular">${e.tiers[t].n}</td>`).join("")}<td class="num tabular"><strong>${a.S}</strong></td><td></td></tr></tbody></table>`;
  }

  // ---------- over tid ----------
  const DISPRO = {
    gallagher: { t: "Gallagher-indeksen", d: `Avstanden mellom partienes andel av ${cfg.voteGen} og setene. 0 betyr at seteandelene speiler stemmene perfekt.`, get: (a) => a.gallagher, f: (v) => fmt.dec1(v), dom: [0, 30] },
    gD: { t: `Gallagher-indeksen i ${T.d.toLowerCase()}`, d: `Bare ${T.d.toLowerCase()}: partienes andel av kretsstemmene mot andelen av kretssetene.`, get: (a) => a.gD, f: (v) => fmt.dec1(v), dom: [0, 40] },
    bonus: { t: "Bonus til største parti", d: `Prosentpoeng flere seter enn ${cfg.voteShort.toLowerCase()} for partiet med flest seter.`, get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp`, dom: [-2, 30] },
    enp: { t: "Effektivt antall partier", d: "Laakso–Taagepera-indeksen for stemmene (heltrukket) og setene (stiplet). Jo større avstand, jo mer samler valgsystemet setene på de største partiene.", get: (a) => a.enpV, get2: (a) => a.enpS, f: (v) => fmt.dec1(v), dom: [1, null] },
    turnout: { t: "Valgdeltakelse", d: "Andelen av de stemmeberettigede som stemte.", get: (a) => a.e.turnout, f: (v) => `${fmt.dec1(v)} %`, dom: [40, 100] },
  };
  function renderDispro() {
    const c = DISPRO[state.dispro];
    document.getElementById("dispro-title").textContent = c.t;
    document.getElementById("dispro-desc").textContent = c.d;
    const series = [{ name: c.get2 ? "Stemmer" : c.t, color: cssVar("--accent"), values: list().map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }];
    if (c.get2) series.push({ name: "Seter", color: cssVar("--accent"), dashed: true, values: list().map((a) => ({ x: a.e.id, y: c.get2(a) ?? null })) });
    lineChart(document.getElementById("dispro-chart"), {
      xs: ids(), tip, yFormat: c.f, yDomain: c.dom, zero: state.dispro === "bonus", series, onClick: toElection,
      annotations: cfg.annotations || [],
    });
  }
  function renderStrength() {
    const el = document.getElementById("strength-chart");
    const mode = state.strength;
    const keys = D.order;
    const val = (a, k) => (mode === "seats" ? seatPct(a, k) : mode === "district" ? a.dVote(k) ?? 0 : pct(a, k));
    const rows = list().map((a) => { const o = { y: a.e.id }; for (const k of keys) o[k] = val(a, k); return o; });
    const stack = d3.stack().keys(keys)(rows);
    const w = widthOf(el);
    const h = 340;
    const m = { l: 40, r: w > 560 ? 80 : 12, t: 8, b: 26 };
    const svg = svgIn(el, w, h);
    const x = d3.scalePoint().domain(ids()).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
    svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
      .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
    svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--surface")).attr("stroke-dasharray", "4 3").attr("opacity", 0.8);
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${v} %`)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ids().filter((_, i) => w > 520 || i % 2 === 0 || i === ids().length - 1)));
    if (m.r > 20) {
      const last = stack.map((s) => ({ k: s.key, pos: y((s.at(-1)[0] + s.at(-1)[1]) / 2), size: s.at(-1)[1] - s.at(-1)[0] })).filter((s) => s.size > 2.5).sort((p, q) => q.pos - p.pos);
      for (let i = 1; i < last.length; i++) last[i].pos = Math.min(last[i].pos, last[i - 1].pos - 13);
      svg.append("g").selectAll("text").data(last).join("text").attr("class", "label").attr("x", w - m.r + 6).attr("y", (s) => s.pos + 4).text((s) => info(s.k).short);
    }
    const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
    const nearest = (px) => rows.reduce((p, q) => (Math.abs(x(q.y) - px) < Math.abs(x(p.y) - px) ? q : p));
    const lab = { votes: cfg.voteShort.toLowerCase(), seats: "seter", district: "kretsstemmer" }[mode];
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent").style("cursor", "pointer")
      .on("pointermove", (ev) => {
        const r = nearest(d3.pointer(ev)[0]);
        hl.attr("x1", x(r.y)).attr("x2", x(r.y)).style("opacity", 1);
        tip.show(`<div class="tt-title">${r.y} · ${lab}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
      })
      .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); })
      .on("click", (ev) => toElection(nearest(d3.pointer(ev)[0]).y));
    const used = keys.filter((k) => rows.some((r) => r[k] > 0));
    document.getElementById("strength-legend").innerHTML = used.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).name)}</span>`).join("");
  }
  function renderTierChart() {
    const el = document.getElementById("tier-chart");
    if (!el) return;
    [P1, P2] = duelOf(null);
    const series = [];
    for (const k of [P1, P2]) {
      series.push({ name: `${info(k).short}, andel av kretssetene`, color: color(k), values: list().map((a) => ({ x: a.e.id, y: a.dShare(k) })) });
      series.push({ name: `${info(k).short}, andel av kretsstemmene`, color: color(k), dashed: true, values: list().map((a) => ({ x: a.e.id, y: a.dVote(k) })) });
    }
    lineChart(el, { xs: ids(), tip, height: 300, yFormat: (v) => `${fmt.dec1(v)} %`, yDomain: [0, 100], refLine: 50, series, onClick: toElection, annotations: cfg.annotations || [] });
    document.getElementById("tier-legend").innerHTML = [P1, P2].map((k) => `<span><i class="key" style="background:${color(k)}"></i>${info(k).short}: kretsseter</span><span><i class="key" style="background:repeating-linear-gradient(90deg,${color(k)} 0 5px,transparent 5px 9px)"></i>${info(k).short}: kretsstemmer</span>`).join("");
  }

  // ---------- valgkretser ----------
  function renderDistricts() {
    const y = state.distYear;
    const kk = kretser(y);
    const sntv = !kk.some((k) => k.m === 1);
    const el = document.getElementById("maj-chart");
    const vals = sntv ? kk.map((k) => ({ ...k, v: k.tap, g: dominant(k) })) : kk.filter((k) => k.mg != null).map((k) => ({ ...k, v: k.mg, g: k.wp }));
    const top = sntv ? 60 : 40;
    const bins = d3.bin().value((k) => Math.min(k.v, top - 0.01)).domain([0, top]).thresholds(d3.range(0, top, sntv ? 5 : 2))(vals);
    const keys = order(new Set(vals.map((k) => k.g)));
    const data = bins.map((b) => { const o = { x0: b.x0, x1: b.x1, items: b }; for (const k of keys) o[k] = b.filter((r) => r.g === k).length; return o; });
    const stack = d3.stack().keys(keys)(data);
    const w = widthOf(el);
    const h = 260;
    const m = { l: 32, r: 12, t: 8, b: 36 };
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, top]).range([m.l, w - m.r]);
    const yy = d3.scaleLinear().domain([0, d3.max(data, (d) => d3.sum(keys, (k) => d[k])) || 1]).nice().range([h - m.b, m.t]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(sntv ? 6 : 8).tickFormat((v) => (v === top ? `${top}+` : v)));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text(sntv ? "Stemmer til kandidater som tapte (%)" : "Margin (prosentpoeng foran nummer to)");
    if (!sntv) svg.append("line").attr("x1", x(5)).attr("x2", x(5)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "3 3");
    svg.append("g").selectAll("g").data(stack).join("g").attr("fill", (s) => color(s.key)).selectAll("rect").data((s) => s.map((d) => ({ ...d, key: s.key }))).join("rect")
      .attr("x", (d) => x(d.data.x0) + 1).attr("width", (d) => Math.max(0, x(d.data.x1) - x(d.data.x0) - 2)).attr("y", (d) => yy(d[1])).attr("height", (d) => yy(d[0]) - yy(d[1]))
      .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${fmt.int(d.data.x0)}–${d.data.x1 >= top ? "" : fmt.int(d.data.x1)} ${sntv ? "%" : "poeng"}</div>${d.data.items.slice().sort((p, q) => p.v - q.v).slice(0, 14).map((k) => ttRow(`${swatch(k.g)}${escapeHtml(k.n)}`, fmt.dec1(k.v))).join("")}${d.data.items.length > 14 ? `<div class="small muted">… og ${d.data.items.length - 14} til</div>` : ""}`, ev))
      .on("pointerleave", () => tip.hide());
    const a = A.get(y);
    const desc = document.getElementById("dist-desc");
    const table = document.getElementById("dist-table");
    if (sntv) {
      const seats = d3.sum(kk, (k) => k.m);
      desc.textContent = `${kk.length} kretser med ${seats} seter (${d3.min(kk, (k) => k.m)}–${d3.max(kk, (k) => k.m)} per krets). Hver velger hadde én stemme. I snitt gikk ${fmt.dec1(d3.mean(kk, (k) => k.tap))} prosent av stemmene i kretsen til kandidater som tapte. Sortert etter antall seter.`;
      const rows = [...kk].sort((p, q) => q.m - p.m || p.n.localeCompare(q.n));
      table.innerHTML = `<table class="data el-table"><thead><tr><th>Krets</th><th class="num">Seter</th><th class="num">Kand.</th><th>Valgt</th><th class="num">Tapte %</th></tr></thead><tbody>${rows.map((k) => `<tr><td>${escapeHtml(k.n)}</td><td class="num">${k.m}</td><td class="num">${k.c.length}</td><td>${seatMix(k)}</td><td class="num">${fmt.dec1(k.tap)}</td></tr>`).join("")}</tbody></table>`;
    } else {
      const smd = kk.filter((k) => k.m === 1);
      const minor = smd.filter((k) => k.pw != null && k.pw < 50).length;
      desc.textContent = `${smd.length} enmannskretser. ${a.close} ble vunnet med under 5 poengs margin, og ${minor} vinnere (${fmt.dec1((minor / smd.length) * 100)} prosent) fikk under halvparten av stemmene i kretsen. Sortert etter margin, de jevneste først.`;
      const rows = [...smd].sort((p, q) => (p.mg ?? 1e9) - (q.mg ?? 1e9));
      table.innerHTML = `<table class="data el-table"><thead><tr><th>Krets</th><th>Vinner</th><th class="num">Stemmer</th><th>Nummer to</th><th class="num">Margin</th></tr></thead><tbody>${rows.map((k) => `<tr><td>${escapeHtml(k.n)}</td><td class="nw">${swatch(k.wp)}${escapeHtml(cfg.candName ? cfg.candName(k.w) : k.w || "")} <span class="muted small">${escapeHtml(info(k.wp).short)}</span></td><td class="num">${k.pw != null ? `${fmt.dec1(k.pw)} %` : "–"}</td><td class="nw">${k.ru ? swatch(k.ru) : ""}${escapeHtml(k.ru ? info(k.ru).short : k.uc ? "ingen motkandidat" : "")}</td><td class="num">${k.mg != null ? fmt.dec1(k.mg) : "–"}</td></tr>`).join("")}</tbody></table>`;
    }
  }
  const dominant = (k) => { const c = {}; for (const x of k.c) if (x[3]) c[x[1]] = (c[x[1]] || 0) + 1; return Object.keys(c).sort((p, q) => c[q] - c[p])[0] || "IND"; };
  const seatMix = (k) => { const c = {}; for (const x of k.c) if (x[3]) c[x[1]] = (c[x[1]] || 0) + 1; return order(Object.keys(c)).map((p) => `<span class="nw">${swatch(p)}${info(p).short} ${c[p]}</span>`).join(" "); };

  // ---------- kart ----------
  let mp = null;
  function regionStats(y) {
    const out = {};
    const e = E(y);
    for (const k of kretser(y)) {
      if (!k.st || k.st === "ABO") continue;
      const r = (out[k.st] ||= { dv: {}, ds: {}, n: 0, lv: e.regions?.[k.st]?.lv || null });
      r.n += k.m;
      for (const c of k.c) { r.dv[c[1]] = (r.dv[c[1]] || 0) + c[2]; if (c[3]) r.ds[c[1]] = (r.ds[c[1]] || 0) + 1; }
    }
    for (const [st, v] of Object.entries(e.regions || {})) if (!out[st]) out[st] = { dv: {}, ds: {}, n: 0, lv: v.lv };
    return out;
  }
  const lead = (o) => { const ks = Object.keys(o || {}); if (!ks.length) return [null, 0]; const k = ks.sort((p, q) => o[q] - o[p])[0]; return [k, o[k] / sum(o)]; };
  const duelShare = (o) => { const a = o?.[P1] || 0; const b = o?.[P2] || 0; return a + b ? (a / (a + b)) * 100 : null; };
  const duelColor = (v) => (v == null ? neutral() : v >= 50 ? d3.interpolateRgb(neutral(), color(P1))(Math.min(1, ((v - 50) / 25) * 0.85 + 0.15)) : d3.interpolateRgb(neutral(), color(P2))(Math.min(1, ((50 - v) / 25) * 0.85 + 0.15)));
  function mapFill(f) {
    const r = mp.stats[f.id];
    if (!r) return neutral();
    const metric = state.map.metric;
    if (metric === "seats") { const [k, s] = lead(r.ds); return k ? d3.interpolateRgb(neutral(), color(k))(0.3 + 0.7 * s) : neutral(); }
    if (metric === "list") { const [k, s] = lead(r.lv || r.dv); return k ? d3.interpolateRgb(neutral(), color(k))(Math.min(1, 0.2 + 1.2 * s)) : neutral(); }
    return duelColor(duelShare(r.lv || r.dv));
  }
  async function buildMap() {
    const host = document.getElementById("map");
    const topo = await fetch(cfg.kart).then((r) => r.json());
    host.innerHTML = "";
    const rect = host.getBoundingClientRect();
    const width = Math.round(rect.width) || 500;
    const height = Math.round(rect.height) || 500;
    const feats = topojson.feature(topo, topo.objects.k).features;
    const all = { type: "FeatureCollection", features: feats };
    const proj = (cfg.projection ? cfg.projection() : d3.geoMercator()).fitExtent([[8, 8], [width - 8, height - 8]], all);
    const path = d3.geoPath(proj);
    const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", cfg.mapLabel);
    const g = svg.append("g");
    const zoom = d3.zoom().scaleExtent([1, 30]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => { g.attr("transform", ev.transform); g.selectAll("path").attr("stroke-width", 0.6 / ev.transform.k); });
    svg.call(zoom);
    mp = { svg, g, zoom, feats, proj, width, height, stats: {} };
    mp.paths = g.selectAll("path").data(feats).join("path").attr("class", "kommune").attr("d", path)
      .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
      .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
    mapZoom(false);
    mapRecolor();
  }
  const drawMap = () => { buildMap().catch((err) => { console.error(err); document.getElementById("map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; }); };
  function mapZoom(animate = true) {
    if (!mp) return;
    const z = cfg.zoom?.[state.map.zoom];
    let t = d3.zoomIdentity;
    if (z) {
      const [x0, y0] = mp.proj([z[0], z[3]]);
      const [x1, y1] = mp.proj([z[2], z[1]]);
      const k = Math.min(30, 0.92 / Math.max((x1 - x0) / mp.width, (y1 - y0) / mp.height));
      t = d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    }
    (animate ? mp.svg.transition().duration(600) : mp.svg).call(mp.zoom.transform, t);
  }
  function mapRecolor() {
    if (!mp) return;
    [P1, P2] = duelOf(state.mapYear);
    mp.stats = regionStats(state.mapYear);
    mp.paths.attr("fill", (f) => mapFill(f)).classed("selected", (f) => f.id === state.map.sel);
    mp.paths.filter((f) => f.id === state.map.sel).raise();
    mapLegend();
    mapDetail();
  }
  const rName = (id) => (cfg.regions || D.regionNames || {})[id] ?? id;
  function mapTip(ev, f) {
    const r = mp.stats[f.id];
    if (!r) { tip.show(`<div class="tt-title">${escapeHtml(rName(f.id))}</div>`, ev); return; }
    const seats = order(Object.keys(r.ds)).map((k) => ttRow(`${swatch(k)}${info(k).short}`, `${r.ds[k]} ${r.ds[k] === 1 ? "sete" : "seter"}`)).join("");
    const ds = duelShare(r.lv || r.dv);
    tip.show(`<div class="tt-title">${escapeHtml(rName(f.id))} · ${state.mapYear}</div>${r.n ? ttRow("Kretsseter", r.n) : ""}${seats}${ds != null ? ttRow(`${info(P1).short} av ${info(P1).short} + ${info(P2).short}`, fmt.pct(ds)) : ""}`, ev);
  }
  function mapLegend() {
    const lg = document.getElementById("map-legend");
    const metric = state.map.metric;
    const hasList = Object.values(mp.stats).some((r) => r.lv);
    if (metric === "seats" || metric === "list") {
      const c = {};
      for (const r of Object.values(mp.stats)) { const [k] = lead(metric === "seats" ? r.ds : r.lv || r.dv); if (k) c[k] = (c[k] || 0) + 1; }
      lg.innerHTML = `<div class="legend-row">${order(Object.keys(c)).map((k) => `<span>${swatch(k)}${info(k).short} (${c[k]})</span>`).join("")}</div><div class="muted">${metric === "seats" ? `Partiet som vant flest kretsseter i ${cfg.regionWord}, sterkere farge jo større andel.` : `Partiet med flest ${hasList ? cfg.voteShort.toLowerCase() : "kretsstemmer"} i ${cfg.regionWord}, sterkere farge jo større andel.`}</div>`;
    } else {
      lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${color(P2)},${neutral()},${color(P1)})"></div><div class="grad-labels"><span>${info(P2).short} 75 %</span><span>50</span><span>${info(P1).short} 75 %</span></div><div class="muted">${info(P1).short} sin andel av ${hasList ? cfg.voteShort.toLowerCase() : "kretsstemmene"} til de to største partiene.</div>`;
    }
  }
  function mapDetail() {
    const name = document.getElementById("map-name");
    const sub = document.getElementById("map-sub");
    const el = document.getElementById("map-detail");
    const id = state.map.sel;
    const r = id && mp.stats[id];
    if (!r) { name.textContent = `Velg ${cfg.regionWordIndef}`; sub.textContent = "Klikk i kartet."; el.innerHTML = ""; return; }
    name.textContent = `${rName(id)} · ${state.mapYear}`;
    sub.textContent = `${r.n} ${r.n === 1 ? "kretssete" : "kretsseter"}`;
    const dt = sum(r.dv);
    const lt = sum(r.lv);
    const keys = order(new Set([...Object.keys(r.ds), ...Object.keys(r.dv).filter((k) => r.dv[k] / dt >= 0.01), ...Object.keys(r.lv || {}).filter((k) => r.lv[k] / lt >= 0.01)]));
    el.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th class="num">Kretsstemmer</th><th class="num">Kretsseter</th>${r.lv ? `<th class="num">${cfg.voteShort}</th>` : ""}</tr></thead><tbody>${keys.map((k) => `<tr><td class="nw">${swatch(k)}${escapeHtml(info(k).short)}</td><td class="num tabular">${dt ? fmt.pct(((r.dv[k] || 0) / dt) * 100) : "–"}</td><td class="num tabular">${r.ds[k] || 0}</td>${r.lv ? `<td class="num tabular">${fmt.pct(((r.lv[k] || 0) / lt) * 100)}</td>` : ""}</tr>`).join("")}</tbody></table>${cfg.regionNote ? `<p class="small muted" style="margin-top:8px">${cfg.regionNote(id, state.mapYear, ctx) || ""}</p>` : ""}`;
  }
  function initMap() {
    bindSeg("mapmetric", (v) => { state.map.metric = v; mapRecolor(); });
    if (document.querySelector('[data-seg="mapzoom"]')) bindSeg("mapzoom", (v) => { state.map.zoom = v; mapZoom(); });
    drawMap();
  }

  // ---------- simulator ----------
  const sim = {};
  const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
  const simRun = (id, rules) => simulate(E(id), kretser(id), rules);
  function renderSim() {
    const y = sim.year.value;
    const sys = sim.system.value;
    const pr = sys === "pr" || sys === "mmp";
    sim.method.disabled = !pr;
    sim.thr.disabled = !pr;
    sim.thrOut.textContent = !pr || +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
    const a = A.get(y);
    [P1, P2] = duelOf(y);
    const res = simRun(y, simRules());
    const act = a.e.seats;
    const parties = Object.keys(res.seats).filter((k) => !NO_LIST.has(k));
    const top = parties.sort((p, q) => res.seats[q] - res.seats[p])[0];
    kpiHost("sim-kpis", [
      kpi("Gallagher, simulert", fmt.dec1(gallagher(a.e.votes, res.seats)), `ved valget: ${fmt.dec1(a.gallagher)}`),
      kpi(`Største parti (${info(top).short})`, `${res.seats[top]} av ${res.total}`, `${res.seats[top] * 2 > res.total ? "rent flertall" : `flertall krever ${Math.floor(res.total / 2) + 1}`} · faktisk ${act[top] || 0} av ${a.S}`),
      kpi(`${info(P1).short} mot ${info(P2).short}`, `${res.seats[P1] || 0} – ${res.seats[P2] || 0}`, `faktisk ${act[P1] || 0} – ${act[P2] || 0}`),
    ]);
    const direct = nonListSeats(a.e);
    const keys = order(new Set([...Object.keys(res.seats), ...Object.keys(act), ...Object.keys(a.e.votes).filter((k) => pct(a, k) >= 1)]));
    sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th class="num">${cfg.voteShort} %</th><th class="num">Kretsvalgt</th><th class="num">Faktisk</th><th class="num">Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td class="num">${fmt.dec1(pct(a, k))}</td><td class="num">${direct[k] || 0}</td><td class="num">${act[k] || 0}</td><td class="num"><strong>${res.seats[k] || 0}</strong></td></tr>`).join("")}<tr class="sum"><td>Sum</td><td></td><td class="num">${sum(direct)}</td><td class="num">${a.S}</td><td class="num"><strong>${res.total}</strong></td></tr></tbody></table>`;
    lineChart(document.getElementById("sim-all-chart"), {
      xs: ids(), tip, height: 260, yFormat: (v) => fmt.dec1(v), yDomain: [0, 35],
      series: [
        { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: ids().map((id) => ({ x: id, y: A.get(id).gallagher })) },
        { name: "Valgte regler", color: cssVar("--accent"), values: ids().map((id) => ({ x: id, y: gallagher(E(id).votes, simRun(id, simRules()).seats) })) },
      ],
      onClick: (id) => { sim.year.value = id; renderSim(); },
    });
  }
  function initSim() {
    for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
    sim.thrOut = document.getElementById("sim-thr-out");
    sim.year.innerHTML = [...ids()].reverse().map((id) => `<option value="${id}">${id}</option>`).join("");
    for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
    const reset = () => { sim.system.value = "mmp"; sim.method.value = cfg.method || "hare"; sim.thr.value = cfg.threshold ?? 0; renderSim(); };
    document.getElementById("sim-reset").addEventListener("click", reset);
    sim.system.value = "mmp"; sim.method.value = cfg.method || "hare"; sim.thr.value = cfg.threshold ?? 0;
  }

  // ---------- oppstart ----------
  const ctx = { get D() { return D; }, A, list, ids, info, color, swatch, order, pct, seatPct, kretser, tip, toElection, E, sum, fmt, escapeHtml, cssVar, kpi, lineChart, svgIn, widthOf, ttRow, swatchHtml, neutral, state };
  function renderAll() {
    kpiHost("hero-kpis", cfg.heroKpis(ctx));
    document.getElementById("svar").innerHTML = cfg.svar(ctx);
    renderYear(); renderDispro(); renderStrength(); renderTierChart(); renderDistricts(); renderSim();
    cfg.special?.(ctx);
  }
  D = await fetch(cfg.data).then((r) => r.json());
  for (const e of D.elections) A.set(e.id, analyze(e));
  state.year = ids().at(-1);
  state.distYear = mapYears().at(-1);
  state.mapYear = mapYears().at(-1);
  buildPickers();
  sync();
  bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
  bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
  initSim();
  renderAll();
  initMap();
  cfg.init?.(ctx);
  let t;
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; renderAll(); drawMap(); } }, 150);
  });
  document.addEventListener("themechange", () => { renderAll(); if (mp) mapRecolor(); });
  return ctx;
}
