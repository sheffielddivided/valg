#!/usr/bin/env python3
"""Henter data for valgene til Den lovgivende yuan (立法院) i Taiwan 1995–2024.

  * votedata.zip   Central Election Commission (中央選舉委員會, CEC), «選舉資料庫» på data.cec.gov.tw (åpne data,
                   Open Government Data License, Taiwan 1.0): alle valg fra 1994 som CSV-filer per stemmested.
                   Skriptet pakker ut mappene for valgene til Den lovgivende yuan til cec/<valg>/<del>/:
                   區域 (valgkretser), 山原/平原 (urfolkskretsene i fjellet og på sletta) og 不分區政黨 (partilistene).
  * Kartet bygges fra Natural Earth (se scripts/kart/hent_naturalearth.py).

Lagres i data/taiwan/raw/ med SHA-256 i kilder.json.
    python3 scripts/taiwan/hent_data.py
"""
import hashlib
import json
import pathlib
import urllib.request
import zipfile

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "taiwan" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
URL = "https://data.cec.gov.tw/%E9%81%B8%E8%88%89%E8%B3%87%E6%96%99%E5%BA%AB/votedata.zip"
# Mappene i arkivet for valgene til Den lovgivende yuan (det 2. valget i 1992 finnes ikke i arkivet).
MAPPER = ["3屆立委", "4屆立委", "5屆立委", "2004第6屆立法委員", "2008立委", "20120114-總統及立委",
          "2016總統立委", "2020總統立委", "2024總統立委"]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    z = OUT / "votedata.zip"
    if not z.exists():
        with urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=600) as r:
            z.write_bytes(r.read())
    data = z.read_bytes()
    (OUT / "kilder.json").write_text(json.dumps({"votedata.zip": {"url": URL, "sha256": hashlib.sha256(data).hexdigest(),
                                                                  "bytes": len(data)}}, indent=1))
    with zipfile.ZipFile(z) as arkiv:
        for i in arkiv.infolist():
            p = i.filename.split("/")
            if len(p) > 3 and p[2] == "voteData" and p[3] in MAPPER and not i.is_dir() and "/old/" not in i.filename:
                ut = OUT / "cec" / "/".join(p[3:])
                ut.parent.mkdir(parents=True, exist_ok=True)
                ut.write_bytes(arkiv.read(i))
    print("ok")


if __name__ == "__main__":
    main()
