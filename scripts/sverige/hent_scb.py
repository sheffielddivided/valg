#!/usr/bin/env python3
"""Henter riksdagsvalg 1973–2026 fra SCBs statistikkdatabas (PxWeb, JSON-stat).

  ME0104T3              valresultat (röster) etter region (kommun og valkrets) og parti
  Riksdagsmandat        mandat etter valkrets og parti
  RiksdagsvalRostb7698  röstberättigade etter region

Lagres i data/sverige/raw/. Kjør: python3 scripts/sverige/hent_scb.py
"""
import json
import pathlib
import time
import urllib.request

API = "https://api.scb.se/OV0104/v1/doris/sv/ssd/ME/ME0104/ME0104C/"
OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "sverige" / "raw"


def post(table, query):
    body = json.dumps({"query": query, "response": {"format": "json-stat2"}}).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(API + table, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


ALL = lambda code: {"code": code, "selection": {"filter": "all", "values": ["*"]}}  # noqa: E731


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = {
        "ME0104T3_roster": ("ME0104T3", [ALL("Region"), ALL("Partimm"),
                             {"code": "ContentsCode", "selection": {"filter": "item", "values": ["ME0104B6"]}}, ALL("Tid")]),
        "Riksdagsmandat": ("Riksdagsmandat", [ALL("Region"), ALL("Parti"), ALL("Tid")]),
        "rostberattigade": ("RiksdagsvalRostb7698", [ALL("Region"), ALL("Tid")]),
    }
    for name, (table, q) in jobs.items():
        data = post(table, q)
        (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False))
        print(f"{table}: {len(data['value'])} verdier")
        time.sleep(1)


if __name__ == "__main__":
    main()
