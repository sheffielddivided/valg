#!/usr/bin/env python3
"""Henter data for valgene til Det tsjekkiske nasjonalrådet (1990, 1992) og Deputertkammeret (1996–2025).

Kilde: Český statistický úřad (ČSÚ), volby.gov.cz (offentlige data):

  * opendata/<år>/data.zip, ciselniky.zip, reg.zip   åpne data for 2002–2025 (CSV): resultatene per kraj, okres og
                                                      kommune (obec), partiregistrene og kodelistene
  * xml/<år>/vysledky.xml   stemmer og mandater per parti og valgkrets (kraj), med manntall og frammøte (2002–2025)
  * html/<år>/u5.html    stemmene per parti i de åtte valgkretsene (volební kraje) 1990–1998
  * html/<år>/u67.html   antall mandater per valgkrets (1996–1998)
  * html/<år>/u68.html   mandatene per parti og valgkrets i første skrutinium (1990–1998)
  * html/<år>/u610.html  andre skrutinium på landsbasis (1990–1998)
  * html/<år>/u4.html    landstallene (1990–1998)
  * html/<år>/u52.html   manntall, frammøte og gyldige stemmer per valgkrets (1990–1998)

Lagres i data/tsjekkia/raw/ med SHA-256 i kilder.json. Filer som finnes, lastes ikke ned på nytt.
    python3 scripts/tsjekkia/hent_data.py
"""
import hashlib
import json
import pathlib
import re
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "tsjekkia" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
BASE = "https://volby.gov.cz"
OPEN = {"2002": "ps2002/ps2002_opendata.htm", "2006": "ps2006/ps2006_opendata.htm", "2010": "ps2010/ps2010_opendata.htm",
        "2013": "ps2013/ps2013_opendata.htm", "2017": "ps2017/ps2017_opendata.htm", "2021": "ps2021/ps2021_opendata.htm",
        "2025": "ps2025/ps2025_opendata.htm"}
HTML = {"1990": "cnr1990", "1992": "cnr1992", "1996": "ps1996", "1998": "ps1998"}
SIDER = ["u4", "u5", "u52", "u67", "u68", "u610"]


def hent(url):
    for forsok in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", url, e)
            time.sleep(5 * (forsok + 1))
    raise RuntimeError(url)


def main():
    kilder_fil = OUT / "kilder.json"
    kilder = json.loads(kilder_fil.read_text()) if kilder_fil.exists() else {}

    def lagre(navn, url):
        ut = OUT / navn
        if not ut.exists():
            ut.parent.mkdir(parents=True, exist_ok=True)
            ut.write_bytes(hent(url))
            time.sleep(0.5)
        data = ut.read_bytes()
        kilder[navn] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(navn, len(data))

    for aar, side in OPEN.items():
        html = hent(f"{BASE}/opendata/{side}").decode("utf-8", "replace")
        mappe = side.split("/")[0]
        lenker = re.findall(r'href="([^"]+_csv\.zip)"', html)
        for typ, monster in (("data", r"data"), ("ciselniky", r"cisel"), ("reg", r"reg")):
            # Nyeste fil av hver type (2021 har to registerfiler; den siste er rettet etter valget).
            treff = sorted(lenke for lenke in lenker if re.search(monster, lenke, re.I))
            lagre(f"opendata/{aar}/{typ}.zip", f"{BASE}/opendata/{mappe}/{treff[-1]}")
    for aar in OPEN:
        url = f"{BASE}/appdata/ps{aar}/odata/vysledky.xml" if aar >= "2025" else f"{BASE}/pls/ps{aar}/vysledky"
        lagre(f"xml/{aar}/vysledky.xml", url)
    for aar, mappe in HTML.items():
        for s in SIDER:
            if s == "u67" and aar < "1996":
                continue
            lagre(f"html/{aar}/{s}.html", f"{BASE}/pls/{mappe}/{s}")
    kilder_fil.write_text(json.dumps(kilder, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
