// Valgkretsdelen for land med flertallsvalg (Botswana og Mauritius), brukt som cfg.kretser i listevalg.js.
// Tegner hvor sikre setene var, hvor mange stemmer partiene brukte per sete, og en tabell over kretsene.
// flertallskretser({ margin(d) → prosentpoeng, marginHead, vinner(d) → listenøkkel, kpis(ctx, rows) → [html], maks (toppen av x-aksen), celler(d, ctx) → [[overskrift, html]], ingenDeltakelse (kilden har ikke deltakelse per krets), sedler(d) → gyldige sedler når velgeren har flere stemmer })(ctx)
import { fmt, escapeHtml, cssVar } from "./felles.js";
import { widthOf, svgIn, roundedBar, ttRow } from "./figurer.js";

/** Avstanden mellom de to største i prosentpoeng av stemmene. null når bare én stilte. */
export function margin1(d) {
  const v = Object.values(d.v).sort((a, b) => b - a);
  const T = v.reduce((a, b) => a + b, 0);
  return T ? ((v[0] - (v[1] || 0)) / T) * 100 : null;
}
/** Listen med flest seter i kretsen, og flest stemmer om de har like mange. */
export const vinner = (d) => Object.keys(d.s).sort((a, b) => d.s[b] - d.s[a] || (d.v[b] || 0) - (d.v[a] || 0))[0];

export const flertallskretser = (cfg) => (ctx) => {
  const { y, e, bd, tip, color, swatch, cname, groupOf, info, sum, order, lab } = ctx;
  const g = groupOf(y);
  const rows = Object.entries(bd).map(([c, d]) => ({ c, d, w: vinner(d), m: (cfg.margin ?? margin1)(d), n: sum(d.s) }));
  document.getElementById("dist-kpis").innerHTML = cfg.kpis(ctx, rows).join("");
  marginer();
  perSete();
  tabell();

  // Hver krets er en prikk, stablet i bunker på fem prosentpoeng.
  function marginer() {
    const el = document.getElementById("dist-margin");
    const w = widthOf(el);
    const m = { l: 10, r: 10, t: 10, b: 38 };
    const maks = cfg.maks ?? 100;
    const bunker = d3.range(0, maks, 5).map((a) => ({ a, r: rows.filter((r) => r.m != null && Math.min(maks - 0.01, r.m) >= a && Math.min(maks - 0.01, r.m) < a + 5).sort((p, q) => D3order(p, q)) }));
    const x = d3.scaleLinear().domain([0, maks]).range([m.l, w - m.r]);
    const bredde = x(5) - x(0);
    const flest = d3.max(bunker, (b) => b.r.length);
    let kol = Math.max(1, Math.floor(bredde / 13));
    let s = Math.min(15, bredde / kol);
    // Med hundrevis av kretser blir prikkene mindre, så figuren ikke blir for høy.
    while (Math.ceil(flest / kol) * s > 420 && bredde / (kol + 1) >= 4) { kol += 1; s = bredde / kol; }
    const h = m.t + m.b + Math.max(8, Math.ceil(flest / kol)) * s;
    const svg = svgIn(el, w, h);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 5 : 10).tickFormat((d) => (d === maks && maks < 100 ? `${d}+` : d)));
    svg.append("text").attr("class", "label").attr("x", w - m.r).attr("y", h - 4).attr("text-anchor", "end").text(cfg.marginHead);
    for (const b of bunker) {
      svg.append("g").selectAll("circle").data(b.r).join("circle")
        .attr("cx", (_, i) => x(b.a) + bredde / 2 + ((i % kol) - (Math.min(kol, b.r.length) - 1) / 2) * s).attr("cy", (_, i) => h - m.b - s / 2 - 1 - Math.floor(i / kol) * s).attr("r", s / 2 - Math.min(1, s / 12))
        .attr("fill", (r) => color(g(r.w)))
        .on("pointerenter pointermove", (ev, r) => vis(ev, r)).on("pointerleave", () => tip.hide());
    }
    const med = order(new Set(rows.filter((r) => r.m != null).map((r) => g(r.w))));
    document.getElementById("dist-margin-legend").innerHTML = med.map((k) => `<span>${swatch(k)}${escapeHtml(info(k).short)} (${rows.filter((r) => r.m != null && g(r.w) === k).length})</span>`).join("");
  }
  function D3order(p, q) { const o = ctx.D.order; return o.indexOf(g(q.w)) - o.indexOf(g(p.w)) || p.m - q.m; }

  function vis(ev, r) {
    const T = sum(r.d.v);
    const v = Object.entries(r.d.v).sort((a, b) => b[1] - a[1]).slice(0, 4);
    tip.show(`<div class="tt-title">${escapeHtml(cname(y, r.c))} · ${escapeHtml(lab(y))}</div>${T ? v.map(([k, n]) => ttRow(`${swatch(g(k))}${escapeHtml(ctx.shortList(y, k))}`, fmt.pct((n / T) * 100))).join("") : "Uten motkandidat"}${r.m != null ? ttRow(cfg.marginHead, `${fmt.dec1(r.m)}`) : ""}`, ev);
  }

  function perSete() {
    const el = document.getElementById("dist-perseat");
    const st = {}; const se = {};
    for (const { d } of rows) { for (const [k, n] of Object.entries(d.v)) st[g(k)] = (st[g(k)] || 0) + n; for (const [k, n] of Object.entries(d.s)) se[g(k)] = (se[g(k)] || 0) + n; }
    const T = sum(st);
    const rs = Object.keys(st).filter((k) => se[k] || st[k] / T >= 0.02).map((k) => ({ k, v: st[k], s: se[k] || 0, p: se[k] ? st[k] / se[k] : st[k] })).sort((a, b) => a.p - b.p);
    const w = widthOf(el);
    const rowH = 30;
    const m = { l: 84, r: 132, t: 4, b: 22 };
    const h = m.t + m.b + rs.length * rowH;
    const svg = svgIn(el, w, h);
    const snitt = T / rows.reduce((a, r) => a + r.n, 0);
    const x = d3.scaleLinear().domain([0, Math.max(snitt, d3.max(rs, (r) => (r.s ? r.p : 0)))]).nice().range([m.l, w - m.r]);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 420 ? 2 : 4).tickFormat((d) => (d >= 1e6 ? `${String(d / 1e6).replace(".", ",")} mill.` : d >= 1000 ? `${fmt.int(d / 1000)}k` : d))).call((q) => q.select(".domain").remove());
    svg.append("line").attr("x1", x(snitt)).attr("x2", x(snitt)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
    const gg = svg.append("g").selectAll("g").data(rs).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rowH})`);
    gg.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 18).attr("text-anchor", "end").text((r) => info(r.k).short);
    gg.append("path").attr("d", (r) => (r.s ? roundedBar(x(0), 6, x(r.p) - x(0), 16) : "")).attr("fill", (r) => color(r.k));
    gg.append("text").attr("class", "label tabular").attr("x", (r) => x(r.s ? r.p : 0) + 6).attr("y", 18).style("paint-order", "stroke").attr("stroke", cssVar("--surface")).attr("stroke-width", 4).text((r) => (r.s ? `${fmt.int(Math.round(r.p))} · ${r.s} ${r.s === 1 ? "sete" : "seter"}` : `${fmt.int(r.v)} · ingen seter`));
  }

  function tabell() {
    const rs = [...rows].sort((a, b) => (a.m ?? 999) - (b.m ?? 999));
    const T = (d) => sum(d.v);
    const ekstra = cfg.celler ?? (() => []);
    document.getElementById("dist-table").innerHTML = `<table class="data"><thead><tr><th>Valgkrets</th><th>Vinner</th><th>Andel</th><th>${escapeHtml(cfg.marginHead)}</th><th>${cfg.sedler ? "Gyldige sedler" : "Stemmer"}</th>${cfg.ingenDeltakelse ? "" : "<th>Deltakelse</th>"}${ekstra(rs[0].d, ctx).map(([h]) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rs.map((r) => `<tr><td>${escapeHtml(cname(y, r.c))}</td><td>${swatch(g(r.w))}${escapeHtml(ctx.shortList(y, r.w))}${r.n > 1 ? ` (${r.d.s[r.w]} av ${r.n})` : ""}</td>${T(r.d) ? `<td>${fmt.dec1(((r.d.v[r.w] || 0) / T(r.d)) * 100)} %</td><td>${r.m == null ? "–" : fmt.dec1(r.m)}</td><td>${fmt.int(cfg.sedler ? cfg.sedler(r.d) : T(r.d))}</td>` : '<td colspan="3">uten motkandidat</td>'}${cfg.ingenDeltakelse ? "" : `<td>${r.d.t ? `${fmt.dec1(r.d.t)} %` : "–"}</td>`}${ekstra(r.d, ctx).map(([, v]) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
};
