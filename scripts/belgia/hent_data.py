#!/usr/bin/env python3
"""Henter data for valg til Kammeret (Chambre des représentants / Kamer van volksvertegenwoordigers) 1894–2024.

  * api/<dato>.json     FOD Binnenlandse Zaken / SPF Intérieur, api.electionresults.belgium.be: alle nivåer
                        (land, provins, arrondissement/valgkrets, kanton, kommune) med stemmer og seter per liste
  * api/chamber.json    liste over kammervalgene i arkivet
  * parlgov_bel.csv     ParlGov (CC BY-SA), view_election filtrert på Belgia (partifamilier, kontroll)
  * kart/lau_<år>.json  Eurostat GISCO LAU 2014 og 2024 (© EuroGeographics), kommunegrenser, filtrert på Belgia

Lagres i data/belgia/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "belgia" / "raw"
API = "https://api.electionresults.belgium.be"
PARLGOV = "https://parlgov.org/data/parlgov-development_csv-utf-8/view_election.csv"
LAU = "https://gisco-services.ec.europa.eu/distribution/v2/lau/topojson/LAU_RG_01M_{}_4326.json"
FIRST = 1894


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/json"}), timeout=600) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def main():
    (OUT / "api").mkdir(parents=True, exist_ok=True)
    (OUT / "kart").mkdir(exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    url = f"{API}/election?Types=Chamber&PageSize=500"
    raw = fetch(url)
    save("api/chamber.json", raw, url)
    for e in sorted(json.loads(raw), key=lambda e: e["electionDate"]):
        if int(e["electionDate"][:4]) < FIRST:
            continue
        levels, page = [], 0  # sidene telles fra 0
        while True:
            u = f"{API}/election-level?ElectionId={e['id']}&Detailed=true&PageSize=1000&Page={page}"
            chunk = json.loads(fetch(u))
            levels += chunk
            if len(chunk) < 1000:
                break
            page += 1
        save(f"api/{e['electionDate']}.json", json.dumps(levels, ensure_ascii=False, separators=(",", ":")).encode(),
             f"{API}/election-level?ElectionId={e['id']}&Detailed=true")

    rows = list(csv.DictReader(io.StringIO(fetch(PARLGOV).decode("utf-8"))))
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()), lineterminator="\n")
    w.writeheader()
    w.writerows(r for r in rows if r["country_name_short"] == "BEL" and r["election_type"] == "parliament")
    save("parlgov_bel.csv", buf.getvalue().encode("utf-8"), PARLGOV)

    for y in (2014, 2024):  # 589 kommuner 1977–2018, 581 fra 2019
        topo = json.loads(fetch(LAU.format(y)))
        obj = next(iter(topo["objects"].values()))
        obj["geometries"] = [g for g in obj["geometries"] if (g.get("properties") or {}).get("CNTR_CODE") == "BE"]
        save(f"kart/lau_{y}.json", json.dumps(topo, separators=(",", ":")).encode(), LAU.format(y))
    (OUT / "kilder.json").write_text(json.dumps(files, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
