#!/usr/bin/env python3
"""Bygger land/storbritannia/data/uk.json og sekskantkartene fra rådata i data/storbritannia/raw/.

Valg 1950–2005 bygger på Commons Librarys historiske datasett. Der er partiene samlet i
fem grupper: Con, Lab, Lib/LD, nasjonalister (SNP i Skottland, Plaid Cymru i Wales) og
andre. «Andre» i Nord-Irland føres som egen gruppe (NIO). Fra 2010 brukes de detaljerte
filene med alle store partier.

Kjør: python3 scripts/storbritannia/bygg_data.py
"""
import csv
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "storbritannia" / "raw"
OUT = ROOT / "land" / "storbritannia" / "data"

ELECTIONS = ["1950", "1951", "1955", "1959", "1964", "1966", "1970", "1974F", "1974O", "1979",
             "1983", "1987", "1992", "1997", "2001", "2005", "2010", "2015", "2017", "2019", "2024"]
DETAILED = {"2010", "2015", "2017", "2019", "2024"}
DATES = {"1950": "1950-02-23", "1951": "1951-10-25", "1955": "1955-05-26", "1959": "1959-10-08",
         "1964": "1964-10-15", "1966": "1966-03-31", "1970": "1970-06-18", "1974F": "1974-02-28",
         "1974O": "1974-10-10", "1979": "1979-05-03", "1983": "1983-06-09", "1987": "1987-06-11",
         "1992": "1992-04-09", "1997": "1997-05-01", "2001": "2001-06-07", "2005": "2005-05-05",
         "2010": "2010-05-06", "2015": "2015-05-07", "2017": "2017-06-08", "2019": "2019-12-12",
         "2024": "2024-07-04"}

REGIONS = {
    "NE": "Nordaust-England", "NW": "Nordvest-England", "YH": "Yorkshire og Humber",
    "EM": "East Midlands", "WM": "West Midlands", "EE": "Øst-England", "LON": "London",
    "SE": "Sørøst-England", "SW": "Sørvest-England", "WAL": "Wales", "SCO": "Skottland",
    "NI": "Nord-Irland",
}
REGION_IN = {
    "north east": "NE", "north west": "NW", "yorkshire and the humber": "YH",
    "yorkshire & the humber": "YH", "east midlands": "EM", "west midlands": "WM",
    "eastern": "EE", "east of england": "EE", "london": "LON", "south east": "SE",
    "south west": "SW", "wales": "WAL", "scotland": "SCO", "northern ireland": "NI",
}
NATION = {"WAL": "Wales", "SCO": "Skottland", "NI": "Nord-Irland"}

PARTIES = {
    # nøkkel: (navn, kort, farge, familie)
    "SF": ("Sinn Féin", "SF", "#2f8a57", "NI"),
    "LAB": ("Labour", "Lab", "#e4003b", "LAB"),
    "SNP": ("Scottish National Party", "SNP", "#f2c500", "SNP"),
    "PC": ("Plaid Cymru", "PC", "#2f9e6a", "PC"),
    "GRN": ("Green Party", "Grønne", "#6ab023", "GRN"),
    "SDLP": ("Social Democratic and Labour Party", "SDLP", "#6d9f3c", "NI"),
    "LIB": ("Liberal / Alliansen / Liberal Democrats", "LD", "#f6a01a", "LIB"),
    "APNI": ("Alliance Party (NI)", "APNI", "#d6b81c", "NI"),
    "OTH": ("Andre og uavhengige", "Andre", "#9a9a9a", "OTH"),
    "NIO": ("Nordirske partier (før 2010)", "NI-partier", "#7a8b8f", "NI"),
    "UUP": ("Ulster Unionist Party", "UUP", "#48a5ee", "NI"),
    "DUP": ("Democratic Unionist Party", "DUP", "#b8312f", "NI"),
    "CON": ("Conservative", "Con", "#0087dc", "CON"),
    "REF": ("UKIP / Brexit Party / Reform UK", "Reform", "#12b6cf", "REF"),
}
ORDER = list(PARTIES)
FAMILIES = {
    "LAB": ("Labour", "Lab", "#e4003b"), "CON": ("Conservative", "Con", "#0087dc"),
    "LIB": ("Liberale / LD", "LD", "#f6a01a"), "SNP": ("SNP", "SNP", "#f2c500"),
    "PC": ("Plaid Cymru", "PC", "#2f9e6a"), "REF": ("UKIP / Brexit / Reform", "Reform", "#12b6cf"),
    "GRN": ("Grønne", "Grønne", "#6ab023"), "NI": ("Nordirske partier", "NI", "#7a8b8f"),
    "OTH": ("Andre", "Andre", "#9a9a9a"),
}
DETAIL_COLS = {"Con": "CON", "Lab": "LAB", "LD": "LIB", "UKIP": "REF", "BRX": "REF", "RUK": "REF",
               "Green": "GRN", "SNP": "SNP", "PC": "PC", "DUP": "DUP", "SF": "SF", "SDLP": "SDLP",
               "UUP": "UUP", "UUP (as UCUNF)": "UUP", "APNI": "APNI", "All other candidates": "OTH"}
WINNER = {"Con": "CON", "Lab": "LAB", "LD": "LIB", "UKIP": "REF", "RUK": "REF", "Green": "GRN",
          "SNP": "SNP", "PC": "PC", "DUP": "DUP", "SF": "SF", "SDLP": "SDLP", "UUP": "UUP",
          "APNI": "APNI", "Spk": "OTH", "Ind": "OTH", "TUV": "OTH"}


def region(name):
    key = name.strip().lower()
    if key not in REGION_IN:
        raise SystemExit(f"Ukjent region: {name!r}")
    return REGION_IN[key]


def num(v):
    v = (v or "").strip()
    return None if v in ("", "NA") else int(float(v))


def historic():
    out = {}
    with open(RAW / "1918-2019election_results.csv", encoding="latin-1") as f:
        for r in csv.DictReader(f):
            e = r["election"]
            if e not in ELECTIONS or e in DETAILED:
                continue
            reg = region(r["country.region"])
            groups = {"CON": r["con_votes"], "LAB": r["lab_votes"], "LIB": r["lib_votes"],
                      "SNP" if reg == "SCO" else "PC": r["natSW_votes"],
                      "NIO" if reg == "NI" else "OTH": r["oth_votes"]}
            # 1950–51: Commons Librarys fil fører Conservatives allierte (National Liberal and
            # Conservative) og enkelte Labour-kandidater under «andre». Der Con eller Lab mangler
            # og «andre» har minst 25 prosent, flyttes stemmene til partiet som mangler.
            if e in ("1950", "1951") and reg != "NI":
                total = sum(n for n in (num(v) for v in groups.values()) if n and n > 0)
                oth = num(groups.get("OTH"))
                if oth and total and oth / total >= 0.25:
                    if num(groups["CON"]) is None:
                        groups["CON"], groups["OTH"] = groups["OTH"], "NA"
                    elif num(groups["LAB"]) is None:
                        groups["LAB"], groups["OTH"] = groups["OTH"], "NA"
            votes, unopposed = {}, None
            for k, v in groups.items():
                n = num(v)
                if n == -1:
                    unopposed = k
                elif n:
                    votes[k] = n
            winner = unopposed or max(votes, key=votes.get)
            out.setdefault(e, []).append({
                "id": r["constituency_id"] or "", "name": r["constituency_name"].strip(), "region": reg,
                "electorate": num(r["electorate"]) or 0, "votes": votes, "winner": winner,
                "unopposed": bool(unopposed),
            })
    return out


def detailed(year):
    rows = []
    with open(RAW / f"HoC-GE{year}-results-by-constituency.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            votes = {}
            for col, key in DETAIL_COLS.items():
                n = num(r.get(col))
                if n:
                    votes[key] = votes.get(key, 0) + n
            w = r["First party"].strip()
            if w not in WINNER:
                raise SystemExit(f"{year}: ukjent vinnerparti {w!r}")
            rows.append({"id": r["ONS ID"], "name": r["Constituency name"].strip(), "region": region(r["Region name"]),
                         "electorate": num(r["Electorate"]) or 0, "votes": votes, "winner": WINNER[w],
                         "unopposed": False})
    return rows


def compact(e, rows):
    parties = [p for p in ORDER if any(p in r["votes"] or r["winner"] == p for r in rows)]
    idx = {p: i for i, p in enumerate(parties)}
    data = []
    for r in rows:
        data.append([r["id"], r["name"], r["region"], r["electorate"], idx[r["winner"]], int(r["unopposed"])]
                    + [r["votes"].get(p, 0) for p in parties])
    label = {"1974F": "feb. 1974", "1974O": "okt. 1974"}.get(e, e)
    return {"id": e, "label": label, "date": DATES[e], "detailed": e in DETAILED, "seats": len(rows),
            "parties": parties, "columns": ["id", "navn", "region", "velgere", "vinner", "uten_motkandidat"],
            "rows": data}


def hexes(name):
    src = json.loads((RAW / name).read_text(encoding="utf-8"))
    return {"layout": src["layout"], "hexes": {k: [v["q"], v["r"]] for k, v in src["hexes"].items()}}


def main():
    hist = historic()
    elections = []
    for e in ELECTIONS:
        rows = detailed(e) if e in DETAILED else hist[e]
        elections.append(compact(e, rows))
        seats = {}
        for r in rows:
            seats[r["winner"]] = seats.get(r["winner"], 0) + 1
        print(e, len(rows), dict(sorted(seats.items(), key=lambda kv: -kv[1])))
    out = {
        "source": "House of Commons Library: General election results 1918–2019 (CBP-8647) og resultater per valgkrets 2010–2024. Open Parliament Licence.",
        "parties": {k: {"name": v[0], "short": v[1], "color": v[2], "family": v[3]} for k, v in PARTIES.items()},
        "order": ORDER,
        "families": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in FAMILIES.items()},
        "familyOrder": ["LAB", "SNP", "PC", "GRN", "LIB", "NI", "OTH", "CON", "REF"],
        "regions": REGIONS,
        "nations": NATION,
        "elections": elections,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "uk.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    (OUT / "hex-2010.json").write_text(json.dumps(hexes("hex-2010.hexjson"), separators=(",", ":")))
    (OUT / "hex-2024.json").write_text(json.dumps(hexes("hex-2024.hexjson"), separators=(",", ":")))
    print(f"Skrev uk.json ({(OUT / 'uk.json').stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
