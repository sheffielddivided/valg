#!/usr/bin/env python3
"""Henter data for valg til Deputertkammeret i Italia 1948–2022.

  * camera-ÅÅÅÅMMDD.zip         Ministero dell'Interno, Eligendo (elezionistorico.interno.gov.it): listestemmer per kommune
  * parlgov_ita.csv             ParlGov (parlgov.org, CC BY-SA): seter per parti og valg (Italia, utdrag av view_election.csv)
  * istat_comuni.csv            ISTAT, liste over kommuner (for å summere kommuner til provinser)
  * limits_IT_regions.geojson,  openpolis/geojson-italy (ISTAT-grenser, CC BY 4.0), via jsDelivr
    limits_IT_provinces.geojson

Lagres i data/italia/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "italia" / "raw"
DATES = ["19480418", "19530607", "19580525", "19630428", "19680519", "19720507", "19760620", "19790603", "19830626", "19870614",
         "19920405", "19940327", "19960421", "20010513", "20060409", "20080413", "20130224", "20180304", "20220925"]
EL = "https://elezionistorico.interno.gov.it/daithome/documenti/opendata/camera"
OP = "https://cdn.jsdelivr.net/gh/openpolis/geojson-italy@master/geojson"
FILES = {f"camera-{d}.zip": f"{EL}/camera-{d}.zip" for d in DATES}
FILES.update({
    "istat_comuni.csv": "https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.csv",
    "limits_IT_regions.geojson": f"{OP}/limits_IT_regions.geojson",
    "limits_IT_provinces.geojson": f"{OP}/limits_IT_provinces.geojson",
})
PARLGOV = "https://www.parlgov.org/data/parlgov-development_csv-utf-8/view_election.csv"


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
    rows = [r for r in csv.DictReader(io.StringIO(fetch(PARLGOV).decode("utf-8-sig"))) if r["country_name_short"] == "ITA" and r["election_type"] == "parliament"]
    with open(OUT / "parlgov_ita.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)
    manifest["parlgov_ita.csv"] = {"url": PARLGOV, "rows": len(rows)}
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
