#!/usr/bin/env python3
"""Henter Eurostat GISCO LAU 2024 (© EuroGeographics for de administrative grensene) og lagrer kommunene for ett eller
flere land som TopoJSON i data/<mappe>/raw/kart/lau_2024.json, med SHA-256 i kart/kilder.json.
    python3 scripts/kart/hent_lau.py polen=PL tsjekkia=CZ
"""
import hashlib
import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
LAU = "https://gisco-services.ec.europa.eu/distribution/v2/lau/topojson/LAU_RG_01M_2024_4326.json"


def main():
    with urllib.request.urlopen(urllib.request.Request(LAU, headers=UA), timeout=600) as r:
        raw = r.read()
    for arg in sys.argv[1:]:
        mappe, land = arg.split("=")
        topo = json.loads(raw)
        obj = next(iter(topo["objects"].values()))
        obj["geometries"] = [g for g in obj["geometries"] if (g.get("properties") or {}).get("CNTR_CODE") == land]
        # Bare buene landet bruker, med nye indekser.
        brukt = sorted({abs(a) if a >= 0 else ~a for g in obj["geometries"] for a in _buer(g)})
        ny = {a: i for i, a in enumerate(brukt)}
        for g in obj["geometries"]:
            g["arcs"] = _omnummerer(g["arcs"], ny)
        topo["arcs"] = [topo["arcs"][a] for a in brukt]
        data = json.dumps(topo, separators=(",", ":")).encode()
        ut = ROOT / "data" / mappe / "raw" / "kart"
        ut.mkdir(parents=True, exist_ok=True)
        (ut / "lau_2024.json").write_bytes(data)
        (ut / "kilder.json").write_text(json.dumps({"lau_2024.json": {"url": LAU, "land": land, "sha256": hashlib.sha256(data).hexdigest(),
                                                                       "bytes": len(data)}}, indent=1))
        print(mappe, land, len(obj["geometries"]), "kommuner", len(data), "byte")


def _buer(g):
    def flat(a):
        for x in a:
            if isinstance(x, list):
                yield from flat(x)
            else:
                yield x
    return flat(g.get("arcs", []))


def _omnummerer(a, ny):
    if isinstance(a, list):
        return [_omnummerer(x, ny) for x in a]
    return ny[a] if a >= 0 else ~ny[~a]


if __name__ == "__main__":
    main()
