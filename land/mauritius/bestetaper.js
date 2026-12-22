// «Beste taper» og kandidatene krets for krets. Leser data/kandidater.json: {kandidater: {år: {krets: [[navn, liste, samfunnsgruppe, stemmer, 0 | 1 valgt | 2 beste taper]]}}, samfunn: {år: {v: valgte, b: beste tapere, k: kandidater}}, folk}.
import { isDark, tooltip, fmt, escapeHtml, cssVar } from "../../assets/js/felles.js";
import { widthOf, svgIn, roundedBar, ttRow, swatchHtml } from "../../assets/js/figurer.js";

export const GRUPPER = { H: "Hinduer", G: "Den allmenne befolkningen", M: "Muslimer", S: "Sino-mauritiere" };
const KORT = { H: "Hinduer", G: "Allmenn", M: "Muslimer", S: "Sino-maur." };

/** Partifarger som er lysere i mørk modus. */
export const MORK = { MMM: "#a56cc4", PMSD: "#5b93d6", PTR: "#e0485f", FSM: "#3fa673", OPR: "#86ad3f", MR: "#3fa9b3" };

export async function startBesteTaper() {
  const [K, D] = await Promise.all(["data/kandidater.json", "data/mauritius.json"].map((f) => fetch(f).then((r) => r.json())));
  const tip = tooltip();
  const aar = Object.keys(K.kandidater);
  const state = { y: aar.at(-1), krets: "1" };
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const liste = (y, k) => D.elections.find((e) => e.id === y).lists.find((l) => l[0] === k);
  const farge = (y, k) => {
    const g = liste(y, k)?.[2] ?? "OTH";
    return (isDark() && MORK[g]) || D.parties[g].color;
  };
  const partinavn = (y, k) => (k === "IND" ? "Uavhengig" : liste(y, k)?.[1] ?? "Andre partier");
  const andel = (y, c, n) => (n / D.byDistrict[y][c].b) * 100;

  const host = document.querySelector('[data-picker="bl"]');
  host.innerHTML = aar.map((y) => `<button type="button" role="tab" data-year="${y}">${y}</button>`).join("");
  host.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) { state.y = b.dataset.year; tegn(); } });
  const valg = document.getElementById("kand-krets");
  valg.innerHTML = Object.entries(D.circles[state.y]).map(([k, n]) => `<option value="${k}">${k}. ${escapeHtml(n)}</option>`).join("");
  valg.addEventListener("change", () => { state.krets = valg.value; kandidater(); });

  function samfunn() {
    const el = document.getElementById("samfunn-chart");
    const { v, b } = K.samfunn[state.y];
    const F = sum(K.folk);
    const [V, B] = [sum(v), sum(v) + sum(b)];
    const rader = Object.keys(GRUPPER).map((g) => ({ g, stolper: [(K.folk[g] / F) * 100, ((v[g] || 0) / V) * 100, (((v[g] || 0) + (b[g] || 0)) / B) * 100], n: [null, v[g] || 0, (v[g] || 0) + (b[g] || 0)] }));
    const C = [cssVar("--text-3"), "#8fa9c4", cssVar("--accent")];
    const w = widthOf(el);
    const m = { l: 92, r: 76, t: 4, b: 24 };
    const [stolpe, rad] = [14, 58];
    const h = m.t + m.b + rader.length * rad;
    const svg = svgIn(el, w, h);
    const x = d3.scaleLinear().domain([0, 70]).range([m.l, w - m.r]);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).ticks(w < 420 ? 3 : 7).tickFormat((d) => `${d} %`)).call((q) => q.select(".domain").remove());
    const g = svg.append("g").selectAll("g").data(rader).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rad})`);
    g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 28).attr("text-anchor", "end").text((r) => KORT[r.g]);
    for (let i = 0; i < 3; i++) {
      g.append("path").attr("d", (r) => roundedBar(x(0), 2 + i * (stolpe + 2), x(r.stolper[i]) - x(0), stolpe)).attr("fill", C[i]);
      g.append("text").attr("class", "label tabular").attr("x", (r) => x(r.stolper[i]) + 5).attr("y", 13 + i * (stolpe + 2)).style("font-size", "11px").text((r) => `${fmt.dec1(r.stolper[i])} %${i ? ` (${r.n[i]})` : ""}`);
    }
    const uten = v.U ? ` ${v.U} av de valgte oppga ikke gruppe.` : "";
    document.getElementById("samfunn-legend").innerHTML = ["Befolkningen i 1972", "Valgt i kretsene", "Med beste tapere"].map((t, i) => `<span>${swatchHtml(C[i])}${t}</span>`).join("") + (uten ? `<span class="muted">${uten}</span>` : "");
  }

  function tapere() {
    const rader = Object.entries(K.kandidater[state.y]).flatMap(([c, l]) => l.filter((k) => k[4] === 2).map((k) => ({ c, k }))).sort((a, b) => andel(state.y, b.c, b.k[3]) - andel(state.y, a.c, a.k[3]));
    document.getElementById("tapere-table").innerHTML = `<table class="data"><thead><tr><th>Kandidat</th><th>Liste</th><th>Gruppe</th><th>Andel</th></tr></thead><tbody>${rader.map(({ c, k }) => `<tr><td style="white-space:normal">${escapeHtml(k[0])}<div class="small muted">${escapeHtml(D.circles[state.y][c])}</div></td><td>${swatchHtml(farge(state.y, k[1]))}${escapeHtml(D.parties[liste(state.y, k[1])?.[2] ?? "OTH"].short)}</td><td>${KORT[k[2]] ?? "–"}</td><td>${fmt.dec1(andel(state.y, c, k[3]))} %</td></tr>`).join("")}</tbody></table>`;
  }

  function kandidater() {
    const el = document.getElementById("kand-chart");
    const { y, krets: c } = state;
    const alle = K.kandidater[y][c];
    const note = document.getElementById("kand-note");
    if (alle[0][3] == null) {
      el.innerHTML = `<p>Valgt: ${alle.map((k) => escapeHtml(k[0])).join(", ")}</p>`;
      note.textContent = "Protokollen fra denne kretsen mangler hos valgmyndigheten, så stemmene per kandidat er ikke med.";
      return;
    }
    const vis = alle; // bygg_data.py har tatt med de ni med flest stemmer og beste tapere
    const w = widthOf(el);
    const m = { l: Math.min(210, w * 0.42), r: 74, t: 2, b: 2 };
    const rad = 28;
    const svg = svgIn(el, w, m.t + m.b + vis.length * rad);
    const x = d3.scaleLinear().domain([0, d3.max(vis, (k) => k[3])]).range([m.l, w - m.r]);
    const maks = Math.floor((m.l - 8) / 7);
    const g = svg.append("g").selectAll("g").data(vis).join("g").attr("transform", (_, i) => `translate(0,${m.t + i * rad})`)
      .on("pointerenter pointermove", (ev, k) => tip.show(`<div class="tt-title">${escapeHtml(k[0])}</div><div class="muted small">${escapeHtml(partinavn(y, k[1]))}</div>${ttRow("Gruppe", GRUPPER[k[2]] ?? "ikke oppgitt")}${ttRow("Stemmer", fmt.int(k[3]))}${ttRow("Andel av velgerne", fmt.pct(andel(y, c, k[3])))}${ttRow("", ["ikke valgt", "valgt", "sete som beste taper"][k[4]])}`, ev)).on("pointerleave", () => tip.hide());
    g.append("rect").attr("width", w).attr("height", rad).attr("fill", "transparent");
    g.append("text").attr("class", "label").attr("x", m.l - 8).attr("y", 18).attr("text-anchor", "end").style("font-weight", (k) => (k[4] ? 600 : 400)).text((k) => (k[0].length > maks ? `${k[0].slice(0, maks - 1)}…` : k[0]));
    g.append("path").attr("d", (k) => roundedBar(x(0), 6, Math.max(1, x(k[3]) - x(0)), 16)).attr("fill", (k) => farge(y, k[1])).attr("opacity", (k) => (k[4] ? 1 : 0.4));
    g.append("text").attr("class", "label tabular").attr("x", (k) => x(k[3]) + 6).attr("y", 18).text((k) => `${fmt.dec1(andel(y, c, k[3]))} %${k[4] === 2 ? " ★" : ""}`);
    note.textContent = `Prosentene er andelen av velgerne som stemte på kandidaten. Lyse stolper ble ikke valgt.${vis.some((k) => k[4] === 2) ? " ★ er sete som beste taper." : ""} Bare de ni med flest stemmer og eventuelle beste tapere er med.`;
  }

  function tegn() {
    host.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.year === state.y));
    const b = host.querySelector('[aria-selected="true"]');
    host.scrollLeft = b.offsetLeft - host.clientWidth / 2 + b.offsetWidth / 2;
    document.querySelectorAll(".bl-year").forEach((q) => { q.textContent = state.y; });
    samfunn();
    tapere();
    kandidater();
  }
  tegn();
  let t;
  let sist = window.innerWidth;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (window.innerWidth !== sist) { sist = window.innerWidth; tegn(); } }, 150); });
  document.addEventListener("themechange", tegn);
}
