#!/usr/bin/env python3
"""Henter data for valg til Representantenes hus og presidentvalg i USA.

  * medsl_house_1976_2018.csv   MIT Election Data and Science Lab, constituency-returns (CC0), via jsDelivr
  * president_1976_2024.csv     MIT Election Data and Science Lab, U.S. President 1976–2024 (Harvard Dataverse, CC0)
  * fec2020.xlsx, fec2022.xlsx  Federal Election Commission, «Federal Elections 2020/2022»
  * clerk_statistics2024.pdf    Clerk of the House, «Statistics of the Presidential and Congressional Election
                                of November 5, 2024»
  * cb_2024_us_cd119_20m.zip    U.S. Census Bureau, kartografiske grenser for kongressdistriktene (119. kongress)

MITs fil for Representantenes hus 1976–2024 på Harvard Dataverse krever et skjema med navn og e-post før
nedlasting, så 1976–2018 hentes fra MITs offentlige GitHub-arkiv og 2020–2024 fra FEC og Clerk of the House.
Lagres i data/usa/raw/ med SHA-256 i kilder.json.
"""
import hashlib
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "usa" / "raw"
FILES = {
    "medsl_house_1976_2018.csv": "https://cdn.jsdelivr.net/gh/MEDSL/constituency-returns@master/1976-2018-house.csv",
    "medsl_house_codebook.md": "https://cdn.jsdelivr.net/gh/MEDSL/constituency-returns@master/codebook-us-house-1976%E2%80%932018.md",
    "president_1976_2024.csv": "https://dataverse.harvard.edu/api/access/datafile/13887042",
    "fec2020.xlsx": "https://www.fec.gov/resources/cms-content/documents/federalelections2020.xlsx",
    "fec2022.xlsx": "https://www.fec.gov/resources/cms-content/documents/federalelections2022.xlsx",
    "clerk_statistics2024.pdf": "https://clerk.house.gov/member_info/electionInfo/2024/statistics2024.pdf",
    "cb_2024_us_cd119_20m.zip": "https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_cd119_20m.zip",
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
