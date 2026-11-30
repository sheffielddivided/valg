// Kommunekartet: resultater for dagens 357 kommuner ved alle valg 1945–2025.
// Får hjelpefunksjoner fra norge.js via `ctx` for å dele farger, verktøytips og linjefigur.

const MAIN_FAMS = ["R", "NKP", "SV", "A", "MDG", "SP", "V", "KRF", "H", "FRP"];

export function initKommuner(ctx) {
  const { state, info, color, tip, fmt, escapeHtml, lineChart, isDark, cssVar, ttRow, swatch, years } = ctx;
  const els = {
    map: document.getElementById("kom-map"),
    legend: document.getElementById("kom-legend"),
    chips: document.getElementById("kom-party-chips"),
    search: document.getElementById("kom-search"),
    list: document.getElementById("kom-list"),
    name: document.getElementById("kom-name"),
    sub: document.getElementById("kom-sub"),
    bars: document.getElementById("kom-bars"),
    chart: document.getElementById("kom-chart"),
    note: document.getElementById("kom-note"),
  };
  const local = { metric: "largest", party: "A", selected: "0301" };
  let K; let topo; let features; let paths; let svg; let gMap; let zoom; let projection; let path;
  let width = 0; let height = 0;

  // ---------- data ----------
  const col = (name) => K.kolonner.indexOf(name);
  function row(code, year) {
    const r = K.valg[String(year)]?.[code];
    if (!r || r[1] === 0) return null;
    const fams = {};
    K.kolonner.slice(2).forEach((f, i) => { if (r[i + 2]) fams[f] = r[i + 2]; });
    return { eligible: r[0], valid: r[1], fams };
  }
  const share = (r, f) => (r ? ((r.fams[f] || 0) / r.valid) * 100 : null);
  function largest(r) {
    return Object.entries(r.fams).filter(([k]) => k !== "andre").sort((a, b) => b[1] - a[1])[0]?.[0] ?? "andre";
  }
  function prevYear(y) {
    const i = years.indexOf(y);
    return i > 0 ? years[i - 1] : null;
  }

  // ---------- farger ----------
  const neutral = () => (isDark() ? "#2c2e33" : "#eeece6");
  const missing = () => (isDark() ? "#202124" : "#f7f6f3");
  let scaleMax = 50;
  let changeMax = 10;
  function fillFor(code) {
    const y = state.year;
    const r = row(code, y);
    if (!r) return missing();
    if (local.metric === "largest") return color(largest(r));
    if (local.metric === "share") {
      const t = Math.min(1, share(r, local.party) / scaleMax);
      return d3.interpolateRgb(neutral(), color(local.party))(Math.pow(t, 0.85));
    }
    if (local.metric === "change") {
      const p = prevYear(y);
      const rp = p && row(code, p);
      if (!rp) return missing();
      const d = share(r, local.party) - share(rp, local.party);
      const t = Math.max(-1, Math.min(1, d / changeMax));
      const pos = isDark() ? "#519ced" : "#1b64be";
      const neg = isDark() ? "#e76624" : "#c4540f";
      return t >= 0 ? d3.interpolateRgb(neutral(), pos)(t) : d3.interpolateRgb(neutral(), neg)(-t);
    }
    const t = (turnout(r) - 60) / 30;
    return (isDark() ? d3.interpolateRgb("#1d2a3a", "#84b9f3") : d3.interpolateRgb("#cce3fd", "#0f4a96"))(Math.max(0, Math.min(1, t)));
  }
  const turnout = (r) => Math.min(100, (r.valid / r.eligible) * 100);

  function computeScales() {
    const y = state.year;
    const vals = Object.keys(K.kommuner).map((c) => share(row(c, y), local.party)).filter((v) => v != null).sort(d3.ascending);
    scaleMax = Math.max(5, Math.ceil((d3.quantile(vals, 0.98) || 10) / 5) * 5);
    const p = prevYear(y);
    if (p) {
      const ds = Object.keys(K.kommuner).map((c) => {
        const a = row(c, y); const b = row(c, p);
        return a && b ? Math.abs(share(a, local.party) - share(b, local.party)) : null;
      }).filter((v) => v != null).sort(d3.ascending);
      changeMax = Math.max(2, Math.ceil((d3.quantile(ds, 0.95) || 5) / 2) * 2);
    }
  }

  // ---------- kart ----------
  function buildMap() {
    els.map.innerHTML = "";
    const rect = els.map.getBoundingClientRect();
    width = Math.round(rect.width) || 500;
    height = Math.round(rect.height) || 620;
    projection = d3.geoTransverseMercator().rotate([-15, 0]).fitExtent([[8, 8], [width - 8, height - 8]], { type: "FeatureCollection", features });
    path = d3.geoPath(projection);
    svg = d3.select(els.map).append("svg").attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img").attr("aria-label", "Kart over norske kommuner");
    gMap = svg.append("g");
    paths = gMap.selectAll("path.kommune").data(features).join("path")
      .attr("class", "kommune").attr("d", path)
      .on("pointerenter pointermove", (ev, f) => showTip(ev, f.id))
      .on("pointerleave", () => tip.hide())
      .on("click", (ev, f) => { if (ev.defaultPrevented) return; select(f.id); });
    // Valgdistriktsgrenser: grenser mellom kommuner i ulike distrikter + kysten.
    const mesh = topojson.mesh(topo, topo.objects.kommuner, (a, b) => a !== b && K.kommuner[a.id]?.distrikt !== K.kommuner[b.id]?.distrikt);
    gMap.append("path").attr("class", "distrikt").attr("d", path(mesh));
    zoom = d3.zoom().scaleExtent([1, 40]).translateExtent([[0, 0], [width, height]])
      .on("zoom", (ev) => { gMap.attr("transform", ev.transform); });
    svg.call(zoom);
    recolor();
  }

  function zoomTo(codes) {
    const fs = features.filter((f) => codes.includes(f.id));
    const [[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds({ type: "FeatureCollection", features: fs });
    const k = Math.min(40, 0.85 / Math.max((x1 - x0) / width, (y1 - y0) / height));
    const t = d3.zoomIdentity.translate(width / 2, height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(600).call(zoom.transform, t);
  }

  function recolor() {
    computeScales();
    paths.attr("fill", (f) => fillFor(f.id)).classed("selected", (f) => f.id === local.selected);
    paths.filter((f) => f.id === local.selected).raise();
    gMap.select("path.distrikt").raise();
    renderLegend();
  }

  function showTip(ev, code) {
    const k = K.kommuner[code];
    const r = row(code, state.year);
    if (!r) {
      tip.show(`<div class="tt-title">${escapeHtml(k.navn)}</div><div class="muted">Ingen tall for ${state.year}</div>`, ev);
      return;
    }
    const top = Object.entries(r.fams).filter(([f]) => f !== "andre").sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([f, n]) => ttRow(`${swatch(f)}${escapeHtml(info(f).short)}`, fmt.pct((n / r.valid) * 100))).join("");
    let extra = "";
    if (local.metric === "change") {
      const p = prevYear(state.year);
      const rp = p && row(code, p);
      if (rp) extra = ttRow(`Endring ${info(local.party).short} siden ${p}`, `${fmt.pp(share(r, local.party) - share(rp, local.party))} pp`);
    } else if (local.metric === "share" && !r.fams[local.party]) {
      extra = ttRow(info(local.party).short, "0 %");
    }
    const approx = K.tilnaermet[String(state.year)]?.includes(code) ? '<div class="small muted">Tilnærmet (kommunen er delt)</div>' : "";
    tip.show(`<div class="tt-title">${escapeHtml(k.navn)} ${state.year}</div>${top}${extra}
      ${ttRow("Valgdeltakelse", fmt.pct(turnout(r)))}${approx}`, ev);
  }

  function renderLegend() {
    const y = state.year;
    if (local.metric === "largest") {
      const ks = new Set(Object.keys(K.kommuner).map((c) => row(c, y)).filter(Boolean).map(largest));
      const sorted = MAIN_FAMS.filter((f) => ks.has(f)).concat([...ks].filter((f) => !MAIN_FAMS.includes(f)));
      const counts = {};
      for (const c of Object.keys(K.kommuner)) { const r = row(c, y); if (r) { const l = largest(r); counts[l] = (counts[l] || 0) + 1; } }
      els.legend.innerHTML = `<div class="legend-row">${sorted.map((f) => `<span>${swatch(f)}${escapeHtml(info(f).short)} (${counts[f]})</span>`).join("")}</div>
        <p class="small muted" style="margin:4px 0 0">Antall kommuner der partiet er størst.</p>`;
    } else if (local.metric === "share") {
      els.legend.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${neutral()},${color(local.party)})"></div>
        <div class="grad-labels"><span>0 %</span><span>${scaleMax} % eller mer</span></div>`;
    } else if (local.metric === "change") {
      const p = prevYear(y);
      const pos = isDark() ? "#519ced" : "#1b64be";
      const neg = isDark() ? "#e76624" : "#c4540f";
      els.legend.innerHTML = p
        ? `<div class="grad" style="background:linear-gradient(90deg,${neg},${neutral()},${pos})"></div>
          <div class="grad-labels"><span>−${changeMax} pp</span><span>uendret</span><span>+${changeMax} pp</span></div>
          <p class="small muted" style="margin:4px 0 0">Endring i ${escapeHtml(info(local.party).short)}s oppslutning fra ${p} til ${y}.</p>`
        : '<p class="small muted">1945 er første valg i serien, så det finnes ingen endring å vise.</p>';
    } else {
      const g = isDark() ? ["#1d2a3a", "#84b9f3"] : ["#cce3fd", "#0f4a96"];
      els.legend.innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${g[0]},${g[1]})"></div>
        <div class="grad-labels"><span>60 % eller lavere</span><span>90 % eller høyere</span></div>
        <p class="small muted" style="margin:4px 0 0">Godkjente stemmer i prosent av stemmeberettigede.</p>`;
    }
    if (y <= 1961) els.legend.insertAdjacentHTML("beforeend", '<p class="small muted" style="margin:4px 0 0">Før kommunereformen på 1960-tallet var det over 700 kommuner. Tallene er lagt sammen til dagens kommuner.</p>');
  }

  // ---------- detaljpanel ----------
  function select(code) {
    local.selected = code;
    els.search.value = "";
    recolor();
    renderDetail();
  }

  function renderDetail() {
    const code = local.selected;
    const k = K.kommuner[code];
    const y = state.year;
    const r = row(code, y);
    els.name.textContent = `${k.navn} ${y}`;
    if (!r) {
      els.sub.textContent = `Ingen tall for ${y}.`;
      els.bars.innerHTML = "";
    } else {
      els.sub.textContent = `${ctx.districtName(k.distrikt)} valgdistrikt · ${fmt.int(r.valid)} godkjente stemmer · valgdeltakelse ${fmt.pct(turnout(r))}`;
      const rows = Object.entries(r.fams).map(([f, n]) => ({ f, s: (n / r.valid) * 100 }))
        .filter((d) => d.s >= 1 || d.f === "andre")
        .sort((a, b) => (a.f === "andre") - (b.f === "andre") || b.s - a.s);
      const w = Math.max(260, els.bars.getBoundingClientRect().width || 400);
      const rowH = 24;
      const m = { l: 52, r: 64 };
      const h = rows.length * rowH + 4;
      els.bars.innerHTML = "";
      const s = d3.select(els.bars).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h);
      const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.s)]).range([m.l, w - m.r]);
      const g = s.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
      g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 16).attr("text-anchor", "end").text((d) => (d.f === "andre" ? "Andre" : info(d.f).short));
      g.append("rect").attr("x", m.l).attr("y", 5).attr("height", 14).attr("rx", 3).attr("width", (d) => Math.max(0, x(d.s) - m.l)).attr("fill", (d) => color(d.f));
      g.append("text").attr("class", "label tabular").attr("x", (d) => x(d.s) + 6).attr("y", 16).text((d) => fmt.pct(d.s));
    }
    const fams = MAIN_FAMS.filter((f) => years.some((yy) => (share(row(code, yy), f) || 0) >= 3));
    lineChart(els.chart, {
      series: fams.map((f) => ({
        name: info(f).short, color: color(f),
        values: years.map((yy) => { const rr = row(code, yy); return { x: yy, y: rr ? share(rr, f) || 0 : null }; }),
      })),
      height: 240, yFormat: (v, tt) => (tt ? fmt.pct(v) : `${Math.round(v)} %`), yDomain: [0, null],
    });
    const approxYears = years.filter((yy) => K.tilnaermet[String(yy)]?.includes(code));
    els.note.textContent = approxYears.length
      ? `Tallene for ${approxYears.join(", ")} er tilnærmet fordi en tidligere kommune er delt mellom ${k.navn} og nabokommuner.`
      : "";
  }

  // ---------- kontroller ----------
  function renderChips() {
    els.chips.hidden = !(local.metric === "share" || local.metric === "change");
    els.chips.innerHTML = MAIN_FAMS.map((f) => `<button type="button" class="chip" data-k="${f}" aria-pressed="${f === local.party}">${swatch(f)}${info(f).short}</button>`).join("");
  }
  els.chips.addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip");
    if (!b) return;
    local.party = b.dataset.k;
    renderChips();
    recolor();
  });
  ctx.bindSeg("kommetric", (v) => { local.metric = v; renderChips(); recolor(); });
  els.search.addEventListener("change", () => {
    const q = els.search.value.trim().toLowerCase();
    const hit = Object.entries(K.kommuner).find(([, k]) => k.navn.toLowerCase() === q)
      || Object.entries(K.kommuner).find(([, k]) => k.navn.toLowerCase().startsWith(q));
    if (hit) { select(hit[0]); zoomTo([hit[0]]); }
  });
  document.querySelector(".kom-zoom").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || !svg) return;
    const z = b.dataset.zoom;
    if (z === "in") svg.transition().duration(300).call(zoom.scaleBy, 2);
    if (z === "out") svg.transition().duration(300).call(zoom.scaleBy, 0.5);
    if (z === "reset") svg.transition().duration(500).call(zoom.transform, d3.zoomIdentity);
    if (z === "oslo") zoomTo(["0301", "3201", "3203", "3205", "3207", "3222", "3224", "3226"]);
  });

  // ---------- oppstart ----------
  let ready = false;
  async function load() {
    [K, topo] = await Promise.all([
      fetch("data/kommuner.json").then((r) => r.json()),
      fetch("data/kommunekart.json").then((r) => r.json()),
    ]);
    features = topojson.feature(topo, topo.objects.kommuner).features;
    els.list.innerHTML = Object.values(K.kommuner).map((k) => `<option value="${escapeHtml(k.navn)}"></option>`).sort().join("");
    renderChips();
    buildMap();
    renderDetail();
    ready = true;
  }
  load().catch((err) => {
    console.error(err);
    els.map.innerHTML = '<p class="muted" style="padding:16px">Kommunedataene kunne ikke lastes.</p>';
  });

  return {
    update() { if (ready) { renderChips(); recolor(); renderDetail(); } },
    rebuild() { if (ready) { buildMap(); renderDetail(); } },
  };
}
