#!/usr/bin/env python3
"""Henter data for valg til Congreso de los Diputados.

  * josemam/MiCongreso (GPL-2.0): stemmer per liste i hver provins, blanke og ugyldige
    stemmer og folketall, 1989–2026. Hentet fra Innenriksdepartementets Infoelectoral
    (som blokkerer automatiske nedlastinger). 2026 er foreløpige tall fra valgnatten.
  * ParlGov (CC BY-SA): stemmeandeler og mandater på landsnivå 1977–2019, brukt for
    1977–1986 og som kontroll.
  * click_that_hood: provinsgrenser (GeoJSON).

Lagres i data/spania/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "spania" / "raw"
FILES = {
    "micongreso_data.json": "https://raw.githubusercontent.com/josemam/MiCongreso/master/data.json",
    "spain-provinces.geojson": "https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/spain-provinces.geojson",
}
PARLGOV = "https://www.parlgov.org/data/parlgov-development_csv-utf-8/view_election.csv"


def get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, url in FILES.items():
        body = get(url)
        (OUT / name).write_bytes(body)
        manifest[name] = {"url": url, "sha256": hashlib.sha256(body).hexdigest()}
        print(f"{name}: {len(body) // 1024} kB")
    raw = get(PARLGOV).decode("utf-8-sig")
    rows = [r for r in csv.DictReader(io.StringIO(raw)) if r["country_name_short"] == "ESP"]
    with open(OUT / "parlgov_esp.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    manifest["parlgov_esp.csv"] = {"url": PARLGOV, "rows": len(rows)}
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))
    print(f"ParlGov: {len(rows)} rader")


if __name__ == "__main__":
    main()
