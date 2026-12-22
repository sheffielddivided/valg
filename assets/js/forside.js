// Forside: klikkbart kart over Europa, Nord-Amerika og Midtøsten, med Oseania og Øst-Asia i innfelt, der land med studier er markert.
import { initTheme, tooltip, escapeHtml } from "./felles.js";

initTheme();

// Land som hører til studieområdet (ISO 3166-1 numerisk, som i world-atlas), med norske navn.
const REGION = {
  // Europa
  "008": "Albania", "020": "Andorra", "040": "Østerrike", "056": "Belgia", "070": "Bosnia-Hercegovina",
  "100": "Bulgaria", "112": "Hviterussland", "191": "Kroatia", "196": "Kypros", "203": "Tsjekkia",
  "208": "Danmark", "233": "Estland", "234": "Færøyene", "246": "Finland", "248": "Åland", "250": "Frankrike",
  "276": "Tyskland", "300": "Hellas", "348": "Ungarn", "352": "Island", "372": "Irland", "380": "Italia",
  "428": "Latvia", "438": "Liechtenstein", "440": "Litauen", "442": "Luxembourg", "470": "Malta",
  "492": "Monaco", "498": "Moldova", "499": "Montenegro", "528": "Nederland", "578": "Norge",
  "616": "Polen", "620": "Portugal", "642": "Romania", "643": "Russland", "674": "San Marino",
  "688": "Serbia", "703": "Slovakia", "705": "Slovenia", "724": "Spania", "752": "Sverige",
  "756": "Sveits", "804": "Ukraina", "807": "Nord-Makedonia", "826": "Storbritannia", "336": "Vatikanstaten",
  "832": "Jersey", "831": "Guernsey", "833": "Man", "Kosovo": "Kosovo",
  // Nord-Amerika, Mellom-Amerika og Karibia
  "124": "Canada", "840": "USA", "484": "Mexico", "304": "Grønland", "060": "Bermuda",
  "666": "Saint-Pierre og Miquelon", "084": "Belize", "188": "Costa Rica", "222": "El Salvador",
  "320": "Guatemala", "340": "Honduras", "558": "Nicaragua", "591": "Panama", "192": "Cuba",
  "214": "Den dominikanske republikk", "332": "Haiti", "388": "Jamaica", "044": "Bahamas",
  "780": "Trinidad og Tobago", "052": "Barbados", "630": "Puerto Rico",
  // Midtøsten
  "376": "Israel",
  // Oseania (innfelt)
  "036": "Australia", "554": "New Zealand",
  // Øst-Asia (innfelt)
  "392": "Japan", "410": "Sør-Korea", "158": "Taiwan",
  // Sør-Amerika (innfelt)
  "032": "Argentina", "076": "Brasil", "152": "Chile", "170": "Colombia",
};

const tip = tooltip();

async function main() {
  const [world, { studier }, oseania, ostasia, soramerika] = await Promise.all([
    fetch("assets/geo/verden.json").then((r) => r.json()),
    fetch("assets/data/studier.json").then((r) => r.json()),
    fetch("assets/geo/oseania.json").then((r) => r.json()).catch(() => null),
    fetch("assets/geo/ostasia.json").then((r) => r.json()).catch(() => null),
    fetch("assets/geo/soramerika.json").then((r) => r.json()).catch(() => null),
  ]);
  renderList(studier);
  renderMap(world, studier, oseania, ostasia, soramerika);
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

function renderMap(world, studier, oseania, ostasia, soramerika) {
  const host = document.getElementById("kart");
  host.querySelector(".map-loading")?.remove();
  const byId = new Map(studier.map((s) => [s.id, s]));
  const countries = topojson.feature(world, world.objects.land).features;

  const width = 960;
  const height = 480;
  // Natural Earth sentrert over Atlanteren; utsnittet går fra Stillehavskysten til Svartehavet.
  const projection = d3.geoNaturalEarth1().rotate([45, 0]);
  const frame = { type: "MultiPoint", coordinates: [] };
  for (let lon = -128; lon <= 44; lon += 4) frame.coordinates.push([lon, 16], [lon, 71]);
  projection.fitExtent([[10, 10], [width - 10, height - 10]], frame);
  const path = d3.geoPath(projection);

  const svg = d3.select(host).append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet");

  svg.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));

  // Tett i Sentral-Europa: Tsjekkia merkes mot øst, Sveits litt lenger ned enn Frankrike.
  drawCountries(svg.append("g"), countries, projection, byId, { 203: [2, 8, "start"], 756: [-4, 12, "start"] });
  // Sør-Amerika i et innfelt øst for Karibia.
  if (soramerika) {
    const feats = topojson.feature(soramerika, soramerika.objects.land).features;
    const box = [[340, 330], [447, 468]];
    const pS = d3.geoMercator().fitExtent([[box[0][0] + 8, box[0][1] + 20], [box[1][0] - 8, box[1][1] - 6]], { type: "FeatureCollection", features: feats });
    const gs = svg.append("g").attr("class", "inset");
    gs.append("rect").attr("x", box[0][0]).attr("y", box[0][1]).attr("width", box[1][0] - box[0][0]).attr("height", box[1][1] - box[0][1]).attr("rx", 6).attr("class", "inset-frame");
    gs.append("text").attr("class", "inset-label").attr("x", box[0][0] + 8).attr("y", box[0][1] + 14).text("Sør-Amerika");
    drawCountries(gs, feats, pS, byId, { "032": [6, 10, "start"], 170: [-18, 0, "start"] });
  }
  // Oseania i et innfelt i Atlanterhavet mellom Karibia og Afrika.
  if (oseania) {
    const feats = topojson.feature(oseania, oseania.objects.land).features;
    const box = [[455, 330], [635, 468]];
    const pO = d3.geoMercator().fitExtent([[box[0][0] + 8, box[0][1] + 20], [box[1][0] - 8, box[1][1] - 8]], { type: "FeatureCollection", features: feats });
    const gi = svg.append("g").attr("class", "inset");
    gi.append("rect").attr("x", box[0][0]).attr("y", box[0][1]).attr("width", box[1][0] - box[0][0]).attr("height", box[1][1] - box[0][1]).attr("rx", 6).attr("class", "inset-frame");
    gi.append("text").attr("class", "inset-label").attr("x", box[0][0] + 8).attr("y", box[0][1] + 14).text("Oseania");
    drawCountries(gi, feats, pO, byId);
  }
  // Øst-Asia i et innfelt ved siden av Oseania. Nabolandene er klippet til utsnittet.
  if (ostasia) {
    const feats = topojson.feature(ostasia, ostasia.objects.land).features;
    const box = [[645, 330], [825, 468]];
    const focus = { type: "FeatureCollection", features: feats.filter((f) => ["392", "410", "158"].includes(String(f.id))) };
    const pA = d3.geoMercator().fitExtent([[box[0][0] + 8, box[0][1] + 20], [box[1][0] - 8, box[1][1] - 8]], focus);
    const ga = svg.append("g").attr("class", "inset");
    const clip = "ostasia-clip";
    ga.append("clipPath").attr("id", clip).append("rect").attr("x", box[0][0]).attr("y", box[0][1]).attr("width", box[1][0] - box[0][0]).attr("height", box[1][1] - box[0][1]).attr("rx", 6);
    ga.append("rect").attr("x", box[0][0]).attr("y", box[0][1]).attr("width", box[1][0] - box[0][0]).attr("height", box[1][1] - box[0][1]).attr("rx", 6).attr("class", "inset-frame");
    // Korea og Japan ligger tett: Sør-Korea merkes til venstre, Japan og Taiwan til høyre.
    const place = { 410: [-8, 0, "end"], 392: [10, 14, "start"], 158: [8, 0, "start"] };
    drawCountries(ga.append("g").attr("clip-path", `url(#${clip})`), feats, pA, byId, place);
    ga.append("text").attr("class", "inset-label").attr("x", box[0][0] + 8).attr("y", box[0][1] + 14).text("Øst-Asia");
  }
}

function drawCountries(g, countries, projection, byId, place = {}) {
  const path = d3.geoPath(projection);
  g.selectAll("path.country")
    .data(countries)
    .join("path")
    .attr("d", path)
    .attr("class", (d) => {
      const id = String(d.id);
      if (byId.has(id)) return "country study";
      return REGION[id] ? "country region" : "country context";
    })
    .each(function (d) {
      const s = byId.get(String(d.id));
      if (!s) return;
      d3.select(this)
        .attr("tabindex", 0)
        .attr("role", "link")
        .attr("aria-label", `${s.navn}: åpne studien`)
        .on("click", () => { window.location.href = s.url; })
        .on("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); window.location.href = s.url; } });
    })
    .on("pointerenter pointermove", (ev, d) => {
      const id = String(d.id);
      const s = byId.get(id);
      const name = s?.navn ?? REGION[id];
      if (!name) return tip.hide();
      tip.show(`<div class="tt-title">${escapeHtml(name)}</div>${s
        ? `<div>${escapeHtml(s.periode)} · klikk for å åpne</div>`
        : '<div class="muted">Ingen studie ennå</div>'}`, ev);
    })
    .on("pointerleave", () => tip.hide());

  // Navnelapp på land med studier.
  g.selectAll("text.study-label")
    // Ett navn per land: har landet flere deler (som Australia i oseania.json), brukes den største.
    .data(countries.filter((d) => byId.has(String(d.id)) && !countries.some((o) => o !== d && String(o.id) === String(d.id) && d3.geoArea(o) > d3.geoArea(d))))
    .join("text")
    .attr("class", "study-label")
    .attr("x", (d) => (place[d.id] ? projection(d3.geoCentroid(d))[0] + place[d.id][0] : labelPoint(d, projection)[0]))
    .attr("y", (d) => (place[d.id] ? projection(d3.geoCentroid(d))[1] + place[d.id][1] : labelPoint(d, projection)[1]))
    .attr("text-anchor", (d) => place[d.id]?.[2] ?? "middle")
    .text((d) => byId.get(String(d.id)).navn);
}

// Norges geometriske tyngdepunkt havner i sjøen pga. Svalbard; bruk fastlandets største polygon.
function labelPoint(feature, projection) {
  const polys = feature.geometry.type === "MultiPolygon" ? feature.geometry.coordinates : [feature.geometry.coordinates];
  const largest = polys
    .map((p) => ({ type: "Polygon", coordinates: p }))
    .sort((a, b) => d3.geoArea(b) - d3.geoArea(a))[0];
  const [x, y] = projection(d3.geoCentroid(largest));
  return [x - 18, y + 4];
}

main().catch((err) => {
  console.error(err);
  document.getElementById("kart").innerHTML = '<p class="muted" style="padding:16px">Kartet kunne ikke lastes. Bruk listen over studier under.</p>';
});
