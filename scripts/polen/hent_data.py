#!/usr/bin/env python3
"""Henter data for valgene til Sejmen i Polen 1991–2023.

Kilde: Krajowe Biuro Wyborcze (KBW), «Dane wyborcze» på danewyborcze.kbw.gov.pl (offentlige data). For hvert valg:

  * <år>/okreg.*      stemmene på listene per valgkrets (okręg), eller per gmina når kretstabellen mangler (2007, 2011)
  * <år>/kand.*       alle kandidatene med stemmer og om de ble valgt (gir setene per liste og krets)
  * <år>/pow.*        stemmene på listene per powiat (kartet, 2001–2023)
  * <år>/okregi.*     valgkretsene med navn og antall seter

Lagres i data/polen/raw/ med SHA-256 i kilder.json. Filer som finnes, lastes ikke ned på nytt.
    python3 scripts/polen/hent_data.py
"""
import hashlib
import json
import pathlib
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "polen" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
BASE = "https://danewyborcze.kbw.gov.pl/dane/"
FILER = {
    "1991": {"okreg": "1991/sejm/sejm1991-lis-okr.xls", "kand": "1991/sejm/kandsejm1991kom.xls",
             "listy": "1991/sejm/listyokr1991.xls", "okregi": "1991/sejm/okreg1991sejm.xls"},
    "1993": {"okreg": "1993/sejm/sejm1993lis-okr.xls", "kand": "1993/sejm/kandsejm1993kom.xls",
             "kraj": "1993/sejm/kom-glosy-1993.xls", "okregi": "1993/sejm/okregi1993.xls"},
    "1997": {"okreg": "1997/sejm/sejm1997lisokr.zip", "kand": "1997/sejm/kandsejm1997kom.xls",
             "okregi": "1997/sejm/sejm1997okregi.xls", "listy": "1997/sejm/listy-kandydaci.zip"},
    "2001": {"okreg": "2001/sejm/okr-lis-2001.xls", "kand": "2001/sejm/kandsejm2001kom.xls",
             "pow": "2001/sejm/sejm2001-lis-pow.xls", "okregi": "2001/sejm/okr%c4%99gi2001sejm.xls"},
    "2005": {"okreg": "2005/sejm/sejm2005-lis-okr.xls", "kand": "2005/sejm/kandsejm2005kom.xls",
             "pow": "2005/sejm/1456225675_36797.xls", "okregi": "2005/sejm/okregi2005sejm.xls"},
    "2007": {"gm": "2007/sejm/sejm2007-gm-listy.xls", "kand": "2007/sejm/kandsejm2007.xls",
             "pow": "2007/sejm/sejm2007-pow-listy.xls", "okregi": "2007/sejm/okr%c4%99gi2007sejm.xls"},
    "2011": {"gm": "2011/sejmsenat/2011-gl-lis-gm.xls", "kand": "2011/sejmsenat/2011-kand-sejm.xls",
             "pow": "2011/sejmsenat/2011-sejm-pow-listy.xls", "okregi": "2011/sejmsenat/parl2011okr%c4%99gi.xlsx"},
    "2015": {"okreg": "2015/sejm/2015-gl-lis-okr.zip", "kand": "2015/sejm/2015-kand-sejm.xls",
             "pow": "2015/sejm/2015-gl-lis-pow.zip"},
    "2019": {"okreg": "2019/sejmsenat/wyniki_gl_na_listy_po_okregach_sejm_csv.zip",
             "kand": "2019/sejmsenat/kandydaci_sejm_csv.zip",
             "pow": "2019/sejmsenat/wyniki_gl_na_listy_po_powiatach_sejm_csv.zip",
             "okregi": "2019/sejmsenat/okregi_sejm_csv.zip"},
    "2023": {"okreg": "2023/sejmsenat/wyniki_gl_na_listy_po_okregach_sejm_csv.zip",
             "kand": "2023/sejmsenat/kandydaci_sejm_csv.zip",
             "pow": "2023/sejmsenat/wyniki_gl_na_listy_po_powiatach_sejm_csv.zip",
             "okregi": "2023/sejmsenat/okregi_sejm_csv.zip"},
}


def main():
    kilder_fil = OUT / "kilder.json"
    kilder = json.loads(kilder_fil.read_text()) if kilder_fil.exists() else {}
    for aar, filer in FILER.items():
        for navn, sti in filer.items():
            ext = sti.rsplit(".", 1)[1]
            ut = OUT / aar / f"{navn}.{ext}"
            if not ut.exists():
                ut.parent.mkdir(parents=True, exist_ok=True)
                with urllib.request.urlopen(urllib.request.Request(BASE + sti, headers=UA), timeout=300) as r:
                    ut.write_bytes(r.read())
                time.sleep(0.5)
            data = ut.read_bytes()
            kilder[f"{aar}/{ut.name}"] = {"url": BASE + sti, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
            print(aar, ut.name, len(data))
    kilder_fil.write_text(json.dumps(kilder, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
