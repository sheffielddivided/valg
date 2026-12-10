#!/usr/bin/env python3
"""Henter målinger og markedskurser for presidentvalget i USA 2028.

  * wiki_<navn>.html     Wikipedia (CC BY-SA), gjengitt HTML (action=render):
                         nasjonale og delstatsvise målinger for valget, og målingene for nominasjonene i begge partier
  * polymarket/<slug>.json            Polymarket Gamma API: markedene i hver hendelse (kurs, omsetning, likviditet)
  * polymarket/historikk_<slug>.json  Polymarket CLOB API: daglig kurshistorikk for «Ja»-andelen

Rådataene lagres i data/prognose/usa-2028/raw/ (ikke sjekket inn) med SHA-256 og tidspunkt i kilder.json.
Skriptet kjøres daglig av .github/workflows/prognose_usa.yml.
"""
import datetime
import hashlib
import json
import pathlib
import sys
import time
import urllib.parse

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "frankrike_2027"))
from hent_data import fetch, price, GAMMA, CLOB  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parents[3] / "data" / "prognose" / "usa-2028" / "raw"
WIKI = {
    "nasjonal": "Nationwide_opinion_polling_for_the_2028_United_States_presidential_election",
    "delstater": "Statewide_opinion_polling_for_the_2028_United_States_presidential_election",
    "demokratene": "Nationwide_opinion_polling_for_the_2028_Democratic_Party_presidential_primaries",
    "republikanerne": "Nationwide_opinion_polling_for_the_2028_Republican_Party_presidential_primaries",
}
EVENTS = {
    "vinner": "presidential-election-winner-2028",
    "parti": "which-party-wins-2028-us-presidential-election",
    "dem": "democratic-presidential-nominee-2028",
    "rep": "republican-presidential-nominee-2028",
}
HISTORY_MIN = 0.02   # kurshistorikk for kandidater med minst 2 % sannsynlighet nå


def wiki_url(title):
    return "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": title, "action": "render"})


def main():
    (OUT / "polymarket").mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    for key, title in WIKI.items():
        save(f"wiki_{key}.html", fetch(wiki_url(title)), wiki_url(title))
    for slug in EVENTS.values():
        raw = fetch(GAMMA.format(slug))
        save(f"polymarket/{slug}.json", raw, GAMMA.format(slug))
        ev = json.loads(raw)[0]
        hist = {}
        for m in ev["markets"]:
            if m.get("closed") or price(m) < HISTORY_MIN:
                continue
            token = json.loads(m["clobTokenIds"])[0]
            hist[m["groupItemTitle"]] = json.loads(fetch(CLOB.format(token)))["history"]
            time.sleep(0.3)
        save(f"polymarket/historikk_{slug}.json", json.dumps(hist, separators=(",", ":")).encode(), CLOB.format("<token>"))
    meta = {"hentet": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "filer": files}
    (OUT / "kilder.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
