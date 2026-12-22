// Kontrollerer at forsidekartet dekker hele verden og at alle studiene kan nås fra det.
// Kjør: node tests/forside.test.mjs
import { readFileSync, existsSync } from "node:fs";

const rot = new URL("../", import.meta.url);
const les = (f) => readFileSync(new URL(f, rot), "utf8");
const { studier } = JSON.parse(les("assets/data/studier.json"));
const topo = JSON.parse(les("assets/geo/verden.json"));
const js = les("assets/js/forside.js");
let fail = 0;
const check = (ok, msg) => { if (!ok) fail++; console.log(`${ok ? "OK  " : "FEIL"} ${msg}`); };

const geoms = topo.objects.land.geometries;
const ids = geoms.map((g) => g.id);
check(new Set(ids).size === ids.length && ids.length > 230, `${ids.length} land og områder, hvert med ett objekt`);
check(geoms.every((g) => g.properties.navn), "Alle har navn");
check(["010", "156", "356", "566", "710", "643"].every((id) => ids.includes(id)), "Alle verdensdelene er med");
check(js.includes("d3.geoEqualEarth()") && !/geoMercator|geoNaturalEarth/.test(js), "Kartet bruker Equal Earth");
const mangler = studier.filter((s) => !ids.includes(s.id) || !existsSync(new URL(`${s.url}index.html`, rot)));
check(!mangler.length, `Alle ${studier.length} studiene finnes på kartet og har en side${mangler.map((s) => ` ${s.navn}`)}`);

// Hver studie skal ha det meste av punktene i sin største del i minst ett av utsnittene.
const rammer = [...js.matchAll(/ramme: \[([^\]]+)\]/g)].map((m) => m[1].split(",").map(Number));
const { scale, translate } = topo.transform;
const ring = (arcs) => arcs.flatMap((i) => {
  let x = 0, y = 0;
  const p = topo.arcs[i < 0 ? ~i : i].map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  return i < 0 ? p.reverse() : p;
});
const areal = (r) => Math.abs(r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0));
const utenfor = studier.filter((s) => {
  const g = geoms.find((q) => q.id === s.id);
  if (!g) return true;
  const størst = (g.type === "Polygon" ? [g.arcs] : g.arcs).map((p) => ring(p[0])).sort((a, b) => areal(b) - areal(a))[0];
  return !rammer.some(([v, sør, o, n]) => størst.filter(([x, y]) => x >= v && x <= o && y >= sør && y <= n).length > størst.length * 0.7);
});
check(rammer.length === 5 && !utenfor.length, `Alle studiene kommer med i et utsnitt${utenfor.map((s) => ` ${s.navn}`)}`);
console.log(fail ? `\nFEIL: ${fail}` : "\nOK: alle kontroller bestått");
process.exit(fail ? 1 : 0);
