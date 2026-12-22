"""Henter rådata for Argentina-studien til data/argentina/raw/wiki/{en,es}/ (Wikipedia, CC BY-SA)
og V-Dems demokratiindekser til data/argentina/raw/.

Wikiteksten lastes ned med Special:Export, mange sider per forespørsel. Bare filer som mangler, hentes.
Kjør: python3 scripts/argentina/hent_data.py
"""
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

RAW = Path(__file__).resolve().parents[2] / "data/argentina/raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
GENERELLE = [1916, 1922, 1928, 1931, 1946, 1951, 1958, 1963, 1983, 1989, 1995, 1999, 2003, 2007, 2011, 2015, 2019, 2023]
LEGISLATIVE = [1912, 1914, 1918, 1920, 1924, 1926, 1930, 1934, 1936, 1938, 1940, 1942, 1948, 1960, 1962, 1965, 1985, 1987,
               1991, 1993, 1997, 2001, 2005, 2009, 2013, 2017, 2021, 2025]
EN = {f"{y}": f"{y} Argentine general election" for y in GENERELLE} | {f"{y}": f"{y} Argentine legislative election" for y in LEGISLATIVE} | {
    "1937": "1937 Argentine presidential election", "1954": "1954 Argentine legislative election",
    "1957": "1957 Argentine Constitutional Assembly election", "1973": "March 1973 Argentine general election",
    "1973b": "September 1973 Argentine presidential election", "1994": "1994 Argentine Constitutional Assembly election"}
ES = {f"p{y}": f"Elecciones presidenciales de Argentina de {y}" for y in GENERELLE + [1910, 1937]} | {
    f"l{y}": f"Elecciones legislativas de Argentina de {y}" for y in sorted(GENERELLE + LEGISLATIVE + [1932, 1954, 1973])} | {
    "p1973": "Elecciones presidenciales de Argentina de marzo de 1973", "p1973b": "Elecciones presidenciales de Argentina de septiembre de 1973"}


def eksport(wiki, sider):
    mangler = {k: t for k, t in sider.items() if not (RAW / f"wiki/{wiki}/{k}.txt").exists()}
    maal = dict(mangler)
    for _ in range(4):  # følger omdirigeringer
        if not maal:
            break
        data = urllib.parse.urlencode({"pages": "\n".join(sorted(set(maal.values()))), "curonly": "1", "action": "submit"}).encode()
        req = urllib.request.Request(f"https://{wiki}.wikipedia.org/w/index.php?title=Special:Export", data=data, headers=UA)
        with urllib.request.urlopen(req, timeout=110) as r:
            rot = ET.fromstring(r.read())
        ns = {"m": rot.tag.split("}")[0][1:]}
        tekster = {p.find("m:title", ns).text: p.find("m:revision/m:text", ns).text or "" for p in rot.findall("m:page", ns)}
        neste = {}
        for k, t in maal.items():
            if t not in tekster:
                print("mangler", wiki, k, t)
                continue
            m = re.match(r"\s*#\s*(?:REDIRECT|REDIRECCI[ÓO]N)\s*:?\s*\[\[([^\]#|]+)", tekster[t], re.I)
            if m:
                neste[k] = m.group(1).strip()
                continue
            fil = RAW / f"wiki/{wiki}/{k}.txt"
            fil.parent.mkdir(parents=True, exist_ok=True)
            fil.write_text(tekster[t])
            KILDER[f"wiki/{wiki}/{k}.txt"] = f"https://{wiki}.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"))
        maal = neste
        time.sleep(2)


# V-Dems demokratiindekser (CC BY) gjennom Our World in Data.
VDEM = "https://ourworldindata.org/grapher/{}.csv?v=1&csvType=filtered&useColumnShortNames=true&tab=line&country=~ARG&time=earliest..latest"


def vdem():
    for navn in ("electoral-democracy-index", "liberal-democracy-index"):
        fil = RAW / f"{navn}.csv"
        KILDER[fil.name] = VDEM.format(navn)
        if not fil.exists():
            with urllib.request.urlopen(urllib.request.Request(VDEM.format(navn), headers=UA), timeout=60) as r:
                fil.write_bytes(r.read())


KILDER = {}
if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    kf = RAW / "kilder.json"
    if kf.exists():
        KILDER.update(json.loads(kf.read_text()))
    eksport("en", EN)
    eksport("es", ES)
    vdem()
    kf.write_text(json.dumps(dict(sorted(KILDER.items())), ensure_ascii=False, indent=1) + "\n")
