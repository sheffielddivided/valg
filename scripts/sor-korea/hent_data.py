#!/usr/bin/env python3
"""Henter data for valgene til nasjonalforsamlingen (국회) i Sør-Korea 1988–2024.

Kilde: National Election Commission (중앙선거관리위원회, NEC), valgstatistikksystemet info.nec.go.kr («역대선거»,
offentlige data). Skjemaene på sidene sendes som vanlige POST-forespørsler, og svarene lagres som HTML:

  * nec/<dato>/byer.json          provinsene (시도) med kodene NEC bruker for valget
  * nec/<dato>/krets_<kode>.html  kretsvalget (지역구) per provins: kandidatenes stemmer, manntall og frammøte
  * nec/<dato>/liste.html         partistemmene (비례대표) per provins, fra 2004 da partistemmen ble innført
  * nec/<dato>/listevalgte.html   de valgte fra partilistene (전국구/비례대표) med parti

Lagres i data/sor-korea/raw/ med SHA-256 i kilder.json. Skriptet venter et sekund mellom forespørslene og hopper
over filer som finnes.
    python3 scripts/sor-korea/hent_data.py
"""
import hashlib
import json
import pathlib
import time
import urllib.parse
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "sor-korea" / "raw"
UA = "valg-studie/1.0 (statisk nettsted om valg)"
NEC = "http://info.nec.go.kr"
VALG = ["19880426", "19920324", "19960411", "20000413", "20040415", "20080409", "20120411", "20160413", "20200415",
        "20240410"]
kilder = {}
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
opener.addheaders = [("User-Agent", UA)]


def hent(url, data=None, referer=None):
    for forsøk in range(5):
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None)
            if referer:
                req.add_header("Referer", referer)
            with opener.open(req, timeout=120) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, flush=True)
            time.sleep(15 * (forsøk + 1))
    raise SystemExit(f"Ga opp: {url}")


def lagre(navn, data, url):
    p = OUT / navn
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    kilder[navn] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}


def rapport(meny, dato, kode, statement, **ekstra):
    """Én tabell fra valgstatistikksystemet (samme felt som skjemaet på siden sender)."""
    ny = dato >= "20080409"  # NEC skiller mellom «nye» (2008–) og «gamle» historiske valg
    side = f"{NEC}/main/showDocument.xhtml?electionId=0000000000&topMenuId={meny[:2]}&secondMenuId={meny}"
    felt = {"electionId": "0000000000", "requestURI": f"/electioninfo/0000000000/{meny[:2].lower()}/{meny.lower()}.jsp",
            "topMenuId": meny[:2], "secondMenuId": meny, "menuId": meny, "statementId": statement,
            "oldElectionType": "1" if ny else "0", "electionType": "2", "electionName": dato, "electionCode": kode}
    felt.update(ekstra)
    hent(side)  # sesjonen åpnes som i nettleseren
    time.sleep(1)
    return hent(f"{NEC}/electioninfo/electionInfo_report.xhtml", felt, side), f"{NEC}/electioninfo/electionInfo_report.xhtml?" + urllib.parse.urlencode(felt)


def main():
    p = OUT / "kilder.json"
    if p.exists():
        kilder.update(json.loads(p.read_text()))
    for dato in VALG:
        ny = dato >= "20080409"
        mappe = f"nec/{dato}"
        if not (OUT / mappe / "byer.json").exists():
            url = f"{NEC}/bizcommon/selectbox/selectbox_cityCodeBySgJson_Old.json?electionId=0000000000&subElectionCode=2&electionCode={dato}"
            lagre(f"{mappe}/byer.json", hent(url), url)
        byer = json.loads((OUT / mappe / "byer.json").read_text())["jsonResult"]["body"]
        for by in byer:
            navn = f"{mappe}/krets_{by['CODE']}.html"
            if (OUT / navn).exists():
                continue
            data, url = rapport("VCCP09", dato, "2", "VCCP09_#2", cityCode=str(by["CODE"]), sggCityCode="-1",
                                townCode="-1", x="0", y="0")
            lagre(navn, data, url)
            print(navn, len(data), flush=True)
            time.sleep(1)
        if dato >= "20040415" and not (OUT / mappe / "liste.html").exists():
            data, url = rapport("VCCP09", dato, "7", "VCCP09_#7", cityCode="0", sggCityCode="-1", townCode="-1", x="0", y="0")
            lagre(f"{mappe}/liste.html", data, url)
            print(mappe, "liste", len(data), flush=True)
        if not (OUT / mappe / "listevalgte.html").exists():
            data, url = rapport("EPEI01", dato, "7", "EPEI01_#1" if ny else "EPEI01_#91", cityCode="0", sggCityCode="-1",
                                townCode="-1", sggTownCode="-1", proportionalRepresentationCode="-1", x="0", y="0")
            lagre(f"{mappe}/listevalgte.html", data, url)
            print(mappe, "listevalgte", len(data), flush=True)
        p.write_text(json.dumps(dict(sorted(kilder.items())), indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
