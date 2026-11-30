#!/usr/bin/env python3
"""Henter rådata for stortingsvalg 1945– fra SSBs statistikkbank (PxWebApi v0, JSON-stat2).

Tabeller:
  08092  Godkjente stemmer etter parti/valgliste og region
  08219  Valgte representanter etter parti/valgliste, kjønn og valgdistrikt
  08093  Stemmeberettigede etter region
  08243  Valgdeltakelse (prosent) etter region

Kun landstotal ("0") og valgdistriktene (v01–v20) hentes. Lagres i data/norge/raw/.
Bruk:  python3 scripts/norge/hent_ssb.py
"""
import json
import pathlib
import urllib.request

API = "https://data.ssb.no/api/v0/no/table/"
OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "norge" / "raw"
REGIONS = ["0"] + [f"v{i:02d}" for i in range(1, 21)]


def post(table, query):
    body = json.dumps({"query": query, "response": {"format": "json-stat2"}}).encode()
    req = urllib.request.Request(API + table, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def region_filter():
    return {"code": "Region", "selection": {"filter": "item", "values": REGIONS}}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = {
        "08092_stemmer": [
            region_filter(),
            {"code": "PolitParti", "selection": {"filter": "all", "values": ["*"]}},
            {"code": "ContentsCode", "selection": {"filter": "item", "values": ["Godkjente1"]}},
        ],
        "08219_representanter": [
            region_filter(),
            {"code": "PolitParti", "selection": {"filter": "all", "values": ["*"]}},
            {"code": "Kjonn", "selection": {"filter": "all", "values": ["*"]}},
        ],
        "08093_stemmeberettigede": [region_filter()],
        "08243_valgdeltakelse": [region_filter()],
    }
    for name, query in jobs.items():
        table = name.split("_")[0]
        data = post(table, query)
        path = OUT / f"{name}.json"
        path.write_text(json.dumps(data, ensure_ascii=False))
        print(f"{table}: {len(data['value'])} verdier -> {path.relative_to(OUT.parents[2])}")


if __name__ == "__main__":
    main()
