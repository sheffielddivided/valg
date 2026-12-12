#!/usr/bin/env python3
"""Henter Natural Earth 10m admin-1 (fylker, provinser og prefekturer; fritt i offentlig eie) til data/ne/raw/.

Brukes av bygg_asia_kart.mjs for kartene over Taiwan, Japan og Sør-Korea. Arkivet lastes ned én gang og pakkes ut;
SHA-256 lagres i kilder.json.
    python3 scripts/kart/hent_naturalearth.py
"""
import hashlib
import json
import pathlib
import urllib.request
import zipfile

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "ne" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
URL = "https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_1_states_provinces.zip"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    z = OUT / "ne_10m_admin_1.zip"
    if not z.exists():
        with urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=600) as r:
            z.write_bytes(r.read())
    data = z.read_bytes()
    (OUT / "kilder.json").write_text(json.dumps({z.name: {"url": URL, "sha256": hashlib.sha256(data).hexdigest(),
                                                          "bytes": len(data)}}, indent=1))
    with zipfile.ZipFile(z) as arkiv:
        for i in arkiv.infolist():
            if not i.is_dir():
                (OUT / pathlib.Path(i.filename).name).write_bytes(arkiv.read(i))
    print("ok")


if __name__ == "__main__":
    main()
