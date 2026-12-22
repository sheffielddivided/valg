"""Lager kretsflatene til Mauritius av en png-utgave (1280 piksler bred) av Wikimedia-kartet for 2024. Kretsene på hovedøya har vært de samme siden 1967.

Kartet har ikke kretsnumre. Kretsene er gjenkjent på plasseringen, og kontrolleres mot fargen, som viser hvor stor andel av velgerne den fremste kandidaten fikk.
Tegningen strekkes til omrissene av de to øyene fra geoBoundaries, hver for seg.

Kjør: python3 scripts/mauritius/kretskart.py (krever numpy, scipy og pillow)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROT / "scripts/botswana"), str(ROT / "scripts")]
import sporing  # noqa: E402
from kretskart import georef  # noqa: E402

KART = ROT / "data/mauritius/raw/kart"
FRO = {1: (400, 572), 2: (504, 605), 3: (505, 508), 4: (560, 560), 5: (598, 400), 6: (733, 262), 7: (801, 440), 8: (629, 690), 9: (889, 600), 10: (889, 820), 11: (745, 1000), 12: (800, 1140), 13: (568, 1160), 14: (321, 920),
       15: (500, 790), 16: (453, 985), 17: (633, 890), 18: (440, 765), 19: (415, 712), 20: (371, 665), 21: (1000, 180)}
SKALA = 3

if __name__ == "__main__":
    a = Image.open(KART / "2024.png").convert("RGBA")
    h = Image.new("RGBA", a.size, "white")
    h.alpha_composite(a)
    b = np.asarray(h.convert("RGB")).copy()
    farge = {k: "#%02x%02x%02x" % tuple(b[y, x]) for k, (x, y) in FRO.items()}
    b[:520, :440] = 255  # tegnforklaringen
    M, los = sporing.navngitte(b, {k: [p] for k, p in FRO.items()}, 25)
    print("biter uten navn", [q for q in los if q[3]])
    H, W = b.shape[0] * SKALA, b.shape[1] * SKALA
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    G = np.array([0, *M])[sporing.forstorr(list(M.values()), [(yy + 0.5) / SKALA - 0.5, (xx + 0.5) / SKALA - 0.5], (H, W))]
    land = nd.binary_fill_holes(nd.binary_closing(G > 0, iterations=2 * SKALA))
    naer = nd.distance_transform_edt(G == 0, return_distances=False, return_indices=True)
    F = sporing.spor(np.where(land, G[tuple(naer)], 0), [None, *(str(k) for k in FRO)], tynn=1.5)

    g = json.loads((KART / "omriss.geojson").read_text())["features"][0]["geometry"]
    ringer = sorted((p[0] for p in g["coordinates"]), key=len, reverse=True)
    oy = {"hoved": next(r for r in ringer if r[0][0] < 60), "rod": next(r for r in ringer if r[0][0] > 60)}
    ut = {}
    for navn, r in oy.items():
        K = [(f["fyll"], f) for f in F if (f["fyll"] == "21") == (navn == "rod")]
        f = georef(K, [tuple(p) for p in r[::4 if navn == "hoved" else 2]])
        for k, q in K:
            ut[k] = [[[round(v, 5) for v in f(p)] for p in x + x[:1]] for x in q["ringer"] if len(x) > 3]
    (KART / "k.json").write_text(json.dumps(ut))
    print(len(ut), "kretser")
    D = json.loads((ROT / "land/mauritius/data/mauritius.json").read_text())["byDistrict"]["2024"]
    C = json.loads((ROT / "land/mauritius/data/kandidater.json").read_text())["kandidater"]["2024"]
    band = {}
    for k in ut:
        band.setdefault(farge[int(k)], []).append(round(100 * C[k][0][3] / D[k]["b"], 1))
    print("andel til den fremste per farge", {k: (min(v), max(v)) for k, v in band.items()})
