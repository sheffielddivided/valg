#!/usr/bin/env python3
"""Henter målinger og markedskurser for presidentvalget i Frankrike 2027.

  * wikipedia.html       Wikipedia (CC BY-SA), «Opinion polling for the 2027 French presidential election»,
                         gjengitt HTML (action=render) med alle enkeltmålinger for første og andre runde
  * polymarket/<slug>.json            Polymarket Gamma API: markedene i hver hendelse (kurs, omsetning, likviditet)
  * polymarket/historikk_<slug>.json  Polymarket CLOB API: daglig kurshistorikk for «Ja»-andelen til kandidatene

Rådataene lagres i data/prognose/frankrike-2027/raw/ (ikke sjekket inn) med SHA-256 og tidspunkt i kilder.json.
Skriptet kjøres daglig av .github/workflows/prognose.yml.
"""
import datetime
import hashlib
import json
import pathlib
import time
import urllib.parse
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[3] / "data" / "prognose" / "frankrike-2027" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg; daglig henting)"}
WIKI = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode(
    {"title": "Opinion_polling_for_the_2027_French_presidential_election", "action": "render"})
GAMMA = "https://gamma-api.polymarket.com/events?slug={}"
CLOB = "https://clob.polymarket.com/prices-history?market={}&interval=max&fidelity=1440"
EVENTS = {
    "vinner": "next-french-presidential-election",
    "andre_runde": "next-french-presidential-election-who-will-advance-to-the-2nd-round",
    "forste_runde": "french-presidential-election-first-round-winner",
}
HISTORY_MIN = 0.02   # kurshistorikk for kandidater med minst 2 % sannsynlighet nå


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(url)


def price(m):
    """Sannsynlighet for «Ja»: midt mellom kjøps- og salgskurs, ellers siste handel."""
    try:
        bid, ask = float(m["bestBid"]), float(m["bestAsk"])
        if 0 < bid <= ask and ask - bid <= 0.1:
            return (bid + ask) / 2
    except (KeyError, TypeError, ValueError):
        pass
    try:
        return float(json.loads(m["outcomePrices"])[0])
    except (KeyError, TypeError, ValueError):
        return float(m.get("lastTradePrice") or 0)


def main():
    (OUT / "polymarket").mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    save("wikipedia.html", fetch(WIKI), WIKI)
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
