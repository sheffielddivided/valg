#!/usr/bin/env python3
"""Henter data for føderale valg i Canada.

  * winer_1867_2015.xlsx   Winer og Ferris m.fl., «Data Set on Federal Elections, With
                           Superconstituencies, Canada 1867–2015» (Borealis, doi:10.5683/SP2/1N4Y1G, CC0)
  * ec{år}_t11.csv/_t12.csv Elections Canada, offisielle resultater per krets 2015, 2019, 2021 og 2025
  * transp2021_343.csv     Elections Canada: 2021-resultatene omregnet til 2023-inndelingen (343 kretser)
  * fed2025_shp.zip        Elections Canada: kretsgrenser 2023-inndelingen (shapefile, Lambert)
  * countries-10m.json     Natural Earth via world-atlas 2.0.2 (landkontur til å klippe kretsene mot kysten)

Lagres i data/canada/raw/ med SHA-256 i kilder.json.
"""
import hashlib
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "canada" / "raw"
EC = "https://www.elections.ca/res/rep/off"
OC = "https://open.canada.ca/data/dataset"
FILES = {
    "winer_1867_2015.xlsx": "https://borealisdata.ca/api/access/datafile/86556",
    "winer_doc.docx": "https://borealisdata.ca/api/access/datafile/87039",
    "ec2015_t11.csv": f"{EC}/ovr2015app/41/data_donnees/table_tableau11.csv",
    "ec2015_t12.csv": f"{EC}/ovr2015app/41/data_donnees/table_tableau12.csv",
    "ec2019_t11.csv": f"{OC}/199e5070-2fd5-49d3-aa21-aece08964d18/resource/fce53469-baac-4e35-adcb-8cf9883aff0c/download/table_tableau11.csv",
    "ec2019_t12.csv": f"{OC}/199e5070-2fd5-49d3-aa21-aece08964d18/resource/23253a8d-88d7-4710-8945-10ec896e5a11/download/table_tableau12.csv",
    "ec2021_t11.csv": f"{OC}/065439a9-c194-4259-9c95-245a852be4a1/resource/d9ff2144-4591-4ef5-b313-be5012eca3be/download/table_tableau11.csv",
    "ec2021_t12.csv": f"{OC}/065439a9-c194-4259-9c95-245a852be4a1/resource/8d6380a6-c1a3-4a19-b2ca-df0228ab4ddd/download/table_tableau12.csv",
    "ec2025_t11.csv": f"{EC}/ovrGE45/62/data_donnees/table_tableau11.csv",
    "ec2025_t12.csv": f"{EC}/ovrGE45/62/data_donnees/table_tableau12.csv",
    "transp2021_343.csv": f"{OC}/08c4ffbc-c513-41a4-b741-d35b41b50c22/resource/463aa010-d9c1-470e-b6e3-d18a1c7a6a4a/download/transposition_343_fed_vote_count.csv",
    "fed2025_shp.zip": "https://www.elections.ca/res/cir/mapsCorner/vector/FederalElectoralDistricts_2025_SHP.zip",
    "countries-10m.json": "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-10m.json",
}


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
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, url in FILES.items():
        body = fetch(url)
        (OUT / name).write_bytes(body)
        manifest[name] = {"url": url, "sha256": hashlib.sha256(body).hexdigest()}
        print(f"{name}: {len(body) // 1024} kB")
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
