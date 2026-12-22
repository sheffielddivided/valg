// Regimehistorien og presidentvalgene i studiene av Argentina, Chile, Brasil, Colombia, Botswana og Mauritius: tidslinje med V-Dems indeks, periodekort, kupptabell,
// blanke stemmer og presidentvalg med kart. startHistorie(cfg) tar:
//   PERIODER, KUPP, VILKAAR (fra land/<land>/perioder.js),
//   fra (første år i tidslinjen), valg (id på valget som vises først),
//   blank: {fra, maks, baand?: {fra, til, tekst, kort}, hopp?: {id: navn på typen}},
//   president: false når landet ikke har presidentvalg (da brukes data/historie.json, med {vdem}), markor? (navn på de stiplede linjene i tidslinjen i stedet for «Kupp»),
//   kfarge?(e, c) (egen farge på en kandidat), mangler?(e) → {tip, tegn} (områder uten tall), utenKart?(e) → tekst når valget ikke har tall per område,
//   områder (flertall, til kartets beskrivelse), etikett? (bredden på kandidatnavnene),
//   typenavn? ({militær: "…"}, eget navn på en periodetype), kupphode? ({avsatt, valg}, egne overskrifter i kupptabellen).
import { isDark, tooltip, fmt, escapeHtml, cssVar } from "./felles.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml, bindSeg, kpi } from "./figurer.js";

// type: "militær" (makten tatt ved kupp, ingen nasjonalt valgt regjering), "begrenset" (valg, men med svindel, forbud eller ulike vilkår), "demokrati".
export const TYPER = {
  militær: { navn: "Militærstyre", farge: "#b3473a", mork: "#d9695a" },
  begrenset: { navn: "Valg uten like vilkår", farge: "#d6a24a", mork: "#c9963f" },
  demokrati: { navn: "Konkurranse om makten", farge: "#5a9a68", mork: "#6bb07a" },
};
/** Lengden på en periode i år. */
export const varighet = (p) => (new Date(p.til) - new Date(p.fra)) / (365.25 * 864e5);

let cfg;
let tip;
const typenavn = (t) => cfg.typenavn?.[t] ?? TYPER[t].navn;
const farge = (t) => (isDark() ? TYPER[t].mork : TYPER[t].farge);
const MND = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
export const dato = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d}. ${MND[m - 1]} ${y}`; };
const aar = (s) => { const d = new Date(s); const y = d.getUTCFullYear(); return y + (d - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)); };
const spenn = (p) => p.fra.slice(0, 4) === p.til.slice(0, 4) ? p.fra.slice(0, 4) : `${p.fra.slice(0, 4)}–${p.til > "2025-12-31" ? "" : p.til.slice(0, 4)}`;
const tid = (fra, til) => {
  const n = Math.round((new Date(til) - new Date(fra)) / (30.4375 * 864e5));
  const y = Math.floor(n / 12); const m = n % 12;
  return [y ? `${y} år` : "", m ? `${m} md.` : ""].filter(Boolean).join(" ");
};

let P;
let topo;
const state = { fra: 1910, valg: null, runde: 1 };

// ---------- tidslinjen ----------
function tidslinje() {
  const el = document.getElementById("regime-chart");
  const w = widthOf(el);
  const h = 330;
  const m = { l: 40, r: 14, t: 44, b: 26 };
  const x = d3.scaleLinear().domain([state.fra, 2026]).range([m.l, w - m.r]);
  // Hvert årstall over grafen får den nederste raden med plass.
  const sist = [];
  const kupp = cfg.KUPP.map((c) => { const cx = x(aar(c.dato)); const rad = [0, 1, 2].find((i) => cx - (sist[i] ?? -99) >= 29) ?? 0; sist[rad] = cx; return { ...c, cx, rad }; });
  if (sist.length > 2) m.t += 14;
  const svg = svgIn(el, w, h);
  const y = d3.scaleLinear().domain([0, 1]).range([h - m.b, m.t]);
  const per = cfg.PERIODER.filter((p) => aar(p.til) > state.fra).map((p) => ({ ...p, a: Math.max(state.fra, aar(p.fra)), b: Math.min(2026, aar(p.til)) }));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => fmt.dec1(d))).call((g) => g.select(".domain").remove());
  const band = svg.append("g").selectAll("rect").data(per).join("rect").attr("class", "regime-band").attr("x", (p) => x(p.a)).attr("width", (p) => Math.max(1, x(p.b) - x(p.a))).attr("y", m.t).attr("height", h - m.t - m.b)
    .attr("fill", (p) => farge(p.type)).attr("opacity", 0.34);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 5 : 10).tickFormat(d3.format("d")));
  const v = P.vdem.filter((d) => d[0] >= state.fra);
  svg.append("path").attr("d", d3.line().x((d) => x(d[0] + 0.5)).y((d) => y(d[1]))(v)).attr("fill", "none").attr("stroke", cssVar("--text")).attr("stroke-width", 2).attr("stroke-linejoin", "round");
  const k = svg.append("g");
  for (const { cx, rad, dato: d } of kupp) {
    k.append("line").attr("x1", cx).attr("x2", cx).attr("y1", m.t - 8 - rad * 14).attr("y2", h - m.b).attr("stroke", cfg.markor ? cssVar("--text-2") : farge("militær")).attr("stroke-width", 1.2).attr("stroke-dasharray", "3 2");
    k.append("text").attr("class", "label").attr("x", cx).attr("y", m.t - 12 - rad * 14).attr("text-anchor", "middle").style("font-size", "10.5px").text(d.slice(0, 4));
  }
  k.append("text").attr("class", "label muted").attr("x", 0).attr("y", m.t - 12).style("font-size", "10.5px").text(cfg.markor ?? "Kupp");
  const hl = svg.append("line").attr("class", "hover-line").attr("y1", m.t).attr("y2", h - m.b).style("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).attr("fill", "transparent").style("cursor", "pointer")
    .on("pointermove", (ev) => {
      const yr = Math.max(state.fra, Math.min(2025.99, x.invert(d3.pointer(ev)[0])));
      const p = per.find((q) => yr >= q.a && yr < q.b);
      const d = v.find((q) => q[0] === Math.floor(yr));
      hl.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 1);
      band.attr("opacity", (q) => (q === p ? 0.6 : 0.34));
      tip.show(`<div class="tt-title">${Math.floor(yr)}</div>${p ? `<div>${swatchHtml(farge(p.type))}${escapeHtml(p.navn)}</div><div class="muted small">${typenavn(p.type)} · ${escapeHtml(p.ledere)}</div>` : ""}${d ? ttRow("Valgdemokrati (V-Dem)", fmt.dec2(d[1])) : ""}`, ev);
    })
    .on("pointerleave", () => { hl.style("opacity", 0); band.attr("opacity", 0.34); tip.hide(); })
    .on("click", (ev) => { const yr = x.invert(d3.pointer(ev)[0]); const p = per.find((q) => yr >= q.a && yr < q.b); if (p) document.getElementById(`p-${p.id}`).scrollIntoView({ behavior: "smooth", block: "center" }); });
  document.getElementById("regime-legend").innerHTML = Object.keys(TYPER).map((t) => `<span>${swatchHtml(farge(t))}${typenavn(t)}</span>`).join("") + `<span><i class="linje"></i>V-Dems indeks for valgdemokrati</span>`;
}

function kort() {
  const snitt = (p) => { const r = P.vdem.filter((d) => d[0] + 0.5 >= aar(p.fra) && d[0] + 0.5 < aar(p.til)); return r.length ? d3.mean(r, (d) => d[1]) : P.vdem.find((d) => d[0] === Math.floor((aar(p.fra) + aar(p.til)) / 2))[1]; };
  document.getElementById("regime-cards").innerHTML = cfg.PERIODER.map((p) => `<article class="card regime-card" id="p-${p.id}" style="--rf:${farge(p.type)}">
    <header><span class="regime-type">${typenavn(p.type)}</span><h3>${escapeHtml(p.navn)}</h3><p class="small muted">${spenn(p)} · ${fmt.dec1(varighet(p))} år · V-Dem ${fmt.dec2(snitt(p))} i snitt</p><p class="small">${escapeHtml(p.ledere)}</p></header>
    <div>${p.tekst.map((t) => `<p>${escapeHtml(t)}</p>`).join("")}</div></article>`).join("");
  const kt = document.getElementById("kupp-table");
  if (kt) kt.innerHTML = `<table class="data kupp"><thead><tr><th>Kupp</th><th>${cfg.kupphode?.avsatt ?? "Avsatt president"}</th><th>Nye ledere</th><th>Kongressen</th><th>Partiene</th><th>${cfg.kupphode?.valg ?? "Til neste presidentvalg"}</th></tr></thead><tbody>${cfg.KUPP.map((k) => `<tr><td>${dato(k.dato)}</td><td>${escapeHtml(k.avsatt)}</td><td>${escapeHtml(k.leder)}</td><td>${escapeHtml(k.kongress)}</td><td>${escapeHtml(k.partier)}</td><td>${tid(k.dato, k.valg)}</td></tr>`).join("")}</tbody></table>`;
}

// ---------- blanke og ugyldige stemmer ----------
const TNAVN_ALLE = { president: "Presidentvalg", deputert: "Kongressvalg", grunnlov: "Grunnlovgivende forsamling" };
function blanke() {
  const TNAVN = Object.fromEntries(Object.entries(TNAVN_ALLE).filter(([t]) => P.blank.some((d) => d.t === t)));
  const el = document.getElementById("blank-chart");
  const w = widthOf(el);
  const h = 260;
  const m = { l: 40, r: 14, t: 26, b: 26 };
  const svg = svgIn(el, w, h);
  const x = d3.scaleLinear().domain([cfg.blank.fra, 2027]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, cfg.blank.maks]).range([h - m.b, m.t]);
  const C = { president: cssVar("--accent"), deputert: "#8fa9c4", grunnlov: "#b3473a" };
  const bd = cfg.blank.baand;
  if (bd) {
    const [a, b] = [x(aar(bd.fra)), x(aar(bd.til))];
    svg.append("rect").attr("x", a).attr("width", b - a).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", farge("begrenset")).attr("opacity", 0.2);
    svg.append("text").attr("class", "label").attr("x", (a + b) / 2).attr("y", m.t - 8).attr("text-anchor", "middle").text(w < 520 ? bd.kort : bd.tekst);
  }
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d} %`)).call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 520 ? 5 : 10).tickFormat(d3.format("d")));
  const g = svg.append("g").selectAll("g").data(P.blank).join("g").attr("transform", (d) => `translate(${x(aar(d.date)) + (d.t === "president" && P.blank.some((q) => q !== d && q.date === d.date) ? -2 : 0)},0)`);
  g.append("line").attr("y1", y(0)).attr("y2", (d) => y(d.b)).attr("stroke", (d) => C[d.t]).attr("stroke-width", 2);
  g.append("circle").attr("cy", (d) => y(d.b)).attr("r", 4).attr("fill", (d) => C[d.t]).attr("stroke", cssVar("--surface")).attr("stroke-width", 1.2);
  g.append("rect").attr("x", -5).attr("width", 10).attr("y", m.t).attr("height", h - m.t - m.b).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, d) => tip.show(`<div class="tt-title">${TNAVN[d.t]} ${d.date.slice(0, 4)}</div>${ttRow("Blanke og ugyldige", fmt.pct(d.b))}`, ev)).on("pointerleave", () => tip.hide());
  document.getElementById("blank-legend").innerHTML = Object.keys(TNAVN).map((t) => `<span>${swatchHtml(C[t])}${TNAVN[t]}</span>`).join("");
}

// ---------- presidentvalgene ----------
const valget = () => P.elections.find((e) => e.id === state.valg);
// Mørke partifarger gjøres lysere i mørk modus, ellers forsvinner de mot bakgrunnen.
const kfarge = (e, c) => {
  const f = cfg.kfarge?.(e, c) ?? P.parties[c.p].color;
  if (!isDark()) return f;
  const l = d3.hcl(f);
  l.l = Math.max(l.l, 58);
  return l.formatHex();
};
const NOEYTRAL = () => (isDark() ? "#2c2e33" : "#eeece6");

function president() {
  const e = valget();
  if (!e.r2) state.runde = 1;
  document.querySelectorAll('[data-picker="president"] button').forEach((b) => b.setAttribute("aria-selected", b.dataset.year === e.id));
  const host = document.querySelector('[data-picker="president"]');
  const b = host.querySelector('[aria-selected="true"]');
  host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
  const seg = document.getElementById("runde-seg");
  seg.hidden = !e.r2;
  seg.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", +q.dataset.v === state.runde));
  const to = state.runde === 2;
  const [type, tekst] = cfg.VILKAAR[e.id];
  document.getElementById("pres-note").innerHTML = `<span class="regime-type" style="--rf:${farge(type)}">${type === "demokrati" ? "Åpent valg" : "Uten like vilkår"}</span> ${escapeHtml(`${dato(e.date)}. ${tekst}`)}`;
  const N = to ? e.r2 : e;
  const kand = to ? e.cands.filter((c) => c.v2).sort((p, q) => q.v2 - p.v2) : e.cands;
  const st = (c) => (to ? c.v2 : c.v);
  document.getElementById("pres-kpis").innerHTML = [
    kpi(`Størst: ${escapeHtml(kand[0].n)}`, `${fmt.dec1((st(kand[0]) / N.valid) * 100)} %`, kand[0].e ? `${kand[0].e} av ${e.electors} valgmenn` : "av de gyldige stemmene"),
    kand.length < 2 ? kpi("Avstand til nummer to", "–", "ingen motkandidat") : kpi("Avstand til nummer to", `${fmt.dec1(((st(kand[0]) - st(kand[1])) / N.valid) * 100)} pp`, `${escapeHtml(kand[1].n)} fikk ${fmt.dec1((st(kand[1]) / N.valid) * 100)} %`),
    kpi("Valgdeltakelse", N.turnout ? `${fmt.dec1(N.turnout)} %` : "–", N.electorate ? `${fmt.int(N.electorate)} i manntallet` : N.turnout ? "av manntallet" : "manntallet er ikke kjent"),
    N.blank + N.invalid === 0 ? kpi("Blanke og ugyldige", "–", "ikke oppgitt i kilden") : kpi("Blanke og ugyldige", `${fmt.dec1(((N.blank + N.invalid) / (N.valid + N.blank + N.invalid)) * 100)} %`, `${fmt.int(N.blank + N.invalid)} stemmer`),
  ].join("");
  const rows = [...kand.map((c) => ({ n: c.n, l: c.l, p: P.parties[c.p].name, v: st(c), e: c.e, f: kfarge(e, c) }))];
  if (!to && e.other / e.valid > 0.0005) rows.push({ n: "Andre", l: "Andre kandidater og lister", p: "", v: e.other, f: P.parties.OTH.color });
  const el = document.getElementById("pres-bars");
  const w = widthOf(el);
  const rowH = 38;
  const m = { l: cfg.etikett ?? 104, r: e.electors ? 116 : 62 };
  const svg = svgIn(el, w, rows.length * rowH + 4);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.v / N.valid)]).range([m.l, w - m.r]);
  const g = svg.selectAll("g").data(rows).join("g").attr("transform", (_, i) => `translate(0,${i * rowH})`);
  g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 17).attr("text-anchor", "end").text((r) => r.n);
  g.append("path").attr("d", (r) => roundedBar(x(0), 5, x(r.v / N.valid) - x(0), 15)).attr("fill", (r) => r.f);
  g.append("text").attr("class", "label tabular").attr("x", (r) => x(r.v / N.valid) + 6).attr("y", 17).text((r) => `${fmt.dec1((r.v / N.valid) * 100)} %${r.e ? ` · ${r.e} vm.` : ""}`);
  g.append("text").attr("class", "label muted").attr("x", m.l).attr("y", 32).style("font-size", "10.5px").text((r) => r.l);
  g.append("rect").attr("width", w).attr("height", rowH).attr("fill", "transparent")
    .on("pointerenter pointermove", (ev, r) => tip.show(`<div class="tt-title">${swatchHtml(r.f)}${escapeHtml(r.n)}</div><div class="muted small">${escapeHtml(r.p || r.l)}</div>${ttRow("Stemmer", fmt.int(r.v))}${r.e ? ttRow("Valgmenn", r.e) : ""}`, ev)).on("pointerleave", () => tip.hide());
  presKart(e, to);
}

function presKart(e, to) {
  const host = document.getElementById("pres-map");
  if (!topo) return;
  host.innerHTML = "";
  const data = to ? e.prov2 : e.prov;
  const tom = !data || !Object.keys(data).length;
  host.classList.toggle("tomt", tom);
  if (tom) {
    host.innerHTML = `<p class="muted small">${escapeHtml(cfg.utenKart?.(e) ?? "Kilden har bare tall for hele landet.")}</p>`;
    document.getElementById("pres-map-legend").innerHTML = "";
    return;
  }
  const rect = host.getBoundingClientRect();
  const w = Math.round(rect.width) || 340;
  const h = Math.round(rect.height) || 500;
  const fc = topojson.feature(topo, topo.objects[e.inndeling ?? "k"]);
  const proj = d3.geoMercator().fitExtent([[6, 6], [w - 6, h - 6]], fc);
  const path = d3.geoPath(proj);
  const mang = cfg.mangler?.(e) ?? { tip: "Kilden har ikke tall herfra", tegn: "ingen tall" };
  const byK = Object.fromEntries(e.cands.map((c) => [c.k, c]));
  const vinner = (id) => { const v = data[id]; if (!v) return null; const t = Object.entries(v).filter(([k]) => k !== "andre").sort((a, b) => b[1] - a[1]); return { k: t[0][0], t, sum: d3.sum(Object.values(v)) }; };
  const antall = {};
  const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img").attr("aria-label", `Kart over ${cfg.områder ?? "provinsene"} med største presidentkandidat`);
  svg.selectAll("path").data(fc.features).join("path").attr("d", path).attr("class", "kommune").attr("stroke", cssVar("--surface")).attr("stroke-width", 0.8)
    .attr("fill", (f) => { const q = vinner(f.id); if (!q) return NOEYTRAL(); antall[q.k] = (antall[q.k] || 0) + 1; return d3.interpolateRgb(NOEYTRAL(), kfarge(e, byK[q.k]))(Math.max(0.35, Math.min(1, q.t[0][1] / q.sum / 0.6))); })
    .on("pointerenter pointermove", (ev, f) => {
      const q = vinner(f.id);
      tip.show(`<div class="tt-title">${escapeHtml(f.properties.n)}</div>${q ? q.t.slice(0, 4).map(([k, n]) => ttRow(`${swatchHtml(kfarge(e, byK[k]))}${escapeHtml(byK[k].n)}`, fmt.pct((n / q.sum) * 100))).join("") : mang.tip}`, ev);
    }).on("pointerleave", () => tip.hide());
  for (const [lon, lat, t, bare] of topo.tekster ?? []) {
    if (bare) continue;
    const [tx, ty] = proj([lon, lat]);
    svg.append("text").attr("class", "label muted").attr("x", tx).attr("y", ty).attr("text-anchor", "middle").style("font-size", "10.5px").text(t);
  }
  const mangler = fc.features.some((f) => !data[f.id]);
  document.getElementById("pres-map-legend").innerHTML = e.cands.filter((c) => antall[c.k]).sort((a, b) => antall[b.k] - antall[a.k]).map((c) => `<span>${swatchHtml(kfarge(e, c))}${escapeHtml(c.n)} (${antall[c.k]})</span>`).join("") + (mangler ? `<span>${swatchHtml(NOEYTRAL())}${mang.tegn}</span>` : "");
}

function alt() {
  tidslinje();
  kort();
  if (cfg.president === false) return;
  blanke();
  president();
}

export async function startHistorie(oppsett) {
  tip = tooltip();
  cfg = oppsett;
  state.fra = cfg.fra ?? 1910;
  state.valg = cfg.valg;
  P = await fetch(cfg.president === false ? "data/historie.json" : "data/president.json").then((r) => r.json());
  bindSeg("tidsrom", (v) => { state.fra = +v; tidslinje(); });
  if (cfg.president === false) return tegn();
  topo = await fetch("data/kart.json").then((r) => r.json()).catch(() => null);
  const host = document.querySelector('[data-picker="president"]');
  host.innerHTML = P.elections.map((e) => `<button type="button" role="tab" data-year="${e.id}">${e.label}</button>`).join("");
  host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) { state.valg = b.dataset.year; state.runde = 1; president(); } });
  bindSeg("runde", (v) => { state.runde = +v; president(); });
  tegn();
}

function tegn() {
  alt();
  let t;
  let sist = window.innerWidth;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (window.innerWidth !== sist) { sist = window.innerWidth; alt(); } }, 150); });
  document.addEventListener("themechange", alt);
}
