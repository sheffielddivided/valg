#!/usr/bin/env python3
"""Henter kommunetall for stortingsvalg 1945–2025 og grunnlaget for å regne dem om til
dagens kommuner.

  * SSB 08092: godkjente stemmer per parti og kommune (kommunene slik de var ved hvert valg)
  * SSB 08093: stemmeberettigede per kommune
  * SSB Klass 131: alle kommuneendringer 1945–2024 (sammenslåinger, delinger, nye nummer)
  * valgresultat.no 2025: hvilket valgdistrikt hver av dagens kommuner hører til

Lagres i data/norge/raw/kommuner/. Kjøretid: et par minutter (én SSB-spørring per valg).
"""
import json
import pathlib
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "norge" / "raw" / "kommuner"
PX = "https://data.ssb.no/api/v0/no/table/"
KLASS = "https://data.ssb.no/api/klass/v1/classifications/131/changes?from=1945-01-01&to=2024-01-02"
VALGRESULTAT = "https://valgresultat.no/api"
YEARS = [1945, 1949] + list(range(1953, 2026, 4))


def http(url, body=None):
    headers = {"Accept": "application/json"}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except Exception as err:  # noqa: BLE001
            if attempt == 4:
                raise
            wait = 5 * (attempt + 1)
            print(f"  feil ({err}), prøver igjen om {wait} s")
            time.sleep(wait)


def municipality_codes():
    meta = http(PX + "08092")
    region = next(v for v in meta["variables"] if v["code"] == "Region")
    return [c for c in region["values"] if c != "0" and not c.startswith("v")]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    codes = municipality_codes()
    print(f"{len(codes)} kommunekoder i SSB-tabellen")

    for y in YEARS:
        path = OUT / f"08092_{y}.json"
        if path.exists():
            continue
        q = {"query": [
            {"code": "Region", "selection": {"filter": "item", "values": codes}},
            {"code": "PolitParti", "selection": {"filter": "all", "values": ["*"]}},
            {"code": "ContentsCode", "selection": {"filter": "item", "values": ["Godkjente1"]}},
            {"code": "Tid", "selection": {"filter": "item", "values": [str(y)]}},
        ], "response": {"format": "json-stat2"}}
        path.write_text(json.dumps(http(PX + "08092", q), ensure_ascii=False))
        print(f"08092 {y} lagret")
        time.sleep(2)

    q = {"query": [{"code": "Region", "selection": {"filter": "item", "values": codes}}],
         "response": {"format": "json-stat2"}}
    (OUT / "08093_stemmeberettigede.json").write_text(json.dumps(http(PX + "08093", q), ensure_ascii=False))
    print("08093 lagret")

    (OUT / "klass131_endringer.json").write_text(json.dumps(http(KLASS), ensure_ascii=False, indent=0))
    print("Klass-endringer lagret")

    land = http(f"{VALGRESULTAT}/2025/st")
    membership = {}
    for d in land["_links"]["related"]:
        dist = http(VALGRESULTAT + d["href"])
        for k in dist["_links"]["related"]:
            membership[k["nr"]] = {"navn": k["navn"], "distrikt_nr": d["nr"], "distrikt": d["navn"]}
    (OUT / "valgdistrikt_kommuner_2025.json").write_text(json.dumps(membership, ensure_ascii=False, indent=1))
    print(f"Valgdistrikt for {len(membership)} kommuner lagret")


def compact():
    """Gjør de store JSON-stat-svarene om til kompakte CSV-filer (bare ikke-tomme celler)."""
    import csv
    sys.path.insert(0, str(pathlib.Path(__file__).parent))
    from jsonstat import load

    labels = {}
    with open(OUT / "08092_kommuner.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["aar", "kode", "parti", "stemmer"])
        for y in YEARS:
            src = OUT / f"08092_{y}.json"
            _, values, lab = load(src)
            labels.update(lab["Region"])
            for (reg, party, _c, yr), n in sorted(values.items()):
                if n:
                    w.writerow([yr, reg, party, n])
            src.unlink()
    (OUT / "regioner.json").write_text(json.dumps(labels, ensure_ascii=False, indent=0))
    src = OUT / "08093_stemmeberettigede.json"
    _, values, _ = load(src)
    with open(OUT / "08093_kommuner.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["aar", "kode", "stemmeberettigede"])
        for (reg, _c, yr), n in sorted(values.items()):
            if n:
                w.writerow([yr, reg, n])
    src.unlink()
    print("Komprimert til CSV")


if __name__ == "__main__":
    main()
    compact()
