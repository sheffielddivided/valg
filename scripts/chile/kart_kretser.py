"""Henter kretsgrensene (60 kretser til 2013, 28 fra 2017) ut av kartene i data/chile/raw/kart og skriver dem som GeoJSON for scripts/kart/bygg_chile_kart.mjs."""
import json

from les_kammer import RAW, kart_summer

for y, n in ((2013, 60), (2021, 28)):
    fs = [{"type": "Feature", "id": f"{'a' if n == 60 else 'b'}{d}", "properties": {}, "geometry": g} for d, (_, _, g) in sorted(kart_summer(y).items())]
    assert len(fs) == n
    (RAW / f"kart/kretser{n}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": fs}))
    print(n, "kretser")
