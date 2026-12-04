#!/usr/bin/env python3
"""Henter data for valg til Nationalrat (Nasjonalrådet) 1919–2023.

  * bfs/101_<år>.json  Bundesamt für Statistik (BFS), PXWeb px-x-1702020000_101: stemmeberettigede, velgere og
                       stemmesedler per kanton, distrikt og kommune 1971–2023 (json-stat2)
  * bfs/103.json       BFS px-x-1702020000_103: valgte per parti og kanton 1971–2023
  * bfs/104.json       BFS px-x-1702020000_104: partistemmer, fiktive velgere og partistyrke per kanton 1971–2023
  * bfs/105_<år>.json  BFS px-x-1702020000_105: partistemmer per distrikt og kommune 1971–2023 (dagens inndeling)
  * parlgov_che.csv    ParlGov (CC BY-SA), view_election filtrert på Sveits (stemmeandel og seter per parti)
  * parlgov_che_valg.csv  ParlGov, election-tabellen for Sveits (stemmeberettigede, avgitte og gyldige stemmer)
  * kart/lau_2024.json Eurostat GISCO LAU 2024 (© EuroGeographics), kommuner, filtrert på Sveits

Lagres i data/sveits/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "sveits" / "raw"
PX = "https://www.pxweb.bfs.admin.ch/api/v1/de/px-x-1702020000_{0}/px-x-1702020000_{0}.px"
YEARS = ["2023", "2019", "2015", "2011", "2007", "2003", "1999", "1995", "1991", "1987", "1983", "1979", "1975", "1971"]
PG = "https://parlgov.org/data/parlgov-development_csv-utf-8/"
LAU = "https://gisco-services.ec.europa.eu/distribution/v2/lau/topojson/LAU_RG_01M_2024_4326.json"


def fetch(url, body=None):
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(url)


def px(table, query):
    """Velger alle verdier for variabler som ikke er nevnt (ellers summerer PXWeb dem bort)."""
    meta = json.loads(fetch(PX.format(table)))
    given = dict(query)
    sel = [{"code": v["code"], "selection": {"filter": "item", "values": given.get(v["code"], v["values"])}} for v in meta["variables"]]
    body = json.dumps({"query": sel, "response": {"format": "json-stat2"}})
    time.sleep(2)
    return fetch(PX.format(table), body.encode())


def main():
    for d in ("bfs", "kart"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data), flush=True)

    save("bfs/104.json", px(104, []), PX.format(104))
    save("bfs/103.json", px(103, [("Geschlecht", ["Z"]), ("Ergebnisse", ["2"])]), PX.format(103))
    for y in YEARS:
        save(f"bfs/101_{y}.json", px(101, [("Jahr", [y]), ("Ergebnisse", ["1", "2", "4", "5", "6"])]), PX.format(101))
        save(f"bfs/105_{y}.json", px(105, [("Jahr", [y]), ("Ergebnisse", ["1"])]), PX.format(105))

    for table, out, key in (("view_election.csv", "parlgov_che.csv", "country_name_short"), ("election.csv", "parlgov_che_valg.csv", "country_id")):
        rows = list(csv.DictReader(io.StringIO(fetch(PG + table).decode("utf-8"))))
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        if key == "country_name_short":
            w.writerows(r for r in rows if r[key] == "CHE" and r["election_type"] == "parliament")
        else:
            w.writerows(r for r in rows if r[key] == "40" and r["type_id"] == "13")
        save(out, buf.getvalue().encode("utf-8"), PG + table)

    topo = json.loads(fetch(LAU))
    obj = next(iter(topo["objects"].values()))
    obj["geometries"] = [g for g in obj["geometries"] if (g.get("properties") or {}).get("CNTR_CODE") == "CH"]
    save("kart/lau_2024.json", json.dumps(topo, separators=(",", ":")).encode(), LAU)
    (OUT / "kilder.json").write_text(json.dumps(files, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
