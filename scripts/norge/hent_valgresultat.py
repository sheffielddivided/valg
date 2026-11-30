#!/usr/bin/env python3
"""Henter offisielle distriktsresultater (stemmer og mandater, inkl. utjevningsmandater)
fra Valgdirektoratets valgresultat.no for stortingsvalgene 2009–2025.

SSBs tabell 08219 har feil i distriktsfordelingen for 2025 (f.eks. 19 mandater i Oslo og
6 i Nord-Trøndelag). Derfor brukes valgresultat.no som fasit for mandater fra 2009.
Lagres i data/norge/raw/valgresultat_<år>.json.
"""
import json
import pathlib
import time
import urllib.request

BASE = "https://valgresultat.no/api"
OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "norge" / "raw"
YEARS = [2009, 2013, 2017, 2021, 2025]


def get(path):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(BASE + path, timeout=60) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def slim_parties(parties):
    out = []
    for p in parties:
        m = p.get("mandater", {}).get("resultat", {}) or {}
        s = p.get("stemmer", {}).get("resultat", {}) or {}
        out.append({
            "kode": p["id"]["partikode"],
            "navn": p["id"]["navn"],
            "stemmer": (s.get("antall") or {}).get("total"),
            "mandater": m.get("antall") or 0,
            "utjevning": m.get("utjevningAntall") or 0,
        })
    return out


def main():
    for y in YEARS:
        land = get(f"/{y}/st")
        result = {"aar": y, "land": slim_parties(land["partier"]), "distrikter": []}
        for link in land["_links"]["related"]:
            d = get(link["href"])
            result["distrikter"].append({
                "nr": link["nr"], "navn": link["navn"],
                "mandater": d["mandater"]["antall"],
                "partier": slim_parties(d["partier"]),
            })
        path = OUT / f"valgresultat_{y}.json"
        path.write_text(json.dumps(result, ensure_ascii=False, indent=1))
        print(f"{y}: {len(result['distrikter'])} distrikter -> {path.name}")


if __name__ == "__main__":
    main()
