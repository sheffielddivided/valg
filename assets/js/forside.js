// Forside: klikkbart verdenskart i Equal Earth-projeksjonen, der land med studier er markert.
import { initTheme, tooltip, escapeHtml } from "./felles.js";

initTheme();

const WIDTH = 960;
const HEIGHT = 468;

// Utsnittene som kan velges, som [vest, sør, øst, nord].
const UTSNITT = [
  { id: "verden", navn: "Verden" },
  { id: "europa", navn: "Europa og Israel", ramme: [-12, 30, 38, 70] },
  { id: "nord-amerika", navn: "Nord-Amerika", ramme: [-165, 12, -55, 82] },
  { id: "sor-amerika", navn: "Sør-Amerika", ramme: [-85, -55, -34, 13] },
  { id: "afrika", navn: "Afrika", ramme: [-20, -36, 60, 38] },
  { id: "ost-asia", navn: "Øst-Asia", ramme: [112, 20, 147, 46] },
  { id: "oseania", navn: "Oseania", ramme: [112, -48, 179, -8] },
];

const tip = tooltip();

async function main() {
  const [world, { studier }] = await Promise.all([
    fetch("assets/geo/verden.json").then((r) => r.json()),
    fetch("assets/data/studier.json").then((r) => r.json()),
  ]);
  renderList(studier);
  renderMap(world, studier);
}

function renderList(studier) {
  const el = document.getElementById("studieliste");
  el.innerHTML = studier.map((s) => `
    <a class="study-card card" href="${s.url}">
      <h3>${escapeHtml(s.navn)}</h3>
      <div class="period">${escapeHtml(s.periode)}</div>
      <p>${escapeHtml(s.ingress)}</p>
      <div class="tags">${s.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>
    </a>`).join("");
}

function renderMap(world, studier) {
  const host = document.getElementById("kart");
  host.querySelector(".map-loading")?.remove();
  const byId = new Map(studier.map((s) => [s.id, s]));
  const countries = topojson.feature(world, world.objects.land).features;

  // Equal Earth er arealriktig: like store flater på kartet er like store i virkeligheten.
  // Kartet deles ved 169° vest, i Beringstredet, så Russland henger sammen.
  const projection = d3.geoEqualEarth().rotate([-11, 0]).fitExtent([[2, 2], [WIDTH - 2, HEIGHT - 2]], { type: "Sphere" });
  const path = d3.geoPath(projection);

  const svg = d3.select(host).append("svg")
    .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
    .attr("preserveAspectRatio", "xMidYMid meet");
  const g = svg.append("g").attr("class", "map-zoom");
  g.append("path").attr("class", "sphere").attr("d", path({ type: "Sphere" }));
  g.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));
  drawCountries(g.append("g"), countries, path, byId);

  // Navnene står utenfor gruppen som skaleres, så de har samme størrelse i alle utsnitt.
  const navn = countries.filter((d) => byId.has(d.id)).map((d) => ({ navn: byId.get(d.id).navn, ...storsteDel(d, path) }))
    .sort((a, b) => b.areal - a.areal);
  const labels = svg.append("g").selectAll("text").data(navn).join("text")
    .attr("class", "study-label").attr("text-anchor", "middle").attr("dy", ".35em").text((d) => d.navn);

  let valgt = UTSNITT[0];
  const plasser = () => {
    const [k, tx, ty] = transform(valgt, projection);
    // Skriften er 12 piksler på skjermen uansett hvor bredt kartet er.
    const px = Math.max(WIDTH / (host.clientWidth || WIDTH), HEIGHT / (host.clientHeight || HEIGHT));
    const brukt = [];
    labels.style("font-size", `${12 * px}px`).style("stroke-width", `${3 * px}px`).each(function (d) {
      const [x, y] = [d.x * k + tx, d.y * k + ty];
      const [b, h] = [this.getComputedTextLength() / 2 + 2 * px, 7 * px];
      // Et navn vises bare hvis det får plass i kartet og ikke dekker et navn på et større land.
      const plass = [0, 11, -11, 20].map((dy) => y + dy * px).find((yy) => x - b > 0 && x + b < WIDTH && yy - h > 0 && yy + h < HEIGHT
        && !brukt.some((o) => Math.abs(o.x - x) < o.b + b && Math.abs(o.y - yy) < o.h + h));
      if (plass !== undefined) brukt.push({ x, y: plass, b, h });
      d3.select(this).attr("x", x).attr("y", plass ?? y).attr("visibility", plass === undefined ? "hidden" : null);
    });
  };

  const knapper = d3.select("#kart-utsnitt").selectAll("button").data(UTSNITT).join("button")
    .attr("type", "button").text((d) => d.navn).on("click", (ev, d) => vis(d));
  function vis(u) {
    valgt = u;
    tip.hide();
    knapper.attr("aria-pressed", (d) => String(d === u));
    const [k, tx, ty] = transform(u, projection);
    g.style("transform", `translate(${tx}px, ${ty}px) scale(${k})`);
    plasser();
  }
  vis(valgt);
  new ResizeObserver(plasser).observe(host);
  document.fonts?.ready.then(plasser);
}

/** Skala og forskyvning som legger utsnittets ramme midt i kartet: [k, tx, ty]. */
function transform({ ramme }, projection) {
  if (!ramme) return [1, 0, 0];
  const [v, s, o, n] = ramme;
  const pts = d3.range(0, 1.01, 0.1).flatMap((t) => [[v + (o - v) * t, s], [v + (o - v) * t, n], [v, s + (n - s) * t], [o, s + (n - s) * t]]).map(projection);
  const [x0, x1] = d3.extent(pts, (p) => p[0]);
  const [y0, y1] = d3.extent(pts, (p) => p[1]);
  const k = Math.min(WIDTH / (x1 - x0), HEIGHT / (y1 - y0));
  return [k, WIDTH / 2 - (k * (x0 + x1)) / 2, HEIGHT / 2 - (k * (y0 + y1)) / 2];
}

function drawCountries(g, countries, path, byId) {
  g.selectAll("path.country")
    .data(countries)
    .join("path")
    .attr("d", path)
    .attr("class", (d) => (byId.has(d.id) ? "country study" : "country region"))
    .each(function (d) {
      const s = byId.get(d.id);
      if (!s) return;
      d3.select(this)
        .attr("tabindex", 0)
        .attr("role", "link")
        .attr("aria-label", `${s.navn}: åpne studien`)
        .on("click", () => { window.location.href = s.url; })
        .on("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); window.location.href = s.url; } });
    })
    .on("pointerenter pointermove", (ev, d) => {
      const s = byId.get(d.id);
      tip.show(`<div class="tt-title">${escapeHtml(s?.navn ?? d.properties.navn)}</div>${s
        ? `<div>${escapeHtml(s.periode)} · klikk for å åpne</div>`
        : '<div class="muted">Ingen studie ennå</div>'}`, ev);
    })
    .on("pointerleave", () => tip.hide());
}

/** Midtpunktet og arealet til den største delen av landet, så navnet havner på fastlandet og ikke i sjøen. */
function storsteDel(feature, path) {
  const polys = feature.geometry.type === "MultiPolygon" ? feature.geometry.coordinates : [feature.geometry.coordinates];
  const [areal, del] = d3.greatest(polys.map((p) => ({ type: "Polygon", coordinates: p })).map((p) => [path.area(p), p]), (d) => d[0]);
  const [x, y] = path.centroid(del);
  return { areal, x, y };
}

main().catch((err) => {
  console.error(err);
  document.getElementById("kart").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes. Bruk listen over studier under.</p>';
});
