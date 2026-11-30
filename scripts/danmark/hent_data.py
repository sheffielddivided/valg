#!/usr/bin/env python3
"""Henter data for folketingsvalg.

  * Danmarks Statistik (statbank.dk):
      FV07TOT … FV26TOT  stemmer per parti for hele landet, landsdeler, storkredser og
                         opstillingskredser (2007, 2011, 2015, 2019, 2022, 2026)
      FVKOM              stemmer per parti og kommune 2007–2026
      FVKAND             valgte kandidater (mandater) per parti 1990–2026
      FVPCT              stemmeprosent 1971–2026
  * ParlGov (parlgov.org, CC BY-SA): stemmeandeler og mandater per parti for alle valg
    1953–2022, inkludert de nordatlantiske mandatene
  * Hagstova Føroya: folketingsvalg på Færøyene (stemmer per parti)
  * Grønlands Statistik: folketingsvalg i Grønland (stemmer per parti)

Lagres i data/danmark/raw/. Kjør: python3 scripts/danmark/hent_data.py
"""
import csv
import io
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "danmark" / "raw"
DST = "https://api.statbank.dk/v1/"
TABLES = ["FV07TOT", "FV11TOT", "FV15TOT", "FV19TOT", "FV22TOT", "FV26TOT", "FVKOM", "FVKAND", "FVPCT"]
PARLGOV = "https://www.parlgov.org/data/parlgov-development_csv-utf-8/view_election.csv"
FAROE = "https://statbank.hagstova.fo/api/v1/en/H2/IB/IB10/val_fting.px"
GREENLAND = "https://bank.stat.gl/api/v1/en/Greenland/SA/SA99/SA30/SAXFOLK.px"


def request(url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=180) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for t in TABLES:
        info = json.loads(request(DST + "tableinfo", {"table": t, "lang": "da"}))
        (OUT / f"{t}_info.json").write_text(json.dumps(info, ensure_ascii=False, indent=0))
        body = {"table": t, "lang": "da", "format": "CSV", "valuePresentation": "Code", "delimiter": "Semicolon",
                "variables": [{"code": v["id"], "values": ["*"]} for v in info["variables"]]}
        (OUT / f"{t}.csv").write_bytes(request(DST + "data", body))
        print(f"{t} lagret")
        time.sleep(1)

    raw = request(PARLGOV).decode("utf-8-sig")
    rows = [r for r in csv.DictReader(io.StringIO(raw)) if r["country_name_short"] == "DNK"]
    with open(OUT / "parlgov_dnk.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print(f"ParlGov: {len(rows)} rader for Danmark")

    for name, url in (("faeroeyene", FAROE), ("groenland", GREENLAND)):
        meta = json.loads(request(url))
        q = {"query": [{"code": v["code"], "selection": {"filter": "all", "values": ["*"]}} for v in meta["variables"]],
             "response": {"format": "json-stat2"}}
        (OUT / f"{name}.json").write_bytes(request(url, q))
        print(f"{name} lagret")


if __name__ == "__main__":
    main()
