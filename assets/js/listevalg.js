// Felles motor for studiene av listevalg i valgkretser med sperregrense (Polen, Tsjekkia, Hellas).
// Valgene identifiseres med e.id (tekst, f.eks. "2012a" når det var to valg samme år) og vises med e.label ?? e.year.
// Siden har samme oppbygging som Portugal-studien: ett valg, over tid, valgkretser, kart og simulator.
// Landets egne regler ligger i land/<land>/valgsystem.js (simulate), tekstene i cfg.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "./felles.js";
import { gallagher } from "./valgmetoder.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, hemicycle, lineChart, bindSeg, kpi } from "./figurer.js";

/**
 * cfg: {
 *   data, simulate, dark?, main (partier i kartvelgeren), start (år), mapLocale,
 *   pure: regler for høyre halvsirkel, pureLabel,
 *   hero(ctx) → [kpi-html], rulesNote(e, ctx) → tekst, nationalTierNote(e) → tekst,
 *   disproAnnotations, turnoutDomain, mapAspect, regionLabel (navn på områdene i kartet), regionPlural,
 *   umbrella? (grupper som samler mange lister; der vises listenavnet i kretskortene), noMajority? (bare en del av kammeret er på valg),
 *   cardLeft?, nameLeft? (bredden på navnekolonnen i kretskortene og stolpediagrammet for kretsene),
 *   mapObject(år)? (navnet på kartobjektet når kretsene har endret seg, ellers «k»),
 *   mapYears? (valgene som har kart, når ikke alle har det),
 *   kretser?(ctx) (egen tegning av valgkretsdelen, se flertall.js), lostMax? (toppen av skalaen for stemmer uten uttelling i kartet), dispro? (egne tekster om målene), natHead? (overskrift for setene utenfor kretsene), areaIsDistrict? (områdene i kartet er valgkretsene), visAndre? (andre kan være størst i kartet),
 *   distNote(e, rows)? (tekst over valgkretsene), mapShares? (kartdataene er andeler, ikke stemmetall), simReset? {method, threshold}
 * }
 */
export function startListevalg(cfg) {
  initTheme();
  const tip = tooltip();
  const state = { year: String(cfg.start), distYear: String(cfg.start), mapYear: null, dispro: "gallagher", strength: "votes", map: { metric: "winner", party: cfg.main[0], sel: null } };
  let D; let O; let topo; let MAP_YEARS = []; let DIST_YEARS = [];
  // Oppslag med både tall og tekst: A.get(2021) og A.get("2021") gir det samme valget.
  class IdMap extends Map { get(k) { return super.get(String(k)); } }
  const A = new IdMap();
  const lab = (id) => { const e = A.get(id)?.e; return e ? e.label ?? String(e.year) : String(id); };

  const info = (k) => D.parties[k] ?? { name: k, short: k, color: "#999" };
  const color = (k) => (isDark() && cfg.dark?.[k]) || info(k).color;
  const swatch = (k) => swatchHtml(color(k));
  const order = (keys) => [...keys].sort((a, b) => D.order.indexOf(a) - D.order.indexOf(b));
  const years = () => D.elections.map((e) => e.id);
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const kpiHost = (id, items) => { document.getElementById(id).innerHTML = items.join(""); };
  const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
  const cname = (y, c) => D.circles[y]?.[c] ?? c;
  const seatsWord = (n) => `${n} ${n === 1 ? "sete" : "seter"}`;
  // I kretser uten motkandidat er det ingen stemmer.
  const lostShare = (d) => !sum(d.v) ? 0 : (sum(Object.fromEntries(Object.entries(d.v).filter(([k]) => !d.s[k]))) / sum(d.v)) * 100;
  const LOST = cfg.lostMax ?? 30;
  const turnoutOf = (d) => d.t ?? (d.el ? (d.vo / d.el) * 100 : null);
  const groupOf = (y) => { const m = A.get(y).group; return (k) => (m[k] && D.parties[m[k]] ? m[k] : "OTH"); };
  const toGroups = (y, o) => { const g = groupOf(y); const out = {}; for (const [k, n] of Object.entries(o)) if (n) out[g(k)] = (out[g(k)] || 0) + n; return out; };
  const listName = (y, k) => { const l = A.get(y).byKey[k]; return l ? l[1] || l[0] : k === "OTH" ? info("OTH").name : k; };
  const shortList = (y, k) => { const g = groupOf(y)(k); if ((g !== "OTH" && !cfg.umbrella?.includes(g)) || k === "OTH") return info(g).short; const n = listName(y, k); return n.length > 14 ? `${n.slice(0, 13)}…` : n; };
  const listVotes = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[3]]));
  const listSeats = (e) => Object.fromEntries(e.lists.map((l) => [l[0], l[4]]));

  function analyze(e) {
    const group = Object.fromEntries(e.lists.map((l) => [l[0], l[2]]));
    const byKey = Object.fromEntries(e.lists.map((l) => [l[0], l]));
    const lv = listVotes(e);
    const total = sum(e.votes);
    const top = Object.keys(e.seats).sort((a, b) => e.seats[b] - e.seats[a])[0];
    const a = {
      e, group, byKey, votes: e.votes, total, top, S: e.seatsTotal,
      gallagher: gallagher(lv, listSeats(e)),
      bonus: (e.seats[top] / e.seatsTotal) * 100 - (e.votes[top] / total) * 100,
      majority: e.seats[top] * 2 > e.seatsTotal,
      lost: (d3.sum(e.lists.filter((l) => !l[4]), (l) => l[3]) / d3.sum(e.lists, (l) => l[3])) * 100,
      nLists: e.lists.filter((l) => l[4]).length,
    };
    return a;
  }
  const pct = (a, k) => ((a.votes[k] || 0) / a.total) * 100;
  const pureOf = (a) => {
    if (!a.pure) a.pure = toGroupsA(a, cfg.simulate(a.e, D.byDistrict[a.e.id], cfg.pure));
    return a.pure;
  };
  const toGroupsA = (a, o) => toGroups(a.e.id, o);

  // ---------- årvelgere ----------
  function buildPickers() {
    const mk = (name, ys, on) => {
      const host = document.querySelector(`[data-picker="${name}"]`);
      host.innerHTML = ys.map((y) => `<button type="button" role="tab" data-year="${y}">${escapeHtml(lab(y))}</button>`).join("");
      host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) on(b.dataset.year); });
    };
    mk("main", years(), (y) => setYear(y));
    mk("dist", DIST_YEARS, (y) => { state.distYear = y; sync(); renderDistricts(); });
    mk("map", MAP_YEARS, (y) => { state.mapYear = y; state.map.sel = null; sync(); drawMap(); });
  }
  function sync() {
    for (const [name, val] of [["main", state.year], ["dist", state.distYear], ["map", state.mapYear]]) {
      document.querySelectorAll(`[data-picker="${name}"] button`).forEach((b) => b.setAttribute("aria-selected", b.dataset.year === val));
    }
    document.querySelectorAll(".year-out").forEach((el) => { el.textContent = lab(state.year); });
    document.querySelectorAll(".dist-year").forEach((el) => { el.textContent = lab(state.distYear); });
    for (const host of document.querySelectorAll("[data-picker]")) {
      const b = host.querySelector('[aria-selected="true"]');
      if (b) host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
    }
  }
  function setYear(y) {
    state.year = String(y);
    if (DIST_YEARS.includes(state.year)) { state.distYear = state.year; renderDistricts(); }
    if (MAP_YEARS.includes(state.year)) { state.mapYear = state.year; state.map.sel = null; drawMap(); }
    sync();
    renderYear();
  }

  const ctx = () => ({ D, A, sum, fmt, kpi, info, pureOf, lab });

  // ---------- ett valg ----------
  function renderYear() {
    const a = A.get(state.year);
    const e = a.e;
    const pure = pureOf(a);
    document.getElementById("rules-note").textContent = cfg.rulesNote(e, ctx());
    const largest = a.top;
    kpiHost("year-kpis", [
      kpi("Gallagher-indeks", fmt.dec1(a.gallagher), a.gallagher < 4 ? "moderat skjevhet" : a.gallagher < 8 ? "høy skjevhet" : "svært høy skjevhet"),
      kpi(`Største parti (${info(largest).short})`, `${fmt.dec1(pct(a, largest))} → ${fmt.dec1((e.seats[largest] / a.S) * 100)} %`, `${e.seats[largest]} av ${a.S} seter${a.majority && !cfg.noMajority ? " · rent flertall" : ""} · ${cfg.pureShort}: ${pure[largest] || 0}`),
      kpi("Stemmer uten sete", `${fmt.dec1(a.lost)} %`, `til lister som ikke fikk sete · ${a.nLists} av ${e.lists.length} lister fikk seter`),
      kpi("Valgdeltakelse", `${fmt.dec1(e.turnout)} %`, `${fmt.int(e.voters)} av ${fmt.int(e.electorate)}`),
    ]);
    const host = document.getElementById("hemis");
    host.innerHTML = '<div id="hemi-a"></div><div id="hemi-b"></div>';
    const common = { order: D.order, color, label: (k) => info(k).name, tip };
    hemicycle(document.getElementById("hemi-a"), { ...common, seats: e.seats, caption: "Faktisk" });
    hemicycle(document.getElementById("hemi-b"), { ...common, seats: pure, caption: cfg.pureLabel });
    const keys = order(new Set([...Object.keys(e.seats), ...Object.keys(pure)])).filter((k) => (e.seats[k] || 0) + (pure[k] || 0));
    document.getElementById("hemi-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${info(k).short} ${e.seats[k] || 0} / ${pure[k] || 0}</span>`).join("") + `<span class="muted">(faktisk / ${cfg.pureShort})</span>`;
    const rows = order(Object.keys(a.votes)).filter((k) => pct(a, k) >= 0.5 || e.seats[k]).map((k) => ({ k, v: a.votes[k] || 0, s: e.seats[k] || 0, p: pure[k] || 0 }));
    const el = document.getElementById("bars");
    const w = widthOf(el);
    const rowH = 28;
    const m = { l: 84, r: 52, t: 6, b: 22 };
    const h = m.t + m.b + rows.length * rowH;
    const svg = svgIn(el, w, h);
    const max = d3.max(rows, (r) => Math.max(pct(a, r.k), (r.s / a.S) * 100));
    const x = d3.scaleLinear().domain([0, Math.ceil(max / 10) * 10]).range([m.l, w - m.r]);
    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(h - m.t - m.b)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
    const g = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
    g.append("text").attr("x", m.l - 8).attr("y", rowH / 2 + 4).attr("text-anchor", "end").attr("class", "label").text((r) => info(r.k).short);
    g.append("path").attr("d", (r) => roundedBar(x(0), 4, x(pct(a, r.k)) - x(0), 9)).attr("fill", (r) => color(r.k)).attr("opacity", 0.42);
    g.append("path").attr("d", (r) => roundedBar(x(0), 15, x((r.s / a.S) * 100) - x(0), 9)).attr("fill", (r) => color(r.k));
    g.append("text").attr("x", w - m.r + 8).attr("y", rowH / 2 + 4).attr("class", "label tabular")
      .text((r) => (r.s - r.p === 0 ? "±0" : fmt.signed(r.s - r.p)))
      .attr("fill", (r) => (r.s - r.p > 0 ? cssVar("--good") : r.s - r.p < 0 ? cssVar("--warn") : null));
    g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
      .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatch(r.k)}${escapeHtml(info(r.k).name)}</div>${ttRow("Stemmer", fmt.pct(pct(a, r.k)))}${ttRow("Seter", `${r.s} (${fmt.pct((r.s / a.S) * 100)})`)}${ttRow(cfg.pureLabel, r.p)}`, ev))
      .on("pointerleave", () => tip.hide());
    const V = d3.sum(e.lists, (l) => l[3]);
    const natNote = e.nat ? `<th title="Seter fra landslisten eller andre skrutinium">Herav ${cfg.natHead ?? "landsbasis"}</th>` : "";
    document.getElementById("year-table").innerHTML = `<table class="data"><thead><tr><th>Liste</th><th>Gruppe</th><th>Stemmer</th><th>%</th><th>Seter</th>${natNote}</tr></thead><tbody>${e.lists.map((l) => `<tr><td>${escapeHtml(l[1] || l[0])}</td><td>${swatch(l[2])}${escapeHtml(info(l[2]).short)}</td><td>${fmt.int(l[3])}</td><td>${fmt.dec1((l[3] / V) * 100)}</td><td>${l[4]}</td>${e.nat ? `<td>${e.nat[l[0]] || ""}</td>` : ""}</tr>`).join("")}</tbody></table>`;
  }

  // ---------- over tid ----------
  const DISPRO = {
    gallagher: { t: "Gallagher-indeksen", d: "Avstanden mellom listenes andel av stemmene og setene. 0 betyr at seteandelene speiler stemmene perfekt.", get: (a) => a.gallagher, f: (v) => fmt.dec1(v) },
    lost: { t: "Stemmer uten sete", d: "Andelen av de gyldige stemmene som gikk til lister som ikke fikk ett eneste sete, de fleste fordi listen var under sperregrensen.", get: (a) => a.lost, f: (v) => `${Math.round(v)} %` },
    bonus: { t: "Bonus til største parti", d: "Prosentpoeng flere seter enn stemmer for partiet med flest seter.", get: (a) => a.bonus, f: (v) => `${fmt.signed(Math.round(v * 10) / 10)} pp` },
    turnout: { t: "Valgdeltakelse", d: "Andelen av de registrerte velgerne som stemte.", get: (a) => a.e.turnout, f: (v) => `${Math.round(v)} %`, dom: cfg.turnoutDomain },
  };
  for (const [k, d] of Object.entries(cfg.dispro ?? {})) DISPRO[k].d = d;
  function renderDispro() {
    const c = DISPRO[state.dispro];
    document.getElementById("dispro-title").textContent = c.t;
    document.getElementById("dispro-desc").textContent = c.d;
    lineChart(document.getElementById("dispro-chart"), {
      xs: years(), xLabel: lab, tip, yFormat: c.f, yDomain: c.dom ?? [0, null],
      annotations: (cfg.disproAnnotations ?? []).map((n) => ({ ...n, x: String(n.x) })),
      series: [{ name: c.t, color: cssVar("--accent"), values: [...A.values()].map((a) => ({ x: a.e.id, y: c.get(a) ?? null })) }],
      onClick: (y) => { setYear(y); document.getElementById("valget").scrollIntoView({ behavior: "smooth" }); },
    });
  }
  function renderStrength() {
    const el = document.getElementById("strength-chart");
    const useSeats = state.strength === "seats";
    const keys = D.order;
    const rows = [...A.values()].map((a) => {
      const o = { y: a.e.id };
      for (const k of keys) o[k] = useSeats ? ((a.e.seats[k] || 0) / a.S) * 100 : pct(a, k);
      return o;
    });
    const stack = d3.stack().keys(keys)(rows);
    const w = widthOf(el);
    const h = 340;
    const m = { l: 40, r: w > 560 ? 80 : 12, t: 8, b: 26 };
    const svg = svgIn(el, w, h);
    const x = d3.scalePoint().domain(years()).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
    svg.append("g").selectAll("path").data(stack).join("path").attr("d", d3.area().x((d) => x(d.data.y)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX))
      .attr("fill", (s) => color(s.key)).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8);
    svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--surface")).attr("stroke-dasharray", "4 3").attr("opacity", 0.8);
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
    const every = w < 520 ? 3 : years().length > 14 ? 2 : 1;
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(years().filter((_, i) => (i % every === 0 && years().length - 1 - i >= every) || i === years().length - 1)).tickFormat(lab));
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
        tip.show(`<div class="tt-title">${escapeHtml(lab(r.y))} · ${useSeats ? "seter" : "stemmer"}</div>${[...keys].reverse().filter((k) => r[k] >= 0.5).map((k) => ttRow(`${swatch(k)}${info(k).short}`, fmt.pct(r[k]))).join("")}`, ev);
      })
      .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
    document.getElementById("strength-legend").innerHTML = keys.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)}</span>`).join("");
  }

  // ---------- valgkretser ----------
  function renderDistricts() {
    const y = state.distYear;
    if (cfg.kretser) return cfg.kretser({ ...ctx(), y, tip, color, swatch, cname, groupOf, shortList, order, sum, e: A.get(y).e, bd: D.byDistrict[y] });
    const bd = D.byDistrict[y];
    const e = A.get(y).e;
    const g = groupOf(y);
    // Uten tall for registrerte velgere i kretsene (Hellas) brukes gyldige stemmer per sete.
    const base = (d) => d.el ?? sum(d.v);
    const baseWord = Object.values(bd).every((d) => d.el) ? "Registrerte velgere" : "Gyldige stemmer";
    const rows = Object.entries(bd).map(([c, d]) => ({ c, n: sum(d.s), lost: lostShare(d), perSeat: base(d) / Math.max(1, sum(d.s)), d }));
    const tierNote = document.getElementById("dist-tier-note");
    if (tierNote) tierNote.textContent = cfg.distNote ? cfg.distNote(e, rows) : e.nat ? cfg.nationalTierNote(e) : "";
    {
      const el = document.getElementById("dist-scatter");
      const w = widthOf(el);
      const h = Math.min(340, w * 0.62);
      const m = { l: 44, r: 16, t: 12, b: 36 };
      const svg = svgIn(el, w, h);
      const x = d3.scaleLinear().domain([0, Math.max(10, d3.max(rows, (r) => r.n) + 2)]).range([m.l, w - m.r]);
      const yMax = Math.max(30, Math.ceil(d3.max(rows, (r) => r.lost) / 10) * 10);
      const yy = d3.scaleLinear().domain([0, yMax]).range([h - m.b, m.t]);
      svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
      svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(yy).ticks(5).tickFormat((d) => `${d} %`)).call((s) => s.select(".domain").remove());
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(8));
      svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text("Seter i valgkretsen");
      const curve = d3.range(1.5, x.domain()[1] + 0.5, 0.5).map((n) => [n, 75 / (n + 1)]);
      svg.append("path").attr("d", d3.line().x((d) => x(d[0])).y((d) => yy(Math.min(yMax, d[1])))(curve)).attr("fill", "none").attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
      const label = new Set([...rows].sort((p, q) => q.lost - p.lost).slice(0, w < 520 ? 3 : 6).map((r) => r.c).concat([...rows].sort((p, q) => q.n - p.n).slice(0, 2).map((r) => r.c)));
      const gg = svg.append("g").selectAll("g").data(rows).join("g").attr("transform", (r) => `translate(${x(r.n)},${yy(Math.min(yMax, r.lost))})`);
      gg.append("circle").attr("r", 5.5).attr("fill", cssVar("--accent")).attr("opacity", 0.85);
      const placed = [];
      for (const r of [...rows].filter((q) => label.has(q.c)).sort((p, q) => yy(Math.min(yMax, p.lost)) - yy(Math.min(yMax, q.lost)))) {
        const px = x(r.n); let py = yy(Math.min(yMax, r.lost));
        // Navnet står til høyre for punktet, eller til venstre nær høyre kant. Bredden er anslått.
        const br = 8 + cname(y, r.c).length * 5.8;
        const [a, b] = px > w - 110 ? [px - br, px] : [px, px + br];
        for (const o of placed) if ((Math.abs(o.x - px) < 90 || (a < o.b && b > o.a)) && py - o.y < 12) py = o.y + 12;
        placed.push({ x: px, y: py, a, b, r });
      }
      svg.append("g").selectAll("text").data(placed).join("text").attr("class", "label").style("font-size", "10.5px")
        .attr("x", (o) => (o.x > w - 110 ? o.x - 8 : o.x + 8)).attr("text-anchor", (o) => (o.x > w - 110 ? "end" : "start")).attr("y", (o) => o.y + 4).text((o) => cname(y, o.r.c));
      gg.on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(cname(y, r.c))} · ${escapeHtml(lab(y))}</div>${ttRow("Seter", r.n)}${ttRow("Stemmer uten uttelling", fmt.pct(r.lost))}${ttRow("Omtrentlig terskel", fmt.pct(75 / (r.n + 1)))}`, ev)).on("pointerleave", () => tip.hide());
    }
    {
      const el = document.getElementById("dist-perseat");
      const rs = [...rows].sort((p, q) => q.perSeat - p.perSeat);
      const avg = d3.sum(rows, (r) => base(r.d)) / d3.sum(rows, (r) => r.n);
      const w = widthOf(el);
      const rowH = rs.length > 30 ? 15 : 19;
      const m = { l: cfg.nameLeft ?? 124, r: 58, t: 6, b: 22 };
      const h = m.t + m.b + rs.length * rowH;
      const svg = svgIn(el, w, h);
      const x = d3.scaleLinear().domain([0, d3.max(rs, (r) => r.perSeat)]).nice().range([m.l, w - m.r]);
      svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickSize(-(h - m.t - m.b)).tickFormat(""));
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(4).tickFormat((d) => `${fmt.int(d / 1000)}k`)).call((s) => s.select(".domain").remove());
      const gg = svg.append("g").selectAll("g").data(rs).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
      gg.append("text").attr("class", "label").style("font-size", rowH < 19 ? "10px" : "11px").attr("x", m.l - 6).attr("y", rowH - 5).attr("text-anchor", "end").text((r) => cname(y, r.c));
      gg.append("path").attr("d", (r) => roundedBar(x(0), 3, x(r.perSeat) - x(0), rowH - 7)).attr("fill", cssVar("--accent"));
      gg.append("text").attr("class", "label tabular").style("font-size", rowH < 19 ? "10px" : "11px").attr("x", (r) => x(r.perSeat) + 5).attr("y", rowH - 5).text((r) => fmt.int(Math.round(r.perSeat)));
      svg.append("line").attr("x1", x(avg)).attr("x2", x(avg)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
      gg.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
        .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${escapeHtml(cname(y, r.c))} · ${escapeHtml(lab(y))}</div>${ttRow(baseWord, fmt.int(base(r.d)))}${ttRow("Seter", r.n)}${ttRow(`${baseWord} per sete`, fmt.int(Math.round(r.perSeat)))}${r.d.el ? ttRow("Valgdeltakelse", fmt.pct((r.d.vo / r.d.el) * 100)) : ""}`, ev))
        .on("pointerleave", () => tip.hide());
    }
    const host = document.getElementById("dist-grid");
    host.innerHTML = "";
    for (const r of [...rows].sort((p, q) => q.n - p.n)) {
      const { c, n, d } = r;
      const V = sum(d.v);
      const keys = Object.keys(d.v).filter((k) => d.v[k] / V >= 0.03 || d.s[k]).sort((p, q) => d.v[q] - d.v[p]);
      const card = document.createElement("div");
      card.className = "card region-card";
      card.innerHTML = `<h3>${escapeHtml(cname(y, c))}</h3><div class="sub">${seatsWord(n)} · terskel ca. ${fmt.dec1(75 / (n + 1))} % · ${fmt.dec1(r.lost)} % uten sete</div>`;
      host.appendChild(card);
      const cw = widthOf(card, 240) - 28;
      const rowH = 20;
      const mm = { l: cfg.cardLeft ?? 74, r: 26 };
      const s = d3.select(card).append("svg").attr("viewBox", `0 0 ${cw} ${keys.length * rowH + 2}`);
      const xx = d3.scaleLinear().domain([0, 70]).range([mm.l, cw - mm.r]);
      const gg = s.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
      gg.append("text").attr("x", mm.l - 6).attr("y", 13).attr("text-anchor", "end").attr("class", "label").style("font-size", "11px").text((k) => shortList(y, k));
      gg.append("path").attr("d", (k) => roundedBar(xx(0), 3, xx(Math.min(70, (d.v[k] / V) * 100)) - xx(0), 6)).attr("fill", (k) => color(g(k))).attr("opacity", 0.42);
      gg.append("path").attr("d", (k) => roundedBar(xx(0), 10, xx(Math.min(70, ((d.s[k] || 0) / n) * 100)) - xx(0), 6)).attr("fill", (k) => color(g(k)));
      gg.append("text").attr("x", cw - mm.r + 6).attr("y", 13).attr("class", "label tabular").style("font-size", "11px").text((k) => d.s[k] || 0);
      gg.append("rect").attr("width", cw).attr("height", rowH).attr("fill", "transparent")
        .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${swatch(g(k))}${escapeHtml(listName(y, k))}</div><div class="muted small">${escapeHtml(cname(y, c))} · ${escapeHtml(lab(y))}</div>${ttRow("Stemmer", `${fmt.int(d.v[k])} (${fmt.pct((d.v[k] / V) * 100)})`)}${ttRow("Seter", `${d.s[k] || 0} av ${n}`)}`, ev))
        .on("pointerleave", () => tip.hide());
    }
  }

  // ---------- kart ----------
  let mp = null;
  const od = (id) => O[state.mapYear][id];
  const topParty = (v) => Object.entries(v).filter(([k]) => k !== "OTH" || cfg.visAndre).sort((a, b) => b[1] - a[1])[0]?.[0];
  // w: vinneren i kretsen, for land der flere partier er samlet i en gruppe som kan ha flere stemmer til sammen enn vinneren.
  const winnerOf = (d) => d.w ?? topParty(d.v);
  const isLost = () => state.map.metric === "lost";
  const circleOf = (id) => od(id)?.d;
  function mapFill(f) {
    if (isLost()) {
      const d = D.byDistrict[state.mapYear][f.id];
      return d ? d3.interpolateRgb(neutral(), cssVar("--warn"))(Math.min(1, lostShare(d) / LOST)) : neutral();
    }
    const d = od(f.id);
    if (!d) return neutral();
    const tot = sum(d.v);
    if (state.map.metric === "winner") return color(winnerOf(d) ?? "OTH");
    if (d.wo) return neutral();
    if (state.map.metric === "share") return d3.interpolateRgb(neutral(), color(state.map.party))(Math.min(1, (((d.v[state.map.party] || 0) / tot) * 100) / mp.scaleMax));
    const [lo, hi] = cfg.mapTurnout;
    const t = turnoutOf(d);
    return t != null ? d3.interpolateViridis(Math.max(0, Math.min(1, (t - lo) / (hi - lo)))) : neutral();
  }
  const mapObj = () => cfg.mapObject?.(+state.mapYear) ?? "k";
  function buildMap() {
    const host = document.getElementById("lv-map");
    host.innerHTML = "";
    const rect = host.getBoundingClientRect();
    const width = Math.round(rect.width) || 400;
    const height = Math.round(rect.height) || 400;
    const obj = topo.objects[mapObj()];
    const fc = topojson.feature(topo, obj);
    const proj = d3.geoMercator().fitExtent([[8, 8], [width - 8, height - 8]], fc);
    const path = d3.geoPath(proj);
    const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img").attr("aria-label", cfg.mapLabel);
    const g = svg.append("g");
    const layer = g.append("g");
    const mesh = g.append("path").attr("class", "distrikt");
    for (const [lon, lat, t] of topo.tekster ?? []) {
      const [tx, ty] = proj([lon, lat]);
      g.append("text").attr("class", "label muted").attr("x", tx).attr("y", ty).attr("text-anchor", "middle").style("font-size", "10.5px").style("pointer-events", "none").text(t);
    }
    const zoom = d3.zoom().scaleExtent([1, 12]).translateExtent([[0, 0], [width, height]]).on("zoom", (ev) => g.attr("transform", ev.transform));
    svg.call(zoom);
    mp = { svg, g, layer, mesh, zoom, width, height, path, scaleMax: 30, areas: fc.features, obj, navn: mapObj() };
    drawMap();
  }
  function drawMap() {
    if (!mp) return;
    if (mp.navn !== mapObj()) { state.map.sel = null; return buildMap(); }
    const y = state.mapYear;
    // Valgkretsene det året: områdene slås sammen etter kretsnummeret.
    const geoms = mp.obj.geometries.filter((gm) => O[y][gm.id]);
    const byCircle = d3.group(geoms, (gm) => O[y][gm.id].d);
    mp.circles = [...byCircle].map(([d, gs]) => ({ type: "Feature", id: d, properties: { n: cname(y, d) }, geometry: topojson.merge(topo, gs) }));
    mp.mesh.attr("d", mp.path(topojson.mesh(topo, mp.obj, (a, b) => a !== b && circleOf(a.id) !== circleOf(b.id))));
    const feats = isLost() ? mp.circles : mp.areas;
    mp.paths = mp.layer.selectAll("path.kommune").data(feats, (f) => `${isLost() ? "c" : "k"}${f.id}`).join("path").attr("class", "kommune")
      .attr("d", mp.path)
      .on("pointerenter pointermove", (ev, f) => mapTip(ev, f)).on("pointerleave", () => tip.hide())
      .on("click", (_, f) => { state.map.sel = f.id; mapRecolor(); });
    mp.mesh.raise();
    document.getElementById("kom-list").innerHTML = mp.areas.map((f) => f.properties.n).sort((a, b) => a.localeCompare(b, cfg.mapLocale)).map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
    renderMapChips();
    mapRecolor();
  }
  function mapRecolor() {
    if (!mp) return;
    const vals = Object.values(O[state.mapYear]).filter((d) => !d.wo).map((d) => ((d.v[state.map.party] || 0) / sum(d.v)) * 100).sort(d3.ascending);
    mp.scaleMax = Math.max(10, Math.ceil((d3.quantile(vals, 0.97) || 10) / 5) * 5);
    mp.paths.attr("fill", mapFill).classed("selected", (f) => f.id === state.map.sel);
    mp.paths.filter((f) => f.id === state.map.sel).raise();
    mp.mesh.raise();
    mapLegend();
    mapDetail();
  }
  function mapTip(ev, f) {
    const y = state.mapYear;
    if (isLost()) {
      const d = D.byDistrict[y][f.id];
      if (!d) return;
      if (!sum(d.v)) return tip.show(`<div class="tt-title">${escapeHtml(cname(y, f.id))} · ${escapeHtml(lab(y))}</div>Uten motkandidat, ingen stemmer`, ev);
      return tip.show(`<div class="tt-title">${escapeHtml(cname(y, f.id))} · ${escapeHtml(lab(y))}</div>${ttRow("Seter", sum(d.s))}${ttRow("Stemmer uten uttelling", fmt.pct(lostShare(d)))}`, ev);
    }
    const d = od(f.id);
    if (!d) return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)}</div>Ingen data dette året`, ev);
    const tot = sum(d.v);
    if (d.wo) return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)} · ${escapeHtml(lab(y))}</div>${swatch(Object.keys(d.v)[0])}${escapeHtml(info(Object.keys(d.v)[0]).short)} valgt uten motkandidat`, ev);
    if (d.w) {
      const T = sum(D.byDistrict[y][f.id].v);
      const lister = Object.entries(D.byDistrict[y][f.id].v).filter(([k]) => k !== "ANDRE").sort((p, q) => q[1] - p[1]).slice(0, 3);
      return tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)} · ${escapeHtml(lab(y))}</div>${lister.map(([k, n]) => ttRow(`${swatch(groupOf(y)(k))}${escapeHtml(shortList(y, k))}`, fmt.pct((n / T) * 100))).join("")}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short} i alt`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${turnoutOf(d) != null ? ttRow("Valgdeltakelse", fmt.pct(turnoutOf(d))) : ""}`, ev);
    }
    const [a, b] = Object.entries(d.v).filter(([k], _, l) => k !== "OTH" || topParty(d.v) === "OTH" || l.length === 1).sort((p, q) => q[1] - p[1]);
    tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)} · ${escapeHtml(lab(y))}</div>${cfg.areaIsDistrict ? "" : `<div class="muted small">Valgkrets ${escapeHtml(cname(y, d.d))}</div>`}${ttRow(`${swatch(a[0])}${info(a[0]).short}`, fmt.pct((a[1] / tot) * 100))}${b ? ttRow(`${swatch(b[0])}${info(b[0]).short}`, fmt.pct((b[1] / tot) * 100)) : ""}${state.map.metric === "share" ? ttRow(`${swatch(state.map.party)}${info(state.map.party).short}`, fmt.pct(((d.v[state.map.party] || 0) / tot) * 100)) : ""}${turnoutOf(d) != null ? ttRow("Valgdeltakelse", fmt.pct(turnoutOf(d))) : ""}`, ev);
  }
  function mapLegend() {
    const lg = document.getElementById("map-legend");
    if (state.map.metric === "winner") {
      const counts = {};
      for (const d of Object.values(O[state.mapYear])) { const t = winnerOf(d); counts[t] = (counts[t] || 0) + 1; }
      lg.innerHTML = `<div class="legend-row">${order(Object.keys(counts)).map((k) => `<span>${swatch(k)}${info(k).short} (${counts[k]})</span>`).join("")}</div>`;
    } else if (state.map.metric === "share") {
      lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(state.map.party)})"></div><div class="grad-labels"><span>0 %</span><span>${mp.scaleMax} % eller mer</span></div>`;
    } else if (state.map.metric === "turnout") {
      const [lo, hi] = cfg.mapTurnout;
      lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${d3.interpolateViridis(0)},${d3.interpolateViridis(0.5)},${d3.interpolateViridis(1)})"></div><div class="grad-labels"><span>${lo} %</span><span>${(lo + hi) / 2} %</span><span>${hi} %</span></div>${Object.values(O[state.mapYear]).some((d) => turnoutOf(d) != null) ? "" : '<p class="small muted">Kilden har ikke manntall per krets for dette året.</p>'}`;
    } else {
      lg.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${cssVar("--warn")})"></div><div class="grad-labels"><span>0 %</span><span>${LOST} % av stemmene uten uttelling</span></div>`;
    }
  }
  function mapDetail() {
    const id = state.map.sel;
    const name = document.getElementById("map-name");
    const sub = document.getElementById("map-sub");
    const el = document.getElementById("map-bars");
    const note = document.getElementById("map-note");
    const y = state.mapYear;
    const d = id && (isLost() ? D.byDistrict[y][id] : od(id));
    if (!d) { name.textContent = isLost() ? "Velg en valgkrets" : `Velg ${cfg.regionLabel}`; sub.textContent = "Klikk i kartet eller søk."; el.innerHTML = ""; note.textContent = ""; return; }
    const uten = isLost() ? !sum(d.v) : d.wo;
    if (uten) { name.textContent = `${cname(y, id)} · ${lab(y)}`; sub.textContent = `${info(isLost() ? groupOf(y)(Object.keys(d.s)[0]) : Object.keys(d.v)[0]).name} fikk setet uten motkandidat.`; el.innerHTML = ""; note.textContent = ""; return; }
    const v = isLost() ? toGroups(y, d.v) : d.v;
    const seats = isLost() ? toGroups(y, d.s) : {};
    const tot = sum(v);
    const feat = mp.areas.find((f) => f.id === id);
    name.textContent = `${isLost() ? cname(y, id) : feat?.properties.n ?? d.n} · ${lab(y)}`;
    sub.textContent = isLost() ? `${seatsWord(sum(d.s))} · ${fmt.dec1(lostShare(d))} % av stemmene ga ikke sete` : `${cfg.areaIsDistrict ? "" : `Valgkrets ${cname(y, d.d)}`}${cfg.mapShares ? " · andeler av de gyldige stemmene" : `${cfg.areaIsDistrict ? "" : " · "}${fmt.int(tot)} stemmer`}${turnoutOf(d) != null ? ` · valgdeltakelse ${fmt.dec1(turnoutOf(d))} %` : ""}`;
    const nat = A.get(state.mapYear);
    const keys = order(Object.keys(v)).filter((k) => v[k] / tot >= 0.015 && (k !== "OTH" || cfg.visAndre));
    const w = widthOf(el);
    const rowH = 26;
    const m = { l: 84, r: 82 };
    const svg = svgIn(el, w, keys.length * rowH + 4);
    const x = d3.scaleLinear().domain([0, d3.max(keys, (k) => Math.max(v[k] / tot, pct(nat, k) / 100)) * 100]).range([m.l, w - m.r]);
    const g = svg.selectAll("g").data(keys).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
    g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((k) => info(k).short);
    g.append("path").attr("d", (k) => roundedBar(x(0), 4, x((v[k] / tot) * 100) - x(0), 10)).attr("fill", (k) => color(k));
    g.append("path").attr("d", (k) => roundedBar(x(0), 16, x(pct(nat, k)) - x(0), 5)).attr("fill", (k) => color(k)).attr("opacity", 0.35);
    g.append("text").attr("class", "label tabular").attr("x", w - m.r + 8).attr("y", 16).text((k) => `${fmt.dec1((v[k] / tot) * 100)} %${isLost() ? ` · ${seats[k] || 0}` : ""}`);
    note.textContent = `Tykk stolpe: andelen her${isLost() ? " (og seter)" : ""}. Tynn stolpe: andelen i hele landet.`;
  }
  function renderMapChips() {
    const host = document.getElementById("map-chips");
    host.hidden = state.map.metric !== "share";
    const y = state.mapYear;
    const present = new Set(Object.values(O[y]).flatMap((d) => Object.keys(d.v)));
    const keys = cfg.main.filter((k) => present.has(k));
    if (!keys.includes(state.map.party)) state.map.party = keys[0];
    host.innerHTML = keys.map((k) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === state.map.party}">${swatch(k)}${info(k).short}</button>`).join("");
  }
  async function initMap() {
    topo = await fetch("data/kart.json").then((r) => r.json());
    bindSeg("mapmetric", (v) => { const was = isLost(); state.map.metric = v; if (was !== isLost()) { state.map.sel = null; mp.svg.call(mp.zoom.transform, d3.zoomIdentity); drawMap(); } else { renderMapChips(); mapRecolor(); } });
    document.getElementById("map-chips").addEventListener("click", (ev) => { const b = ev.target.closest(".chip"); if (!b) return; state.map.party = b.dataset.k; renderMapChips(); mapRecolor(); });
    document.getElementById("kom-search").addEventListener("change", (ev) => {
      const q = ev.target.value.trim().toLowerCase();
      if (!q || !mp) return;
      const f = mp.areas.find((x) => x.properties.n.toLowerCase() === q) || mp.areas.find((x) => x.properties.n.toLowerCase().includes(q));
      if (!f) return;
      ev.target.value = "";
      if (isLost()) { state.map.metric = "winner"; document.querySelectorAll('[data-seg="mapmetric"] button').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === "winner")); drawMap(); }
      state.map.sel = f.id;
      mapRecolor();
      const box = mp.layer.selectAll("path.kommune").filter((x) => x.id === f.id).node().getBBox();
      const k = Math.min(8, 0.25 / Math.max(box.width / mp.width, box.height / mp.height));
      mp.svg.transition().duration(600).call(mp.zoom.transform, d3.zoomIdentity.translate(mp.width / 2, mp.height / 2).scale(k).translate(-(box.x + box.width / 2), -(box.y + box.height / 2)));
    });
    buildMap();
  }

  // ---------- simulator ----------
  const sim = {};
  const simRules = () => ({ system: sim.system.value, method: sim.method.value, threshold: +sim.thr.value / 100 });
  const simGallagher = (y, rules) => {
    const e = A.get(y).e;
    if (rules.system === "actual") return A.get(y).gallagher;
    return gallagher(listVotes(e), cfg.simulate(e, D.byDistrict[y], rules));
  };
  // cfg.simKretser: ordninger som trenger tall per krets. Da kan bare valgene som har det, velges.
  const simYears = () => ((cfg.simKretser ?? []).includes(sim.system.value) ? DIST_YEARS : years());
  function renderSim() {
    const aar = simYears();
    for (const o of sim.year.options) o.disabled = !aar.includes(o.value);
    if (!aar.includes(sim.year.value)) sim.year.value = aar.at(-1);
    const y = sim.year.value;
    const actual = sim.system.value === "actual";
    // Ordninger som følger årets regler, bruker ikke valgt metode og grense.
    const fast = actual || (cfg.fixedSystems ?? []).includes(sim.system.value);
    sim.method.disabled = fast;
    sim.thr.disabled = fast;
    sim.thrOut.textContent = fast ? "som i valget" : +sim.thr.value === 0 ? "ingen" : `${fmt.dec1(+sim.thr.value)} %`;
    const a = A.get(y);
    const rules = simRules();
    const res = toGroups(y, cfg.simulate(a.e, D.byDistrict[y], rules));
    const act = a.e.seats;
    const top = Object.keys(res).sort((p, q) => res[q] - res[p])[0];
    kpiHost("sim-kpis", [
      kpi("Gallagher, simulert", fmt.dec1(simGallagher(y, rules)), `faktisk: ${fmt.dec1(a.gallagher)}`),
      kpi(`Største parti (${info(top).short})`, `${res[top]} seter`, cfg.noMajority ? `av ${a.S} på valg · faktisk ${act[top] || 0}` : `${res[top] * 2 > a.S ? "rent flertall" : `flertall krever ${Math.floor(a.S / 2) + 1}`} · faktisk ${act[top] || 0}`),
      kpi("Partier med seter", Object.values(res).filter((n) => n).length, `faktisk ${Object.values(act).filter((n) => n).length}`),
    ]);
    const keys = order(new Set([...Object.keys(res), ...Object.keys(act), ...Object.keys(a.votes).filter((k) => pct(a, k) >= 1)]));
    sim.table.innerHTML = `<table class="data"><thead><tr><th>Parti</th><th>Stemmer %</th><th>Faktisk</th><th>Simulert</th></tr></thead><tbody>${keys.map((k) => `<tr><td>${swatch(k)}${escapeHtml(info(k).name)}</td><td>${fmt.dec1(pct(a, k))}</td><td>${act[k] || 0}</td><td><strong>${res[k] || 0}</strong></td></tr>`).join("")}</tbody></table>`;
    lineChart(document.getElementById("sim-all-chart"), {
      xs: years(), xLabel: lab, tip, height: 260, yFormat: (x) => fmt.dec1(x), yDomain: [0, null],
      series: [
        { name: "Faktisk", color: cssVar("--text-3"), dashed: true, values: years().map((yy) => ({ x: yy, y: A.get(yy).gallagher })) },
        { name: "Valgte regler", color: cssVar("--accent"), values: aar.map((yy) => ({ x: yy, y: simGallagher(yy, rules) })) },
      ],
    });
  }
  function initSim() {
    for (const k of ["year", "system", "method", "thr", "table"]) sim[k] = document.getElementById(`sim-${k}`);
    sim.thrOut = document.getElementById("sim-thr-out");
    sim.year.innerHTML = [...years()].reverse().map((y) => `<option value="${y}">${escapeHtml(lab(y))}</option>`).join("");
    for (const el of [sim.year, sim.system, sim.method, sim.thr]) el.addEventListener("input", renderSim);
    document.getElementById("sim-reset").addEventListener("click", () => { sim.system.value = "actual"; sim.method.value = cfg.simReset?.method ?? "dhondt"; sim.thr.value = cfg.simReset?.threshold ?? 5; renderSim(); });
  }

  // ---------- oppstart ----------
  function renderAll() { kpiHost("hero-kpis", cfg.hero(ctx())); renderYear(); renderDispro(); renderStrength(); renderDistricts(); renderSim(); }
  async function main() {
    [D, O] = await Promise.all([fetch(cfg.data).then((r) => r.json()), fetch("data/omrader.json").then((r) => r.json())]);
    // Kretser med samme navn (Warszawa I og II) får nummeret i parentes.
    for (const names of Object.values(D.circles)) {
      const n = {};
      for (const v of Object.values(names)) n[v] = (n[v] || 0) + 1;
      for (const [c, v] of Object.entries(names)) if (n[v] > 1) names[c] = `${v} (${c})`;
    }
    for (const e of D.elections) A.set(e.id, analyze(e));
    MAP_YEARS = years().filter((y) => O[y] && (!cfg.mapYears || cfg.mapYears.includes(+y)));
    DIST_YEARS = years().filter((y) => D.byDistrict[y]);
    state.mapYear = MAP_YEARS.includes(state.year) ? state.year : MAP_YEARS.at(-1);
    if (!DIST_YEARS.includes(state.distYear)) state.distYear = DIST_YEARS.at(-1);
    buildPickers();
    sync();
    bindSeg("dispro", (v) => { state.dispro = v; renderDispro(); });
    bindSeg("strength", (v) => { state.strength = v; renderStrength(); });
    initSim();
    renderAll();
    initMap().catch((err) => { console.error(err); document.getElementById("lv-map").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes.</p>'; });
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
}
