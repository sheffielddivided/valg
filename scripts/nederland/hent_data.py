#!/usr/bin/env python3
"""Henter data for valg til Tweede Kamer 1918–2025.

  * cbs/<tabell>_*.json   CBS StatLine (OData): «Verkiezingsuitslag en zetelverdeling Tweede Kamer» for hvert
                          valg 1918–2006, og 37278 «Verkiezingen; uitslagen Tweede Kamer, 1918–2006»
  * csv<år>.zip           Kiesraad via data.overheid.nl (CC0): stemmer per liste per kommune 2010–2025
                          (for 2023 og 2025 også seter, stemmeberettigede og oppmøte)
  * eml2017.zip           Kiesraad, EML-filer for 2017 (landstallene; CSV-filen for 2017 er ufullstendig)
  * kart/gemeente_<år>.topojson  cartomap/nl (CBS/PDOK), kommunegrenser for valgårene

Lagres i data/nederland/raw/ med SHA-256 i kilder.json.
"""
import hashlib
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "nederland" / "raw"
CBS = "https://opendata.cbs.nl/ODataApi/odata"
TABLES = ["37682", "37733", "37972", "37933", "37993", "37388", "37475", "37517", "37147", "37381", "37635", "03761", "37607",
          "37299", "37185", "37153", "37166", "37322", "37109", "37613", "37864", "37628", "60045", "70148NED", "71277NED", "37278"]
DO = "https://data.overheid.nl/sites/default/files/dataset"
FILES = {
    "csv2010.zip": f"{DO}/fbf2c39e-b3c8-40c1-b52a-ba5c6b26cf1a/resources/Verkiezingsuitslagen%20Tweede%20Kamer%202010%20%28CSV%20formaat%29.zip",
    "csv2012.zip": f"{DO}/31362154-3866-407d-97fd-96c9dc2639bc/resources/Verkiezingsuitslagen%20Tweede%20Kamer%202012%20%28CSV%20formaat%29.zip",
    "csv2017.zip": f"{DO}/5f636036-1634-4c7b-8ac9-8c0b4995ff4d/resources/Verkiezingsuitslagen%20Tweede%20Kamer%202017%20%28CSV%20formaat%29.zip",
    "eml2017.zip": f"{DO}/5f636036-1634-4c7b-8ac9-8c0b4995ff4d/resources/Dataset_TK2017.zip",
    "csv2021.zip": f"{DO}/39e9bad4-4667-453f-ba6a-4733a956f6f8/resources/Verkiezingsuitslagen%20Tweede%20Kamer%202021%20%28CSV%20formaat%29.zip",
    "csv2023.zip": f"{DO}/e3fe6e42-06ab-4559-a466-a32b04247f68/resources/Verkiezingsuitslag%20Tweede%20Kamer%202023%20%28CSV%20formaat%29.zip",
    "csv2025.zip": f"{DO}/a16f3352-c9ce-4831-a314-f989d442a258/resources/Verkiezingsuitslag%20Tweede%20Kamer%202025%20%28CSV%20Formaat%29.zip",
}
FILES.update({f"kart/gemeente_{y}.topojson": f"https://cartomap.github.io/nl/wgs84/gemeente_{y}.topojson" for y in (2010, 2012, 2021, 2023, 2025)})


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=300) as r:
                return r.read()
        except OSError as err:
            print(f"  nytt forsøk ({err})")
            time.sleep(3 + 3 * attempt)
    raise SystemExit(f"Klarte ikke å hente {url}")


def main():
    (OUT / "cbs").mkdir(parents=True, exist_ok=True)
    (OUT / "kart").mkdir(parents=True, exist_ok=True)
    manifest = {}
    for t in TABLES:
        for part in ("TypedDataSet", "DataProperties", "TableInfos", "Partij", "Partijen"):
            try:
                body = fetch(f"{CBS}/{t}/{part}?$format=json")
                json.loads(body)
            except (SystemExit, ValueError):
                continue  # dimensjonen heter enten Partij eller Partijen
            (OUT / "cbs" / f"{t}_{part}.json").write_bytes(body)
    for name, url in FILES.items():
        body = fetch(url)
        (OUT / name).write_bytes(body)
        manifest[name] = {"url": url, "sha256": hashlib.sha256(body).hexdigest()}
        print(f"{name}: {len(body) // 1024} kB")
    manifest["cbs/"] = {"url": CBS, "tables": TABLES}
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
