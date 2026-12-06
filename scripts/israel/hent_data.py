#!/usr/bin/env python3
"""Henter data til Israel-studien (valg til Knesset 1949–2026).

  * wiki/<år>.txt      Wikipedia (CC BY-SA), wikitekst for hvert valg (action=raw). Malen
                       {{Election results}} har stemmer og mandater for alle listene, gyldige
                       og ugyldige stemmer og antall stemmeberettigede.
  * cec/<knesset>.json Den sentrale valgkomiteen for Knesset via data.gov.il (CKAN datastore_search):
                       offisielle stemmetall per tettsted (18. Knesset 2009: per stemmekrets, summeres
                       per tettsted i bygg_data.py).
  * bycode2023.json    Israels statistiske sentralbyrå (CBS) via data.gov.il: tettstedene med kode,
                       distrikt, befolkning, befolkningsgruppe og koordinater (ITM).

Rådataene lagres i data/israel/raw/ (ikke sjekket inn) med SHA-256 i kilder.json.
"""
import hashlib
import json
import pathlib
import time
import urllib.parse
import csv
import io
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "israel" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
WIKI = "https://en.wikipedia.org/w/index.php?"
ELECTIONS = {
    "1949": "1949 Israeli Constituent Assembly election",
    **{y: f"{y} Israeli legislative election" for y in
       ["1951", "1955", "1959", "1961", "1965", "1969", "1973", "1977", "1981", "1984", "1988", "1992",
        "2003", "2006", "2009", "2013", "2015", "2020", "2021", "2022", "2026"]},
    "1996": "1996 Israeli general election",
    "1999": "1999 Israeli general election",
    "2019a": "April 2019 Israeli legislative election",
    "2019b": "September 2019 Israeli legislative election",
}
DATASET = "https://data.gov.il/api/3/action/package_show?id="
STORE = "https://data.gov.il/api/3/action/datastore_search?"
BYCODE = "d47a54ff-87f0-44b3-b33a-f284c0c38e5a"  # «קובץ היישובים 2023»
CEC_KNESSET = ["18", "19", "20", "21", "22", "23", "24", "25", "26"]
# Valgkomiteens egne resultatsider har CSV per tettsted (expc.csv) før dataene kommer til data.gov.il.
CEC_CSV = "https://media{k}.bechirot.gov.il/files/expc.csv"


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(url)


def main():
    (OUT / "wiki").mkdir(parents=True, exist_ok=True)
    (OUT / "cec").mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    for key, title in ELECTIONS.items():
        url = WIKI + urllib.parse.urlencode({"title": title.replace(" ", "_"), "action": "raw"})
        save(f"wiki/{key}.txt", fetch(url), url)
        time.sleep(1)

    def store(rid):
        """Alle radene i en datastore-ressurs, i sider på 5000."""
        rows, off = [], 0
        while True:
            url = STORE + urllib.parse.urlencode({"resource_id": rid, "limit": 5000, "offset": off})
            res = json.loads(fetch(url))["result"]
            rows += res["records"]
            off += 5000
            if off >= res["total"]:
                return rows, STORE + urllib.parse.urlencode({"resource_id": rid})

    votes = json.loads(fetch(DATASET + "votes-knesset"))["result"]["resources"]
    for k in CEC_KNESSET:
        # Tettsteder der de finnes (19–25), ellers stemmekretser (18).
        cands = [r for r in votes if f"ה-{k} " in r["name"] + " "]
        if not cands:
            url = CEC_CSV.format(k=k)
            text = fetch(url).decode("utf-8-sig")
            rows = [{c: (int(v) if v.strip().lstrip("-").isdigit() else v.strip()) for c, v in r.items() if c}
                    for r in csv.DictReader(io.StringIO(text))]
            save(f"cec/{k}.json", json.dumps(rows, ensure_ascii=False).encode(), url)
            continue
        res = next((r for r in cands if "יישובים" in r["name"] or "ישובים" in r["name"]), None) or cands[0]
        rows, url = store(res["id"])
        save(f"cec/{k}.json", json.dumps(rows, ensure_ascii=False).encode(), url)

    rows, url = store(BYCODE)
    save("bycode2023.json", json.dumps(rows, ensure_ascii=False).encode(), url)

    (OUT / "kilder.json").write_text(json.dumps({"filer": files}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
