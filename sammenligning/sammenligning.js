// Sammenligning av valgsystemene i alle landstudiene.
import { initTheme, isDark, tooltip, fmt, escapeHtml, cssVar } from "../assets/js/felles.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, bindSeg, kpi } from "../assets/js/figurer.js";
import { maal, MAAL, TYPER, snitt } from "./maal.js";

initTheme();
const tip = tooltip();

const STANDARD = ["578", "826", "276", "250", "528"];
const PALETT = ["#1d6fd6", "#d9480f", "#0f8a6d", "#a23ec4", "#c2185b", "#7a6a00", "#00838f", "#5d4037", "#e08a00", "#3949ab"];
const PALETT_M = ["#6ba6ff", "#ff8a4c", "#3fd1a6", "#cf8bf0", "#f06a9a", "#d6c34a", "#40c8d6", "#c09a80", "#ffb84d", "#8f9bff"];
const state = { maal: "gallagher", periode: "siste", tidmaal: "gallagher", fra: 1945, valgte: [...STANDARD], sort: { k: "gallagher", dir: 1 }, typefilter: "alle" };
let L = [];

const typeFarge = (t) => (isDark() ? TYPER[t].mork : TYPER[t].farge);
const landFarge = (id) => { const i = state.valgte.indexOf(id); return (isDark() ? PALETT_M : PALETT)[i % PALETT.length]; };
const dec1 = (x) => (x == null ? "–" : fmt.dec1(x));
const pct1 = (x) => (x == null ? "–" : fmt.pct(x));
const badge = (t) => `<span class="type-badge" style="--c:${typeFarge(t)}">${TYPER[t].kort}</span>`;
const lenke = (l) => `<a href="../${l.url}">${escapeHtml(l.navn)}</a>`;
const partiNavn = (l, k) => l.partier[k]?.kort ?? k;

function forbered(data) {
  return data.land.map((l) => {
    const rader = l.valg.map((e) => ({ ...e, ...maal(e, l.andre) }));
    const dagens = l.perioder.at(-1);
    const iSystem = rader.filter((r) => r.år >= dagens.fra);
    return { ...l, rader, siste: rader.at(-1), iSystem, siden2000: rader.filter((r) => r.år >= 2000) };
  });
}

function verdi(l, k, periode = state.periode) {
  if (periode === "siste") return l.siste[k];
  if (periode === "system") return snitt(l.iSystem, k);
  if (periode === "2000") return snitt(l.siden2000, k);
  return snitt(l.rader, k);
}

/** Skyv etiketter fra hverandre loddrett, symmetrisk, til de ikke overlapper. like(a, b) sier om to etiketter kan kollidere. */
function dodge(lab, like, gap) {
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let i = 0; i < lab.length; i++) {
      for (let j = i + 1; j < lab.length; j++) {
        const A = lab[i]; const B = lab[j];
        const d = B.y - A.y;
        if (Math.abs(d) >= gap || !like(A, B)) continue;
        const push = (gap - Math.abs(d)) / 2 + 0.1;
        const s = d > 0 || (d === 0 && i < j) ? 1 : -1;
        A.y -= push * s; B.y += push * s; moved = true;
      }
    }
    if (!moved) break;
  }
}
const overlappX = (a, b) => a.x0 < b.x1 && b.x0 < a.x1;

// ---------- topp ----------
function renderKpis() {
  const n = d3.sum(L, (l) => l.rader.length);
  const sorted = [...L].sort((a, b) => a.siste.gallagher - b.siste.gallagher);
  const lo = sorted[0]; const hi = sorted.at(-1);
  const skapt = d3.sum(L, (l) => l.rader.filter((r) => r.skaptFlertall).length);
  const fv = d3.sum(L, (l) => l.rader.filter((r) => r.feilVinner).length);
  document.getElementById("hero-kpis").innerHTML = [
    kpi("Land", L.length, `${fmt.int(n)} valg fra ${d3.min(L, (l) => l.rader[0].år)} til ${d3.max(L, (l) => l.siste.år)}`),
    kpi("Mest proporsjonalt sist", lo.navn, `Gallagher ${fmt.dec1(lo.siste.gallagher)} i ${lo.siste.år}`),
    kpi("Minst proporsjonalt sist", hi.navn, `Gallagher ${fmt.dec1(hi.siste.gallagher)} i ${hi.siste.år}`),
    kpi("Skapte flertall", skapt, `valg der et parti fikk flertall av setene uten flertall av stemmene. ${fv} valg med «feil vinner».`),
  ].join("");
}

function renderSvar() {
  const grp = (pred) => L.filter((l) => pred(l.system.type));
  const pr = grp((t) => t === "PRC"); const krets = grp((t) => t === "PRD"); const fl = grp((t) => t === "FPTP" || t === "TRS");
  const g = (ls) => d3.mean(ls, (l) => verdi(l, "gallagher", "system"));
  const e = (ls) => d3.mean(ls, (l) => verdi(l, "enpSeter", "system"));
  const navn = (ls) => ls.map((l) => l.navn).join(", ").replace(/, ([^,]*)$/, " og $1");
  const tapt = [...L].sort((a, b) => b.siste.tapt - a.siste.tapt)[0];
  const bonus = [...L].sort((a, b) => b.siste.bonus - a.siste.bonus)[0];
  const fptpSkapt = d3.sum(fl, (l) => l.rader.filter((r) => r.skaptFlertall).length);
  const fptpN = d3.sum(fl, (l) => l.rader.length);
  const prRader = L.flatMap((l) => l.rader).filter((r) => r.type === "PRC" || r.type === "PRD");
  const prSkapt = prRader.filter((r) => r.skaptFlertall).length;
  document.getElementById("svar").innerHTML = `
    <div><h3>Utjevning gir det mest proporsjonale resultatet</h3><p>${navn(pr)} fordeler setene proporsjonalt i hele landet. I dagens system har de i snitt Gallagher ${fmt.dec1(g(pr))}. Land med forholdsvalg i kretser uten utjevning (${navn(krets)}) ligger på ${fmt.dec1(g(krets))}, og land med flertallsvalg (${navn(fl)}) på ${fmt.dec1(g(fl))}.</p></div>
    <div><h3>Flertallsvalg gir færre partier og skapte flertall</h3><p>I landene med flertallsvalg deler i snitt ${fmt.dec1(e(fl))} effektive partier setene, mot ${fmt.dec1(e(pr))} med utjevning. Største parti fikk flertall av setene uten flertall av stemmene i ${fptpSkapt} av ${fptpN} valg med flertallsvalg, mot ${prSkapt} av ${prRader.length} valg med forholdsvalg.</p></div>
    <div><h3>Sperregrensen koster stemmer</h3><p>Ved siste valg gikk flest stemmer til partier uten sete i ${tapt.navn}: ${fmt.pct(tapt.siste.tapt)} i ${tapt.siste.år}. Med utjevning er det sperregrensen som bestemmer dette tallet, ikke kretsene.</p></div>
    <div><h3>Største parti tjener mest i ${bonus.navn}</h3><p>${escapeHtml(partiNavn(bonus, bonus.siste.storste))} fikk ${fmt.pct(bonus.siste.storsteSeter)} av setene med ${fmt.pct(bonus.siste.storsteStemmer)} av stemmene i ${bonus.siste.år}, en bonus på ${fmt.dec1(bonus.siste.bonus)} prosentpoeng.</p></div>`;
}

// ---------- tabell ----------
const KOL = [
  { k: "navn", t: "Land", v: (l) => l.navn, f: (l) => lenke(l), txt: true },
  { k: "type", t: "System", v: (l) => Object.keys(TYPER).indexOf(l.siste.type), f: (l) => badge(l.siste.type) },
  { k: "år", t: "Valg", v: (l) => l.siste.år, f: (l) => l.siste.år },
  { k: "gallagher", t: "Gallagher", v: (l) => l.siste.gallagher, f: (l) => dec1(l.siste.gallagher) },
  { k: "enpStemmer", t: "Partier (stemmer)", v: (l) => l.siste.enpStemmer, f: (l) => dec1(l.siste.enpStemmer) },
  { k: "enpSeter", t: "Partier (seter)", v: (l) => l.siste.enpSeter, f: (l) => dec1(l.siste.enpSeter) },
  { k: "storste", t: "Største parti", v: (l) => l.siste.storsteSeter, f: (l) => `<span class="nw">${swatchHtml(l.partier[l.siste.storste]?.farge ?? "#999")}${escapeHtml(partiNavn(l, l.siste.storste))}</span> <span class="nw muted">${fmt.dec1(l.siste.storsteStemmer)} → ${fmt.dec1(l.siste.storsteSeter)}</span>` },
  { k: "bonus", t: "Bonus", v: (l) => l.siste.bonus, f: (l) => fmt.pp(l.siste.bonus) },
  { k: "tapt", t: "Uten sete", v: (l) => l.siste.tapt, f: (l) => `${l.siste.taptNedre ? '<span class="muted" title="Minst: små partier er slått sammen, og samleposten fikk sete">≥ </span>' : ""}${pct1(l.siste.tapt)}` },
  { k: "deltakelse", t: "Deltakelse", v: (l) => l.siste.deltakelse, f: (l) => pct1(l.siste.deltakelse) },
];

function renderTabell() {
  const { k, dir } = state.sort;
  const kol = KOL.find((c) => c.k === k);
  const rows = [...L].sort((a, b) => {
    const x = kol.v(a); const y = kol.v(b);
    if (x == null) return 1; if (y == null) return -1;
    return (kol.txt ? x.localeCompare(y, "nb") : x - y) * dir;
  });
  const host = document.getElementById("siste-tabell");
  host.innerHTML = `<table class="data sortable"><thead><tr>${KOL.map((c) => `<th data-k="${c.k}" aria-sort="${c.k === k ? (dir > 0 ? "ascending" : "descending") : "none"}"><button type="button">${c.t}</button></th>`).join("")}</tr></thead>
    <tbody>${rows.map((l) => `<tr>${KOL.map((c) => `<td>${c.f(l)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  host.querySelectorAll("th").forEach((th) => th.addEventListener("click", () => {
    const nk = th.dataset.k;
    state.sort = { k: nk, dir: state.sort.k === nk ? -state.sort.dir : (KOL.find((c) => c.k === nk).txt || nk === "type" ? 1 : -1) };
    renderTabell();
  }));
  const leg = Object.keys(TYPER).filter((t) => L.some((l) => l.rader.some((r) => r.type === t)))
    .map((t) => `<span>${badge(t)} ${TYPER[t].navn}</span>`).join("");
  document.getElementById("type-legend").innerHTML = leg;
  document.getElementById("type-legend-2").innerHTML = leg;
}

// ---------- rangering ----------
function renderRang() {
  const m = MAAL[state.maal];
  document.getElementById("maal-tekst").textContent = m.d;
  const rows = L.map((l) => ({ l, v: verdi(l, state.maal), n: state.periode === "siste" ? 1 : state.periode === "system" ? l.iSystem.length : state.periode === "2000" ? l.siden2000.length : l.rader.length }))
    .filter((r) => r.v != null).sort((a, b) => b.v - a.v);
  const mangler = L.filter((l) => verdi(l, state.maal) == null).map((l) => l.navn);
  const el = document.getElementById("rang");
  const w = widthOf(el);
  const rowH = 30;
  const lab = w < 520 ? 96 : 120;
  const val = 64;
  const h = rows.length * rowH + 24;
  const svg = svgIn(el, w, h);
  const lo = Math.min(0, d3.min(rows, (r) => r.v));
  const x = d3.scaleLinear().domain([lo, d3.max(rows, (r) => r.v)]).nice().range([lab, w - val]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(0,${h - 20})`)
    .call(d3.axisBottom(x).ticks(w < 520 ? 4 : 8).tickSize(-(h - 24)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - 20})`)
    .call(d3.axisBottom(x).ticks(w < 520 ? 4 : 8).tickFormat((d) => fmt.dec1(d).replace(/,0$/, ""))).call((g) => g.select(".domain").remove());
  const g = svg.selectAll("g.row").data(rows).join("g").attr("class", "row").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label-strong").attr("x", lab - 10).attr("y", rowH / 2 + 4).attr("text-anchor", "end").text((r) => r.l.navn);
  g.append("path").attr("fill", (r) => typeFarge(r.l.siste.type)).attr("d", (r) => {
    const x0 = x(Math.min(0, r.v)); const x1 = x(Math.max(0, r.v));
    return roundedBar(x0, 5, Math.max(1, x1 - x0), rowH - 10);
  });
  const nedre = (r) => state.maal === "tapt" && state.periode === "siste" && r.l.siste.taptNedre;
  g.append("text").attr("class", "label").attr("x", (r) => x(Math.max(0, r.v)) + 6).attr("y", rowH / 2 + 4).text((r) => (nedre(r) ? "≥ " : "") + m.f(r.v));
  if (lo < 0) svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 0).attr("y2", h - 20).attr("stroke", cssVar("--text-3"));
  g.append("rect").attr("x", 0).attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => {
      const p = state.periode;
      const s = p === "siste" ? `${r.l.siste.år}` : p === "system" ? `snitt av ${r.n} valg fra ${r.l.perioder.at(-1).fra}` : p === "2000" ? `snitt av ${r.n} valg fra 2000` : `snitt av ${r.n} valg`;
      tip.show(`<div class="tt-title">${escapeHtml(r.l.navn)}</div>${ttRow(m.navn, m.f(r.v) + m.enhet)}${ttRow("Grunnlag", s)}${ttRow("System", TYPER[r.l.siste.type].navn)}`, ev);
    })
    .on("pointerleave", () => tip.hide());
  const note = [];
  if (state.periode === "system") note.push("Dagens system regnes fra siste endring i valgordningen (se tabellen over systemene).");
  if (mangler.length) note.push(`Mangler tall: ${mangler.join(", ")}.`);
  if (state.maal === "tapt") note.push("Der små partier er slått sammen til «andre» og samleposten fikk sete, er tallet en nedre grense (merket ≥ for siste valg).");
  note.push("Fargen viser valgsystemet ved siste valg.");
  document.getElementById("rang-note").textContent = note.join(" ");
}

// ---------- over tid ----------
function renderChips() {
  const host = document.getElementById("land-chips");
  host.innerHTML = L.map((l) => `<button type="button" class="chip" data-id="${l.id}" aria-pressed="${state.valgte.includes(l.id)}">${swatchHtml(state.valgte.includes(l.id) ? landFarge(l.id) : cssVar("--text-3"))}${escapeHtml(l.navn)}</button>`).join("");
  host.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.id;
    state.valgte = state.valgte.includes(id) ? state.valgte.filter((x) => x !== id) : [...state.valgte, id].slice(-PALETT.length);
    renderChips(); renderTid();
  }));
}

function renderTid() {
  const k = state.tidmaal; const m = MAAL[k];
  const el = document.getElementById("tid");
  const w = widthOf(el);
  const h = w < 520 ? 300 : 380;
  const mg = { l: 44, r: 14, t: 12, b: 26 };
  const svg = svgIn(el, w, h);
  const serier = L.map((l) => ({ l, pts: l.rader.filter((r) => r.år >= state.fra && r[k] != null).map((r) => ({ r, x: r.år + (r.dato && l.rader.filter((q) => q.år === r.år).length > 1 ? (r.dato.slice(5, 7) - 1) / 12 : 0), y: r[k] })) })).filter((s) => s.pts.length);
  const all = serier.flatMap((s) => s.pts);
  const x = d3.scaleLinear().domain([Math.max(state.fra, d3.min(all, (p) => p.x)), d3.max(all, (p) => p.x)]).range([mg.l, w - mg.r]);
  const y = d3.scaleLinear().domain([Math.min(0, d3.min(all, (p) => p.y)), d3.max(all, (p) => p.y)]).nice().range([h - mg.b, mg.t]);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(w - mg.l - mg.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((d) => fmt.dec1(d).replace(/,0$/, ""))).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 5 : 10).tickFormat(d3.format("d")));
  if (k === "bonus") svg.append("line").attr("x1", mg.l).attr("x2", w - mg.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", cssVar("--text-3"));
  const line = d3.line().x((p) => x(p.x)).y((p) => y(p.y));
  const bak = serier.filter((s) => !state.valgte.includes(s.l.id));
  const fram = state.valgte.map((id) => serier.find((s) => s.l.id === id)).filter(Boolean);
  svg.append("g").selectAll("path").data(bak).join("path").attr("d", (s) => line(s.pts)).attr("fill", "none")
    .attr("stroke", cssVar("--text-3")).attr("stroke-width", 1.2).attr("opacity", 0.35);
  for (const s of fram) {
    const c = landFarge(s.l.id);
    svg.append("path").attr("d", line(s.pts)).attr("fill", "none").attr("stroke", c).attr("stroke-width", 2.2).attr("stroke-linejoin", "round");
    svg.append("g").selectAll("circle").data(s.pts).join("circle").attr("cx", (p) => x(p.x)).attr("cy", (p) => y(p.y))
      .attr("r", (p, i) => (i > 0 && s.pts[i - 1].r.type !== p.r.type ? 5.5 : 3))
      .attr("fill", (p, i) => (i > 0 && s.pts[i - 1].r.type !== p.r.type ? cssVar("--surface") : c))
      .attr("stroke", c).attr("stroke-width", (p, i) => (i > 0 && s.pts[i - 1].r.type !== p.r.type ? 2.2 : 0));
  }
  if (w >= 640) {
    const lab = fram.map((s) => { const last = s.pts.at(-1); return { s, x: x(last.x), y: y(last.y) + 4, x0: x(last.x), x1: x(last.x) + 90 }; });
    dodge(lab, overlappX, 13);
    for (const q of lab) svg.append("text").attr("class", "label-strong").attr("x", q.x + 6).attr("y", q.y).style("fill", landFarge(q.s.l.id)).text(q.s.l.navn);
  }
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", mg.t).attr("y2", h - mg.b).style("opacity", 0);
  svg.append("rect").attr("x", mg.l).attr("y", mg.t).attr("width", w - mg.l - mg.r).attr("height", h - mg.t - mg.b).attr("fill", "transparent")
    .on("pointermove", (ev) => {
      const [px, py] = d3.pointer(ev);
      const år = Math.round(x.invert(px));
      hl.attr("x1", x(år)).attr("x2", x(år)).style("opacity", 1);
      const near = (s) => s.pts.reduce((a, p) => (Math.abs(p.x - år) < Math.abs(a.x - år) ? p : a));
      const rows = fram.map((s) => ({ s, p: near(s) })).filter(({ p }) => Math.abs(p.x - år) <= 3)
        .sort((a, b) => b.p.y - a.p.y)
        .map(({ s, p }) => ttRow(`${swatchHtml(landFarge(s.l.id))}${escapeHtml(s.l.navn)} ${p.r.år}`, m.f(p.y)));
      let extra = "";
      if (!rows.length) {
        const nær = serier.map((s) => ({ s, p: near(s) })).filter(({ p }) => Math.abs(p.x - år) <= 2)
          .sort((a, b) => Math.abs(y(a.p.y) - py) - Math.abs(y(b.p.y) - py))[0];
        if (nær) extra = ttRow(`${escapeHtml(nær.s.l.navn)} ${nær.p.r.år}`, m.f(nær.p.y));
      }
      tip.show(`<div class="tt-title">${år} · ${m.navn}</div>${rows.join("") || extra || '<div class="small muted">Ingen valg i nærheten</div>'}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); tip.hide(); });
}

// ---------- terskel ----------
function scatterTerskel(id, k) {
  const el = document.getElementById(id);
  const w = widthOf(el);
  const h = w < 520 ? 380 : Math.min(420, Math.max(300, w * 0.75));
  const mg = { l: 40, r: 16, t: 12, b: 38 };
  const svg = svgIn(el, w, h);
  const pts = L.map((l) => ({ l, x: l.system.effektivTerskel, y: verdi(l, k, "system") })).filter((p) => p.y != null);
  const x = d3.scaleLog().domain([0.5, 50]).range([mg.l, w - mg.r]);
  const y = d3.scaleLinear().domain([0, d3.max(pts, (p) => p.y)]).nice().range([h - mg.b, mg.t]);
  const ticks = [0.67, 1, 2, 4, 10, 20, 37.5].filter((t) => w >= 420 || [1, 4, 10, 37.5].includes(t));
  svg.append("g").attr("class", "grid").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - mg.l - mg.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => fmt.dec1(d).replace(/,0$/, ""))).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).tickValues(ticks).tickFormat((d) => `${fmt.dec1(d).replace(/,0$/, "")} %`));
  svg.append("text").attr("class", "label").attr("x", w - mg.r).attr("y", h - 4).attr("text-anchor", "end").text("Effektiv terskel (logaritmisk)");
  // enkel trendlinje på log-skala
  const lx = pts.map((p) => Math.log(p.x)); const my = d3.mean(pts, (p) => p.y); const mx = d3.mean(lx);
  const b = d3.sum(pts, (p, i) => (lx[i] - mx) * (p.y - my)) / d3.sum(lx, (v) => (v - mx) ** 2);
  const a = my - b * mx;
  const r = d3.sum(pts, (p, i) => (lx[i] - mx) * (p.y - my)) / Math.sqrt(d3.sum(lx, (v) => (v - mx) ** 2) * d3.sum(pts, (p) => (p.y - my) ** 2));
  const clipId = `clip-${id}`;
  svg.append("clipPath").attr("id", clipId).append("rect").attr("x", mg.l).attr("y", mg.t).attr("width", w - mg.l - mg.r).attr("height", h - mg.t - mg.b);
  svg.append("line").attr("clip-path", `url(#${clipId})`).attr("x1", x(0.5)).attr("x2", x(50)).attr("y1", y(a + b * Math.log(0.5))).attr("y2", y(a + b * Math.log(50)))
    .attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 4");
  svg.append("text").attr("class", "label").attr("x", w - mg.r).attr("y", h - mg.b - 8).attr("text-anchor", "end").text(`Korrelasjon ${fmt.dec2(r)}`);
  const g = svg.append("g").selectAll("g").data(pts).join("g").attr("transform", (p) => `translate(${x(p.x)},${y(p.y)})`);
  g.append("circle").attr("r", 6).attr("fill", (p) => typeFarge(p.l.system.type)).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.5);
  // etiketter: til høyre for punktet (til venstre nær høyrekanten), skjøvet fra hverandre loddrett
  const lab = pts.map((p) => {
    const px = x(p.x); const venstre = px > w - 110; const tw = p.l.navn.length * (w < 420 ? 5.6 : 6.6);
    return { p, x: px, y: y(p.y) + 4, venstre, x0: venstre ? px - 9 - tw : px - 6, x1: venstre ? px + 6 : px + 9 + tw };
  });
  dodge(lab, overlappX, 12);
  svg.append("g").selectAll("text").data(lab).join("text").attr("class", "label halo").attr("text-anchor", (q) => (q.venstre ? "end" : "start"))
    .attr("x", (q) => q.x + (q.venstre ? -9 : 9)).attr("y", (q) => q.y)
    .text((q) => q.p.l.navn).style("font-size", w < 420 ? "10px" : null).style("pointer-events", "none");
  g.append("circle").attr("r", 12).attr("fill", "transparent").style("cursor", "pointer")
    .on("pointerenter pointermove", (ev, p) => tip.show(`<div class="tt-title">${escapeHtml(p.l.navn)}</div>${ttRow("Effektiv terskel", `${fmt.dec1(p.x)} %`)}${ttRow(MAAL[k].navn, MAAL[k].f(p.y))}${ttRow("Valg i dagens system", `${p.l.iSystem.length} (fra ${p.l.perioder.at(-1).fra})`)}<div class="small muted">${escapeHtml(p.l.system.tekst)}</div>`, ev))
    .on("pointerleave", () => tip.hide())
    .on("click", (_, p) => { location.href = `../${p.l.url}`; });
}

// ---------- største parti ----------
function renderStorste() {
  const typer = Object.keys(TYPER).filter((t) => L.some((l) => l.rader.some((r) => r.type === t)));
  const seg = document.getElementById("typefilter-seg");
  if (!seg.childElementCount) {
    seg.innerHTML = `<button type="button" data-v="alle" aria-pressed="true">Alle</button>${typer.map((t) => `<button type="button" data-v="${t}" aria-pressed="false">${TYPER[t].kort}</button>`).join("")}`;
    bindSeg("typefilter", (v) => { state.typefilter = v; renderStorste(); });
  }
  const pts = L.flatMap((l) => l.rader.map((r) => ({ l, r }))).filter((p) => state.typefilter === "alle" || p.r.type === state.typefilter);
  const skapt = pts.filter((p) => p.r.skaptFlertall).length;
  const fl = pts.filter((p) => p.r.flertall).length;
  document.getElementById("storste-tekst").textContent = `Hvert punkt er ett valg. Vannrett akse er det største partiets andel av stemmene, loddrett akse andelen av setene. ${state.typefilter === "alle" ? "Av alle" : `Av de`} ${pts.length} valgene${state.typefilter === "alle" ? "" : ` med ${TYPER[state.typefilter].navn.toLowerCase()}`} fikk største parti flertall av setene i ${fl}, og i ${skapt} av dem hadde partiet under halvparten av stemmene.`;
  const el = document.getElementById("sc-storste");
  const w = widthOf(el);
  const h = Math.min(520, Math.max(300, w * 0.6));
  const mg = { l: 44, r: 14, t: 12, b: 36 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([10, 70]).range([mg.l, w - mg.r]);
  const y = d3.scaleLinear().domain([10, 80]).range([h - mg.b, mg.t]);
  svg.append("rect").attr("x", x(10)).attr("y", y(80)).attr("width", x(50) - x(10)).attr("height", y(50) - y(80)).attr("fill", cssVar("--warn")).attr("opacity", 0.08);
  svg.append("g").attr("class", "grid").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(7).tickSize(-(w - mg.l - mg.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(7).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - mg.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 6 : 12).tickFormat((d) => `${d} %`));
  svg.append("text").attr("class", "label").attr("x", w - mg.r).attr("y", h - 4).attr("text-anchor", "end").text("Andel av stemmene");
  svg.append("text").attr("class", "label").attr("x", x(10) + 6).attr("y", y(80) + 14).text("Skapt flertall");
  svg.append("line").attr("x1", x(10)).attr("x2", x(70)).attr("y1", y(10)).attr("y2", y(70)).attr("stroke", cssVar("--text-3"));
  svg.append("line").attr("x1", x(10)).attr("x2", x(70)).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  svg.append("line").attr("x1", x(50)).attr("x2", x(50)).attr("y1", y(10)).attr("y2", y(80)).attr("stroke", cssVar("--text-3")).attr("stroke-dasharray", "4 3");
  const cl = (v, d) => Math.max(d[0], Math.min(d[1], v));
  const dots = svg.append("g").selectAll("circle").data(pts).join("circle")
    .attr("cx", (p) => x(cl(p.r.storsteStemmer, [10, 70]))).attr("cy", (p) => y(cl(p.r.storsteSeter, [10, 80]))).attr("r", w < 520 ? 3 : 4)
    .attr("fill", (p) => typeFarge(p.r.type)).attr("opacity", 0.75).attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8)
    .style("cursor", "pointer")
    .on("pointerenter pointermove", (ev, p) => {
      dots.attr("opacity", (q) => (q.l === p.l ? 1 : 0.15));
      const r = p.r;
      tip.show(`<div class="tt-title">${escapeHtml(p.l.navn)} ${r.år}</div>${ttRow(`${swatchHtml(p.l.partier[r.storste]?.farge ?? "#999")}${escapeHtml(partiNavn(p.l, r.storste))}`, "")}${ttRow("Stemmer", fmt.pct(r.storsteStemmer))}${ttRow("Seter", fmt.pct(r.storsteSeter))}${ttRow("Bonus", `${fmt.pp(r.bonus)} poeng`)}${ttRow("System", TYPER[r.type].navn)}${r.skaptFlertall ? '<div class="small">Skapt flertall</div>' : ""}${r.feilVinner ? `<div class="small">${escapeHtml(partiNavn(p.l, r.mestStemmer))} fikk flest stemmer</div>` : ""}`, ev);
    })
    .on("pointerleave", () => { dots.attr("opacity", 0.75); tip.hide(); })
    .on("click", (_, p) => { location.href = `../${p.l.url}`; });

  const rows = [...L].map((l) => ({ l, n: l.rader.length, sk: l.rader.filter((r) => r.skaptFlertall), fv: l.rader.filter((r) => r.feilVinner) }))
    .sort((a, b) => b.sk.length / b.n - a.sk.length / a.n || b.fv.length - a.fv.length);
  const år = (rs) => (rs.length ? rs.map((r) => r.år).join(", ") : "–");
  document.getElementById("flertall-tabell").innerHTML = `<table class="data wrap-cells"><thead><tr><th>Land</th><th>Valg</th><th>Skapte flertall</th><th>Feil vinner</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${lenke(r.l)}</td><td>${r.n}</td><td><strong>${r.sk.length}</strong> <span class="muted small">${år(r.sk)}</span></td><td><strong>${r.fv.length}</strong> <span class="muted small">${år(r.fv)}</span></td></tr>`).join("")}</tbody></table>`;
}

// ---------- systemene ----------
function renderSystemer() {
  document.getElementById("system-liste").innerHTML = [...L].sort((a, b) => Object.keys(TYPER).indexOf(a.system.type) - Object.keys(TYPER).indexOf(b.system.type) || a.navn.localeCompare(b.navn, "nb")).map((l) => `
    <article class="card system-card">
      <div class="system-head"><h3>${lenke(l)}</h3>${badge(l.system.type)}</div>
      <p class="small">${escapeHtml(l.system.tekst)}</p>
      <dl class="small">
        <dt>Seter</dt><dd>${fmt.int(l.system.seter)}</dd>
        <dt>Valgkretser</dt><dd>${fmt.int(l.system.kretser)}</dd>
        <dt>Metode</dt><dd>${escapeHtml(l.system.metode)}</dd>
        <dt>Sperregrense</dt><dd>${l.system.sperregrense == null ? "ingen" : `${fmt.dec1(l.system.sperregrense).replace(/,0$/, "")} %`}</dd>
        <dt>Effektiv terskel</dt><dd>${fmt.dec1(l.system.effektivTerskel)} %</dd>
        <dt>Studien</dt><dd>${l.rader.length} valg, ${l.rader[0].år}–${l.siste.år}</dd>
      </dl>
      ${l.perioder.length > 1 ? `<ul class="perioder small">${l.perioder.map((p) => `<li>${badge(p.type)} <span class="nw">${p.fra === p.til ? p.fra : `${p.fra}–${p.til ?? ""}`}</span> ${escapeHtml(p.tekst)}</li>`).join("")}</ul>` : ""}
    </article>`).join("");
}

function renderSegs() {
  const btns = (cur) => Object.entries(MAAL).map(([k, m]) => `<button type="button" data-v="${k}" aria-pressed="${k === cur}">${m.navn.replace("Effektivt antall partier", "Partier").replace("Største partis setebonus", "Setebonus")}</button>`).join("");
  document.getElementById("maal-seg").innerHTML = btns(state.maal);
  document.getElementById("tidmaal-seg").innerHTML = btns(state.tidmaal);
  bindSeg("maal", (v) => { state.maal = v; renderRang(); });
  bindSeg("tidmaal", (v) => { state.tidmaal = v; renderTid(); });
  bindSeg("periode", (v) => { state.periode = v; renderRang(); });
  bindSeg("fra", (v) => { state.fra = Number(v); renderTid(); });
}

function renderAll() {
  renderKpis(); renderSvar(); renderTabell(); renderRang(); renderChips(); renderTid();
  scatterTerskel("sc-gallagher", "gallagher"); scatterTerskel("sc-enp", "enpSeter");
  renderStorste(); renderSystemer();
}

async function main() {
  const data = await fetch("data/sammenligning.json").then((r) => r.json());
  L = forbered(data);
  renderSegs();
  renderAll();
  let rw = window.innerWidth;
  window.addEventListener("resize", () => { if (window.innerWidth !== rw) { rw = window.innerWidth; renderAll(); } });
  document.addEventListener("themechange", renderAll);
}

main();
