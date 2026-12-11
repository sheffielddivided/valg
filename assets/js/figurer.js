// Felles figurbyggere for landstudiene (D3 lastes globalt fra CDN).
import { cssVar, escapeHtml } from "./felles.js";

export function widthOf(el, fallback = 600) {
  return Math.max(260, Math.floor(el.getBoundingClientRect().width) || fallback);
}

export function svgIn(el, w, h) {
  el.innerHTML = "";
  return d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h);
}

export function roundedBar(x, y, w, h) {
  const r = Math.min(4, w / 2, h / 2);
  if (!(w > 0)) return "";
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

export function textOn(bg) {
  const c = d3.color(bg);
  if (!c) return "#000";
  const { r, g, b } = c.rgb();
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6 ? "#161616" : "#ffffff";
}

export const ttRow = (label, value) => `<div class="tt-row"><span>${label}</span><span>${value}</span></div>`;
export const swatchHtml = (color) => `<span class="swatch" style="background:${color}"></span>`;

/** Plasser n seter i en halvsirkel. Returnerer punkter sortert fra venstre mot høyre. */
export function hemicycleLayout(n) {
  const rows = Math.max(3, Math.round(Math.sqrt(n / 3.2)));
  const r0 = 0.38;
  const radii = d3.range(rows).map((i) => r0 + ((1 - r0) * i) / (rows - 1));
  const totalLen = d3.sum(radii, (r) => Math.PI * r);
  const perRow = radii.map((r) => Math.max(1, Math.round(((Math.PI * r) / totalLen) * n)));
  let diff = n - d3.sum(perRow);
  for (let i = rows - 1; diff !== 0; i = (i - 1 + rows) % rows) { perRow[i] += Math.sign(diff); diff -= Math.sign(diff); }
  const pts = [];
  radii.forEach((r, i) => {
    const m = perRow[i];
    for (let j = 0; j < m; j++) {
      const a = m === 1 ? Math.PI / 2 : Math.PI - (Math.PI * j) / (m - 1);
      pts.push({ x: r * Math.cos(a), y: r * Math.sin(a), a, r });
    }
  });
  pts.sort((p, q) => q.a - p.a || p.r - q.r);
  return { pts, dot: (totalLen / n) * 0.42 };
}

/**
 * Halvsirkel. opts: { seats: {nøkkel: n}, order: [nøkler venstre→høyre], color(k), label(k), caption, tip }
 */
export function hemicycle(el, { seats, order, color, label, caption, tip }) {
  const n = d3.sum(Object.values(seats));
  const w = widthOf(el, 280);
  const h = w / 2 + 6;
  el.innerHTML = "";
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`);
  const { pts, dot } = hemicycleLayout(n);
  const R = w / 2 - 4;
  const seq = [];
  const keys = [...order.filter((k) => seats[k]), ...Object.keys(seats).filter((k) => !order.includes(k) && seats[k])];
  for (const k of keys) for (let i = 0; i < seats[k]; i++) seq.push(k);
  svg.append("g").attr("transform", `translate(${w / 2},${h - 3})`)
    .selectAll("circle").data(pts).join("circle")
    .attr("cx", (p) => p.x * R).attr("cy", (p) => -p.y * R).attr("r", Math.min(dot * R, 9))
    .attr("fill", (_, i) => color(seq[i]))
    .on("pointerenter pointermove", (ev, p) => {
      const k = seq[pts.indexOf(p)];
      tip.show(`<div class="tt-title">${swatchHtml(color(k))}${escapeHtml(label(k))}</div>${ttRow("Mandater", seats[k])}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  svg.append("text").attr("x", w / 2).attr("y", h - 8).attr("text-anchor", "middle").attr("class", "label-strong")
    .style("font-size", "20px").text(n);
  if (caption) {
    const cap = document.createElement("div");
    cap.className = "hemi-cap";
    cap.textContent = caption;
    el.appendChild(cap);
  }
}

/**
 * Linjefigur med kategorisk x-akse (valg) og krysshår.
 * opts: { xs: [id], xLabel(id), series: [{name, color, values: [{x, y}], dashed, opacity, width, dots, noTip}],
 *         yFormat(v, iTooltip), yDomain: [min|null, max|null], height, annotations: [{x, text}], zero,
 *         onClick(x), refLine: verdi, tip, axisLabel(id) – kortere etikett på aksen }
 */
export function lineChart(el, opts) {
  const { xs, xLabel = (x) => x, axisLabel = xLabel, series, yFormat = (d) => d, yDomain, height = 300, annotations = [], zero, onClick, refLine, tip } = opts;
  const w = widthOf(el);
  const h = height;
  const m = { l: 46, r: 16, t: annotations.length ? 30 : 10, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scalePoint().domain(xs).range([m.l, w - m.r]).padding(0.2);
  const allY = series.flatMap((s) => s.values.map((v) => v.y)).filter((v) => v != null);
  const lo = yDomain?.[0] ?? Math.min(0, d3.min(allY));
  const hi = yDomain?.[1] ?? d3.max(allY);
  const y = d3.scaleLinear().domain([lo, hi]).nice().range([h - m.b, m.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => yFormat(d, false))).call((g) => g.select(".domain").remove());
  const step = w < 520 ? Math.ceil(xs.length / 5) : Math.ceil(xs.length / 11);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickValues(xs.filter((_, i) => (i % step === 0 && xs.length - 1 - i >= Math.ceil(step / 2)) || i === xs.length - 1)).tickFormat(axisLabel));
  if (zero) svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", cssVar("--text-3"));
  if (refLine != null) svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(refLine)).attr("y2", y(refLine)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const an = svg.append("g").attr("class", "annot");
  for (const a of annotations) {
    const ax = x(a.x);
    an.append("line").attr("x1", ax).attr("x2", ax).attr("y1", m.t - 4).attr("y2", h - m.b);
    if (w > 520) an.append("text").attr("x", ax + 4).attr("y", m.t - 8).text(a.text);
  }
  const line = d3.line().defined((v) => v.y != null).x((v) => x(v.x)).y((v) => y(v.y));
  for (const s of series) {
    svg.append("path").attr("d", line(s.values)).attr("fill", "none").attr("stroke", s.color)
      .attr("stroke-width", s.width ?? 2).attr("stroke-dasharray", s.dashed ? "5 4" : null).attr("opacity", s.opacity ?? 1)
      .attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
    if (s.dots !== false) {
      svg.append("g").selectAll("circle").data(s.values.filter((v) => v.y != null)).join("circle")
        .attr("cx", (v) => x(v.x)).attr("cy", (v) => y(v.y)).attr("r", 4)
        .attr("fill", s.color).attr("stroke", cssVar("--surface")).attr("stroke-width", 2).attr("opacity", s.opacity ?? 1);
    }
  }
  const nearest = (px) => xs.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a));
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b)
    .attr("fill", "transparent").style("cursor", onClick ? "pointer" : null)
    .on("pointermove", (ev) => {
      const xv = nearest(d3.pointer(ev)[0]);
      hl.attr("x1", x(xv)).attr("x2", x(xv)).style("opacity", 1);
      const rows = series.filter((s) => !s.noTip).map((s) => {
        const v = s.values.find((q) => q.x === xv);
        return v && v.y != null ? ttRow(`${swatchHtml(s.color)}${escapeHtml(s.name)}`, yFormat(v.y, true)) : "";
      }).join("");
      tip.show(`<div class="tt-title">${escapeHtml(xLabel(xv))}</div>${rows}${onClick ? '<div class="small muted">Klikk for å se valget</div>' : ""}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); })
    .on("click", (ev) => { if (onClick) onClick(nearest(d3.pointer(ev)[0])); });
}

/** Segmentert knappegruppe: <div class="seg" data-seg="navn"><button data-v="…"> */
export function bindSeg(name, onChange) {
  const host = document.querySelector(`[data-seg="${name}"]`);
  host.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    host.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    onChange(b.dataset.v);
  });
}

export function kpi(label, value, sub = "") {
  return `<div class="kpi"><div class="k-label">${label}</div><div class="k-value">${value}</div><div class="k-sub">${sub}</div></div>`;
}
