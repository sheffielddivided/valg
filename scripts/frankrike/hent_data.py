#!/usr/bin/env python3
"""Henter resultater for valg til Nasjonalforsamlingen (Assemblée nationale) fra data.gouv.fr.

  * LEGISLATIVES_1958-2012-csv.zip   CDSP/Sciences Po: resultater per valgkrets, begge valgomganger,
                                     1958–2012 (ODbL). 1958–1986 er aggregert per politisk tendens,
                                     fra 1988 per kandidat med «nuance».
  * leg2017t{1,2}_circ.xlsx          Innenriksdepartementet, 2017, per valgkrets
  * leg2022t{1,2}_circ.txt           Innenriksdepartementet, 2022, per valgkrets
  * leg2024t{1,2}_circ.csv           Innenriksdepartementet, 2024, per valgkrets
  * circ_p10.geojson                 Kretsgrenser (inndelingen fra 2010, brukt 2012–2024), Etalab

Lagres i data/frankrike/raw/ med SHA-256 i kilder.json. Zip-filen pakkes ut i raw/cdsp/.
"""
import hashlib
import json
import pathlib
import time
import urllib.request
import zipfile

S = "https://static.data.gouv.fr/resources"
OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "frankrike" / "raw"
FILES = {
    "csv.zip": f"{S}/elections-legislatives-1958-2012/community/20150206-172137/LEGISLATIVES_1958-2012-csv.zip",
    "leg2017t1_circ.xlsx": f"{S}/elections-legislatives-des-11-et-18-juin-2017-resultats-du-1er-tour/20170613-095447/Leg_2017_Resultats_T1_c.xlsx",
    "leg2017t2_circ.xlsx": f"{S}/elections-legislatives-des-11-et-18-juin-2017-resultats-du-2nd-tour/20170620-101625/Leg_2017_Resultats_T2_c.xlsx",
    "leg2022t1_circ.txt": f"{S}/elections-legislatives-des-12-et-19-juin-2022-resultats-definitifs-du-premier-tour/20220614-192511/resultats-par-niveau-cirlg-t1-france-entiere.txt",
    "leg2022t2_circ.txt": f"{S}/elections-legislatives-des-12-et-19-juin-2022-resultats-definitifs-du-second-tour/20220621-175613/resultats-par-niveau-cirlg-t2-france-entiere.txt",
    "leg2024t1_circ.csv": f"{S}/elections-legislatives-des-30-juin-et-7-juillet-2024-resultats-definitifs-du-1er-tour/20240710-171413/resultats-definitifs-par-circonscriptions-legislatives.csv",
    "leg2024t2_circ.csv": f"{S}/elections-legislatives-des-30-juin-et-7-juillet-2024-resultats-definitifs-du-2nd-tour/20240710-170728/resultats-definitifs-par-circonscription.csv",
    "circ_p10.geojson": f"{S}/contours-geographiques-des-circonscriptions-legislatives/20240613-191520/circonscriptions-legislatives-p10.geojson",
}


def fetch(url):
    for attempt in range(8):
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
    with zipfile.ZipFile(OUT / "csv.zip") as z:
        z.extractall(OUT / "cdsp")
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
