#!/usr/bin/env python3
"""Henter data for valgene til Underhuset (衆議院) i Japan 2009–2026.

Kilde: Ministry of Internal Affairs and Communications (総務省, MIC), «衆議院議員総選挙・最高裁判所裁判官国民審査結果調»
på soumu.go.jp (offentlige data, Public Data License / CC BY 4.0-kompatibel). For hvert valg (45.–51. valg):

  * soumu/<nr>/smd_<pref>.<xls|xlsx>  kretsvalget (小選挙区) per prefektur: én fane per krets med kandidatene, partiet
                                      og stemmene per kommune og summen for kretsen
  * soumu/<nr>/pr_<navn>.<xls|xlsx>   listevalget (比例代表) per prefektur (45–50) eller per blokk (51)
  * soumu/<nr>/index.html             oversikten over valgets tabeller
  * soumu/<nr>/<sammendrag>.<xls|xlsx> sammendragstabellene: valgte per parti (valgte), valgte per prefektur
                                      (valgte_pref), valgdeltakelse (deltakelse), listesetene per blokk med
                                      rekkefølgen (listeseter), partistemmene (partistemmer) og, bare for 2017,
                                      kandidatene (kandidater). Brukes til å kontrollere setene og frammøtet

MIC har ikke tabeller for valgene før 2005 på nett, og tabellen med kandidatstemmene i 2005 er en PDF uten
tegnkoding. Studien starter derfor i 2009. Lagres i data/japan/raw/ med SHA-256 i kilder.json.
    python3 scripts/japan/hent_data.py
"""
import hashlib
import json
import pathlib
import re
import time
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "japan" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
BASE = "https://www.soumu.go.jp"
VALG = {45: 2009, 46: 2012, 47: 2014, 48: 2017, 49: 2021, 50: 2024, 51: 2026}
kilder = {}
SAMMENDRAG = {
    "valgte": "届出政党等別男女別新前元別当選人数",
    "valgte_pref": "都道府県別届出政党等別新前元別当選人数",
    "deltakelse": "都道府県別有権者数、投票者数（小選挙区）",
    "listeseter": "党派別議席配分表",
    "partistemmer": "党派別得票数（比例",
    "kandidater": "候補者別得票数（小選挙区）",
}


def hent(url):
    for forsøk in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", url, e, flush=True)
            time.sleep(10 * (forsøk + 1))
    raise SystemExit(f"Ga opp: {url}")


def lagre(navn, data, url):
    p = OUT / navn
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    kilder[navn] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}


def side(url):
    return hent(url).decode("shift_jis", errors="replace")


def lenker(html):
    return [(h, re.sub(r"<[^>]+>|\s+", "", t)) for h, t in re.findall(r'href="([^"]+\.(?:xlsx?|pdf))"[^>]*>(.*?)</a>', html, re.S)]


def main():
    p = OUT / "kilder.json"
    if p.exists():
        kilder.update(json.loads(p.read_text()))
    for nr in VALG:
        mappe = f"soumu/{nr}"
        url = f"{BASE}/senkyo/senkyo_s/data/shugiin{nr}/index.html"
        if not (OUT / mappe / "index.html").exists():
            lagre(f"{mappe}/index.html", hent(url), url)
        # Sammendragstabellene: valgte per parti, manntall og frammøte, og setefordelingen på listene.
        idx = (OUT / mappe / "index.html").read_bytes()
        idx = idx.decode("utf-8") if b"charset=utf-8" in idx[:3000].lower() or b'charset="utf-8"' in idx[:3000].lower() else idx.decode("shift_jis", errors="replace")
        for h, t in lenker(idx):
            for navn, nøkkel in SAMMENDRAG.items():
                if h.endswith(("xls", "xlsx")) and nøkkel in t and not (navn == "valgte" and t.startswith("都道府県")) and not (OUT / f"{mappe}/{navn}.{h.rsplit('.', 1)[1]}").exists():
                    fil = f"{mappe}/{navn}.{h.rsplit('.', 1)[1]}"
                    lagre(fil, hent(BASE + h), BASE + h)
                    print(fil, flush=True)
                    time.sleep(0.5)
        surl = f"{BASE}/senkyo/senkyo_s/data/shugiin{nr}/shikuchouson.html"
        html = side(surl)
        filer = []  # (type, navn, url)
        under = re.findall(r'href="(/senkyo/senkyo_s/data/shugiin\d+/shikuchouson_(\d+)\.html)"[^>]*>([^<]+)<', html)
        if under:  # eldre valg: én side per prefektur med en fil for hver av de to stemmesedlene
            for u, kode, navn in under:
                for h, t in lenker(side(BASE + u)):
                    filer.append(("smd" if "小選挙区" in t else "pr", f"{kode}", BASE + h))
                time.sleep(0.5)
        else:  # nyere valg: én fil per prefektur (kretsene) og én per blokk (listene)
            for h, t in lenker(html):
                if not h.startswith("/main_content/") or not h.endswith(("xls", "xlsx")):
                    continue
                filer.append(("pr" if t.endswith("選挙区") else "smd", t, BASE + h))
        for typ, navn, u in filer:
            ext = u.rsplit(".", 1)[1]
            fil = f"{mappe}/{typ}_{navn}.{ext}"
            if (OUT / fil).exists():
                continue
            lagre(fil, hent(u), u)
            print(fil, flush=True)
            time.sleep(0.5)
        p.write_text(json.dumps(dict(sorted(kilder.items())), indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
