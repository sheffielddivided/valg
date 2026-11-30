#!/usr/bin/env python3
"""Henter data for bundestagsvalg fra Die Bundeswahlleiterin (Datenlizenz Deutschland 2.0).

  * btw_ab49_datenbank_ergebnisse.csv  stemmer (første- og annenstemmer) og mandater per parti og
                                       delstat for alle valg 1949–2025
  * btw25_kerg2.csv                    resultater per valgkrets 2025 (299 kretser)
  * btwkr25_umrechnung_btw21.csv       2021-resultatene omregnet til valgkretsene fra 2025
  * btw25_wahlkreisnamen_utf8.csv      kretsnavn
  * btw25_geometrie_wahlkreise_vg250_shp_geo.zip  kretsgrenser (shapefile, WGS84)

Lagres i data/tyskland/raw/ med SHA-256 i kilder.json.
"""
import hashlib
import json
import pathlib
import urllib.request

B = "https://www.bundeswahlleiterin.de"
OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "tyskland" / "raw"
FILES = {
    "btw_ab49_datenbank_ergebnisse.csv": "/dam/jcr/24d8e745-920d-431a-893a-12805bc7ef40/btw_ab49_datenbank_ergebnisse.csv",
    "btw25_kerg2.csv": "/bundestagswahlen/2025/ergebnisse/opendata/btw25/csv/kerg2.csv",
    "btwkr25_umrechnung_btw21.csv": "/dam/jcr/201df610-802b-4121-9e6b-5d04504df5c8/btwkr25_umrechnung_btw21.csv",
    "btw25_wahlkreisnamen_utf8.csv": "/dam/jcr/17e066f6-a0af-42df-a5d2-365dc87769ab/btw25_wahlkreisnamen_utf8.csv",
    "btw25_geometrie_wahlkreise_vg250_shp_geo.zip": "/dam/jcr/a3b60aa9-8fa5-4223-9fb4-0a3a3cebd7d1/btw25_geometrie_wahlkreise_vg250_shp_geo.zip",
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, path in FILES.items():
        with urllib.request.urlopen(B + path, timeout=180) as r:
            body = r.read()
        (OUT / name).write_bytes(body)
        manifest[name] = {"url": B + path, "sha256": hashlib.sha256(body).hexdigest()}
        print(f"{name}: {len(body) // 1024} kB")
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
