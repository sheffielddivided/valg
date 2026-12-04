#!/usr/bin/env python3
"""Bygger land/osterrike/data/*.json fra rådataene i data/osterrike/raw (se hent_data.py).

Nasjonalt 1919–2019: ParlGov (parlgov.org, CC BY-SA), stemmeandel og seter per parti, og stemmeberettigede, avgitte
og gyldige stemmer. Fra 1999 erstattes stemmeandelene med BMIs endelige tall; 2024 kommer bare fra BMI.
Delstater og regionalvalgkretser 1999–2024: BMIs endelige resultater (bmi_les.py). Regionalvalgkretsene ble lagt om
fra 43 til 39 i 2013, så kretsnivået tas med fra 2013.
Setekvoter: BMIs oversikt over valgkretsinndelingen (folketellingen 2021).
Setene per nivå i 2024: BMIs endelige mandatspeil (pdf, lest med pdftotext).
Kommuner 2013, 2017, 2019 og 2024: BMI. Wiens 23 bydeler slås sammen til én kommune (90001) som i GISCO-kartet, og
eldre kommuner summeres til inndelingen i 2024 med data/osterrike/kommunenokkel.json (lages av kartskriptet).
Forhåndsstemmer (Wahlkarten) telles på distrikts- eller kretsnivå og er ikke med i kommunetallene.

Utdata:
  land/osterrike/data/osterrike.json  nasjonale tall, delstater og regionalvalgkretser
  land/osterrike/data/kommuner.json   stemmer per parti per kommune (inndelingen i 2024) 2013, 2017, 2019 og 2024
"""
import collections
import csv
import html
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import bmi_les  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "osterrike" / "raw"
OUT = ROOT / "land" / "osterrike" / "data"

PARTIES = {
    "KPO": {"name": "KPÖ (kommunistene)", "short": "KPÖ", "color": "#8b0000"},
    "SPO": {"name": "SPÖ (sosialdemokratene, til 1945 SDAP)", "short": "SPÖ", "color": "#e31e24"},
    "GRUNE": {"name": "De grønne (Die Grünen; 1983 VGÖ og ALÖ)", "short": "Grüne", "color": "#56a619"},
    "JETZT": {"name": "Liste Pilz / JETZT", "short": "JETZT", "color": "#9aa6a6"},
    "LIF": {"name": "Liberales Forum", "short": "LIF", "color": "#f2a6c9"},
    "NEOS": {"name": "NEOS", "short": "NEOS", "color": "#e5007d"},
    "BIER": {"name": "Bierpartei", "short": "Bier", "color": "#d9a400"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#a3a3a3"},
    "OVP": {"name": "ÖVP (folkepartiet, til 1934 Christlichsoziale Partei)", "short": "ÖVP", "color": "#2bb5b8"},
    "TS": {"name": "Team Stronach", "short": "Stronach", "color": "#f6d000"},
    "HB": {"name": "Heimatblock (Heimwehr, 1930)", "short": "Heimatblock", "color": "#4d7a2c"},
    "NAT": {"name": "Tysknasjonale og bondepartier (Großdeutsche, Landbund m.fl., 1919–1930)", "short": "Tysknasjonale", "color": "#7a5230"},
    "BZO": {"name": "BZÖ", "short": "BZÖ", "color": "#ff8c00"},
    "FPO": {"name": "FPÖ (1949–1953 VdU/WdU)", "short": "FPÖ", "color": "#0056a2"},
}
ORDER = ["KPO", "SPO", "GRUNE", "JETZT", "LIF", "NEOS", "BIER", "OTH", "OVP", "TS", "HB", "NAT", "BZO", "FPO"]

PG = {"SPO": "SPO", "OVP": "OVP", "FPO": "FPO", "KPO": "KPO", "Gruene": "GRUNE", "VGO": "GRUNE", "ALO": "GRUNE", "LIF": "LIF",
      "BZO": "BZO", "TS": "TS", "NEOS": "NEOS", "PILZ": "JETZT", "HB": "HB",
      "DNP": "NAT", "GFOP": "NAT", "GDVP": "NAT", "L": "NAT", "WB": "NAT", "SBP": "NAT", "DVP": "NAT", "DD": "NAT", "NDP": "NAT",
      "BD": "NAT", "DNSAP": "NAT"}
BMI = {"SPÖ": "SPO", "ÖVP": "OVP", "FPÖ": "FPO", "GRÜNE": "GRUNE", "LIF": "LIF", "KPÖ": "KPO", "BZÖ": "BZO", "FRANK": "TS",
       "NEOS": "NEOS", "PILZ": "JETZT", "JETZT": "JETZT", "BIER": "BIER"}

STATES = {"1": "Burgenland", "2": "Kärnten", "3": "Niederösterreich", "4": "Oberösterreich", "5": "Salzburg",
          "6": "Steiermark", "7": "Tirol", "8": "Vorarlberg", "9": "Wien"}
# Setene 2024 (endelig mandatspeil, BMI). Kontrolleres mot pdf-en nedenfor.
SEATS_2024 = {"FPO": 57, "OVP": 51, "SPO": 41, "NEOS": 18, "GRUNE": 16}


def key_bmi(name):
    return BMI.get(name.strip(), "OTH")


def key_pg(short, year):
    if year == 1927 and short == "GDVP":
        return "OVP"  # Einheitsliste: kristelig-sosiale og Großdeutsche på felles liste
    if year == 1990 and short == "VGO":
        return "OTH"  # VGÖ stilte mot De grønne i 1990; i 1983 var VGÖ og ALÖ forløperne
    return PG.get(short, "OTH")


def add(a, b):
    for k, n in b.items():
        if n:
            a[k] = a.get(k, 0) + n
    return a


def national():
    pg = collections.defaultdict(list)
    for r in csv.DictReader(open(RAW / "parlgov_aut.csv", encoding="utf-8")):
        pg[int(r["election_date"][:4]), r["election_date"]].append(r)
    meta = {r["date"]: r for r in csv.DictReader(open(RAW / "parlgov_aut_valg.csv", encoding="utf-8"))}
    out = []
    for (year, date), rs in sorted(pg.items()):
        votes, seats, parties = {}, {}, []
        for r in rs:
            k = key_pg(r["party_name_short"], year)
            v = float(r["vote_share"]) if r["vote_share"] else 0
            s = int(r["seats"]) if r["seats"] else 0
            add(votes, {k: v})
            add(seats, {k: s})
            parties.append([r["party_name_short"], r["party_name_english"], v or None, s])
        rest = 100 - sum(votes.values())
        if rest > 0.05:  # stemmer ParlGov ikke fordeler på partier: småpartier, regnes som andre
            add(votes, {"OTH": rest})
        m = meta.get(date)
        el, cast, valid = (int(m["electorate"]), int(m["votes_cast"]), int(m["votes_valid"])) if m else (None, None, None)
        out.append({"year": year, "date": date, "votes": {k: round(v, 2) for k, v in votes.items()}, "seats": seats,
                    "seatsTotal": int(rs[0]["seats_total"]), "eligible": el, "cast": cast, "valid": valid,
                    "turnout": round(100 * cast / el, 2) if el else None, "invalid": round(100 * (cast - valid) / cast, 2) if cast else None,
                    "parties": parties, "source": "ParlGov"})
    return out


def states_regions():
    by_state, by_region, region_names, region_state, nat, raw_parties = {}, {}, {}, {}, {}, {}
    kommuner = {}
    for y in bmi_les.YEARS:
        rows, parties = bmi_les.read(y)
        raw_parties[y] = parties
        by_state[y], by_region[y] = {}, {}
        muni = {}
        for r in rows:
            votes = {}
            for p, n in r["v"].items():
                add(votes, {key_bmi(p): n})
            rec = {"votes": votes, "eligible": r["el"], "voters": r["cast"], "valid": r["valid"]}
            if r["kind"] == "AT":
                nat[y] = dict(rec, raw=r["v"])
            elif r["kind"] == "L":
                by_state[y][r["code"]] = rec
            elif r["kind"] == "R":
                if y >= 2013:
                    by_region[y][r["code"]] = rec
                    region_names[r["code"]] = r["name"]
                    region_state[r["code"]] = r["code"][0]
            elif r["kind"] == "G" and y >= 2013:
                code = "90001" if r["code"][0] == "9" else r["code"]
                m = muni.setdefault(code, {"n": "Wien" if code == "90001" else r["name"], "l": code[0], "v": {}, "vo": 0})
                add(m["v"], votes)
                m["vo"] += r["valid"]
        assert sum(s["valid"] for s in by_state[y].values()) == nat[y]["valid"], y
        if y >= 2013:
            assert len(by_region[y]) == 39 and sum(s["valid"] for s in by_region[y].values()) == nat[y]["valid"], y
            kommuner[y] = to_2024(y, muni)
    return by_state, by_region, region_names, region_state, nat, raw_parties, kommuner


def to_2024(y, muni):
    """Summerer kommunene til inndelingen i 2024 (se scripts/kart/bygg_osterrike_kart.mjs)."""
    key = json.loads((ROOT / "data" / "osterrike" / "kommunenokkel.json").read_text()).get(str(y), {})
    out = {}
    for code, m in muni.items():
        c = key.get(code, code)
        if c in out:
            add(out[c]["v"], m["v"])
            out[c]["vo"] += m["vo"]
            out[c]["k"] = out[c].get("k", 1) + 1
        else:
            out[c] = dict(m, v=dict(m["v"]))
    return out


def contingents():
    t = (RAW / "bmi" / "wahlkreiseinteilung.html").read_text(encoding="utf-8")
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t)))
    states = {}
    for name, n in re.findall(r"(\w+) Das Land ist wie folgt unterteilt: Es können \(maximal\) (\d+) Mandate", t):
        code = next(c for c, s in STATES.items() if s == name)
        states[code] = int(n)
    regions = {code: int(n) for code, n in re.findall(r"(\d[A-G]) [^0-9]+? (\d{1,2})(?= \d[A-G] | \w+ Das Land| Letzte)", t)}
    assert sum(states.values()) == 183 and sum(regions.values()) == 183 and len(regions) == 39, (states, regions)
    for s, n in states.items():
        assert sum(v for k, v in regions.items() if k[0] == s) == n, s
    return states, regions


def tiers_2024():
    """Leser mandatspeilet: seter per parti per delstat (1. og 2. nivå), per regionalkrets (1. nivå) og forbundsnivå."""
    txt = subprocess.run(["pdftotext", "-layout", str(RAW / "bmi" / "mandatsspiegel_2024.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    keys = ["FPO", "OVP", "SPO", "NEOS", "GRUNE"]
    nums = lambda s: dict(zip(keys, map(int, re.findall(r"\d+", s)[-5:])))
    out = {"state": {}, "region": {}, "federal": None, "total": None}
    for line in txt.splitlines():
        s = line.strip()
        if not s or "Gebiet" in s:
            continue
        if s.startswith("Österreich"):
            out["total"] = nums(s)
        elif s.startswith("drittes"):
            out["federal"] = nums(s)
        elif m := re.match(r"^(\d) ([A-G]) ", s):
            out["region"][m.group(1) + m.group(2)] = nums(s)
        elif m := re.match(r"^(\d) [A-ZÄÖÜ]{3}", s):
            out["state"][m.group(1)] = nums(s)
    assert out["total"] == SEATS_2024, out["total"]
    assert len(out["state"]) == 9 and len(out["region"]) == 39
    return out


def main():
    nat_pg = national()
    by_state, by_region, region_names, region_state, nat, raw_parties, kommuner = states_regions()
    elections = []
    for e in nat_pg:
        if e["year"] in nat:
            n = nat[e["year"]]
            assert n["eligible"] == e["eligible"] and n["valid"] == e["valid"], e["year"]
            e["votes"] = {k: round(100 * v / n["valid"], 2) for k, v in n["votes"].items()}
            e["source"] = "ParlGov (seter), BMI (stemmer)"
        elections.append(e)
    n = nat[2024]
    elections.append({"year": 2024, "date": "2024-09-29", "votes": {k: round(100 * v / n["valid"], 2) for k, v in n["votes"].items()},
                      "seats": SEATS_2024, "seatsTotal": 183, "eligible": n["eligible"], "cast": n["voters"], "valid": n["valid"],
                      "turnout": round(100 * n["voters"] / n["eligible"], 2), "invalid": round(100 * (n["voters"] - n["valid"]) / n["voters"], 2),
                      "parties": [[p, p, round(100 * v / n["valid"], 2), SEATS_2024.get(key_bmi(p), 0)] for p, v in sorted(n["raw"].items(), key=lambda x: -x[1])],
                      "source": "BMI"})
    for e in elections:
        assert sum(e["seats"].values()) == e["seatsTotal"], e["year"]
    # stemmetall per parti nasjonalt fra BMI (1999–2024), til simulatoren
    votes = {y: n["votes"] for y, n in nat.items()}
    sc, rc = contingents()
    data = {
        "parties": PARTIES, "order": ORDER, "states": STATES, "stateSeats": sc,
        "regions": region_names, "regionState": region_state, "regionSeats": rc,
        "elections": elections, "votes": votes, "rawParties": raw_parties,
        "byState": by_state, "byRegion": {y: r for y, r in by_region.items() if r}, "tiers2024": tiers_2024(),
    }
    for y, m in kommuner.items():
        if y != 2024:  # navnene står i 2024-tallene; eldre år er summert til 2024-inndelingen
            for x in m.values():
                del x["n"]
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "osterrike.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kommuner, ensure_ascii=False, separators=(",", ":")))
    print("valg", len(elections), "kommuner", {y: len(m) for y, m in kommuner.items()})


if __name__ == "__main__":
    main()
