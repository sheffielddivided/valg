#!/usr/bin/env python3
"""Henter data for valg til Eduskunta 1919–2023.

  * parlgov_fin.csv        ParlGov (CC BY-SA), view_election filtrert på Finland (stemmeandel og seter per parti)
  * px_12i9.json           Tilastokeskus StatFin 12i9: valgdeltakelse 1908–2023
  * px_13sw_<år>.json      Tilastokeskus StatFin 13sw: stemmer per parti, valgkrets og kommune 1983–2023
  * px_13sv_<år>.json      Tilastokeskus StatFin 13sv: stemmeberettigede og stemmegivende per krets og kommune
  * px_13t4.json           Tilastokeskus StatFin 13t4: valgte per parti og valgkrets 2003–2023
  * kart/*.geojson         Tilastokeskus geo.stat.fi (WFS, CC BY 4.0): kommuner 2015/2019/2023 og valgkretser 2023

PxWeb-svarene er JSON-stat2. Lagres i data/finland/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "finland" / "raw"
PX = "https://pxdata.stat.fi/PxWeb/api/v1/fi/StatFin/evaa/{}.px"
PARLGOV = "https://parlgov.org/data/parlgov-development_csv-utf-8/view_election.csv"
WFS = ("https://geo.stat.fi/geoserver/tilastointialueet/wfs?service=WFS&version=2.0.0&request=GetFeature"
       "&typeName=tilastointialueet:{}&outputFormat=application/json&srsName=EPSG:4326")
LAYERS = ["kunta4500k_2015", "kunta4500k_2019", "kunta4500k_2023", "vaalipiiri4500k_2023"]
YEARS = [str(y) for y in range(1983, 2024, 4)]
TOTAL = {"sukupuoli_9_20180101", "Ikä"}  # bare «i alt» for kjønn og alder


def fetch(url, body=None):
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"} if body else {})
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def px(table, years=None, contents=None):
    meta = json.loads(fetch(PX.format(table)))
    query = []
    for var in meta["variables"]:
        code = var["code"]
        if code in TOTAL:
            sel = {"filter": "item", "values": ["SSS"]}
        elif code == "timeperiod_y" and years:
            sel = {"filter": "item", "values": years}
        elif code == "contentscode" and contents:
            sel = {"filter": "item", "values": contents}
        else:
            sel = {"filter": "all", "values": ["*"]}
        query.append({"code": code, "selection": sel})
    return fetch(PX.format(table), json.dumps({"query": query, "response": {"format": "json-stat2"}}).encode())


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "kart").mkdir(exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    raw = fetch(PARLGOV).decode("utf-8")
    rows = list(csv.DictReader(io.StringIO(raw)))
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()), lineterminator="\n")
    w.writeheader()
    w.writerows(r for r in rows if r["country_name_short"] == "FIN" and r["election_type"] == "parliament")
    save("parlgov_fin.csv", buf.getvalue().encode("utf-8"), PARLGOV)
    save("px_12i9.json", px("12i9"), PX.format("12i9"))
    save("px_13t4.json", px("13t4"), PX.format("13t4"))
    for y in YEARS:  # én fil per år på grunn av grensen for antall celler per spørring
        save(f"px_13sw_{y}.json", px("13sw", [y], ["evaa_aanet"]), PX.format("13sw"))
        save(f"px_13sv_{y}.json", px("13sv", [y], ["evaa_ao", "evaa_aanest"]), PX.format("13sv"))
    for layer in LAYERS:
        save(f"kart/{layer}.geojson", fetch(WFS.format(layer)), WFS.format(layer))
    (OUT / "kilder.json").write_text(json.dumps(files, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
