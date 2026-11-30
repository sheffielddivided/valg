#!/usr/bin/env python3
"""Bygger land/tyskland/data/tyskland.json og valgkretsdata for kartet.

* 1949–2025: første- og annenstemmer og mandater (totalt, valgkrets, liste) per parti for hele
  landet og hver delstat (Bundeswahlleiterin, «btw_ab49_datenbank_ergebnisse»).
* 2021 og 2025 per valgkrets (2021 omregnet til 2025-kretsene av Bundeswahlleiterin), med
  informasjon om hvilke kretsvinnere som fikk mandat i 2025.

Kjør: python3 scripts/tyskland/hent_data.py && python3 scripts/tyskland/bygg_data.py
"""
import csv
import io
import json
import pathlib
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "tyskland" / "raw"
OUT = ROOT / "land" / "tyskland" / "data"

PARTIES = {
    # nøkkel: (navn, kort, farge)
    "LINKE": ("Die Linke (PDS til 2005)", "Linke", "#be3075"),
    "BSW": ("Bündnis Sahra Wagenknecht", "BSW", "#7d254f"),
    "KPD": ("KPD / DKP", "KPD", "#8b0000"),
    "SPD": ("SPD", "SPD", "#e3000f"),
    "GRUENE": ("Bündnis 90/Die Grünen", "Grüne", "#1aa037"),
    "SSW": ("SSW", "SSW", "#003c8f"),
    "FDP": ("FDP", "FDP", "#e5c300"),
    "CDU": ("CDU", "CDU", "#2b2b2b"),
    "CSU": ("CSU", "CSU", "#0080c8"),
    "ZENTRUM": ("Zentrum", "Z", "#606060"),
    "DP": ("Deutsche Partei", "DP", "#8a6d3b"),
    "BHE": ("GB/BHE", "BHE", "#b49a5e"),
    "BP": ("Bayernpartei", "BP", "#5fa8d3"),
    "WAV": ("WAV", "WAV", "#a08060"),
    "FW": ("Freie Wähler", "FW", "#ff8c00"),
    "AFD": ("AfD", "AfD", "#009ee0"),
    "NPD": ("NPD / DRP / Die Heimat", "NPD", "#6b4c2a"),
    "REP": ("Die Republikaner", "REP", "#7a5c3a"),
    "andre": ("Andre", "Andre", "#9a9a9a"),
}
ORDER = list(PARTIES)
MAP = {
    "Die Linke": "LINKE", "PDS": "LINKE", "DIE LINKE": "LINKE", "BSW": "BSW", "KPD": "KPD", "DKP": "KPD",
    "SPD": "SPD", "GRÜNE": "GRUENE", "B90/Gr": "GRUENE", "Bündnis 90/Die Grünen": "GRUENE", "SSW": "SSW",
    "FDP": "FDP", "CDU": "CDU", "CSU": "CSU", "Zentrum": "ZENTRUM", "ZENTRUM": "ZENTRUM", "DP": "DP",
    "GB/BHE": "BHE", "BHE": "BHE", "BP": "BP", "WAV": "WAV", "FREIE WÄHLER": "FW", "FW": "FW", "AfD": "AFD",
    "NPD": "NPD", "DRP": "NPD", "HEIMAT": "NPD", "Die Heimat": "NPD", "REP": "REP", "DIE REPUBLIKANER": "REP",
}
LAND = ["Baden-Württemberg", "Bayern", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hessen", "Mecklenburg-Vorpommern",
        "Niedersachsen", "Nordrhein-Westfalen", "Rheinland-Pfalz", "Saarland", "Sachsen", "Sachsen-Anhalt",
        "Schleswig-Holstein", "Thüringen"]
NOMINAL = {1949: 400, 1953: 484, 1957: 494, 1961: 494, 1965: 496, 1969: 496, 1972: 496, 1976: 496, 1980: 496,
           1983: 496, 1987: 496, 1990: 656, 1994: 656, 1998: 656, 2002: 598, 2005: 598, 2009: 598, 2013: 598,
           2017: 598, 2021: 598, 2025: 630}


def num(s):
    s = (s or "").strip().replace(".", "").replace(" ", "")
    if s in ("", "–", "-", "x", "."):
        return 0
    try:
        return int(s)
    except ValueError:
        return 0


def key(name):
    name = name.strip()
    return MAP.get(name, "andre")


def parse_db():
    txt = (RAW / "btw_ab49_datenbank_ergebnisse.csv").read_text(encoding="utf-8-sig")
    rows = [r for r in csv.reader(io.StringIO(txt), delimiter=";") if r and not r[0].startswith("#")]
    h0 = [x.replace("\n", " ").replace("- ", "-").strip() for x in rows[0]]
    h1 = [x.strip() for x in rows[1]]
    h2 = [x.strip() for x in rows[2]]
    cols = {}
    for i, (a, b, c) in enumerate(zip(h0, h1, h2)):
        cols[(a, b, c)] = cols.get((a, b, c), i)  # første forekomst
    elections = defaultdict(lambda: {"votes2": defaultdict(dict), "votes1": defaultdict(dict), "seats": defaultdict(dict),
                                     "seatsWk": defaultdict(dict), "seatsList": defaultdict(dict), "meta": {}})
    regions = ["Deutschland"] + LAND
    for r in rows[3:]:
        name, year = r[0].strip(), r[1].strip()
        if not year.isdigit():
            continue
        e = elections[int(year)]
        if name in ("Wahlberechtigte", "Wählende", "ungültige Stimmen", "gültige Stimmen/Sitze insgesamt"):
            e["meta"][name] = {reg: num(r[cols[(reg, "Zweitstimmen", "Anzahl")]]) for reg in regions}
            if name.startswith("gültige"):
                e["meta"]["seatsTotal"] = num(r[cols[("Deutschland", "Sitze ohne Abgeordnete BE", "Gesamt")]])
                e["meta"]["seatsTotalBE"] = num(r[cols[("Deutschland", "Sitze einschl. Abgeordnete BE", "Gesamt")]])
            continue
        k = key(name)
        for reg in regions:
            v2 = num(r[cols[(reg, "Zweitstimmen", "Anzahl")]])
            v1 = num(r[cols[(reg, "Erststimmen", "Anzahl")]])
            if v2:
                e["votes2"][reg][k] = e["votes2"][reg].get(k, 0) + v2
            if v1:
                e["votes1"][reg][k] = e["votes1"][reg].get(k, 0) + v1
            if reg == "Deutschland":
                s = num(r[cols[("Deutschland", "Sitze ohne Abgeordnete BE", "Gesamt")]])
                wk = num(r[cols[("Deutschland", "Sitze ohne Abgeordnete BE", "Wahlkreis")]])
                ls = num(r[cols[("Deutschland", "Sitze ohne Abgeordnete BE", "Landesliste")]])
            else:
                s = num(r[cols[(reg, "Sitze", "Gesamt")]])
                wk = num(r[cols[(reg, "Sitze", "Wahlkreis")]])
                ls = num(r[cols[(reg, "Sitze", "Landesliste")]])
            for store, n in (("seats", s), ("seatsWk", wk), ("seatsList", ls)):
                if n:
                    e[store][reg][k] = e[store][reg].get(k, 0) + n
    return elections


def parse_kerg2_2025():
    txt = (RAW / "btw25_kerg2.csv").read_text(encoding="utf-8-sig")
    lines = txt.splitlines()
    start = next(i for i, l in enumerate(lines) if l.startswith("Wahlart;"))
    out = defaultdict(lambda: {"v1": {}, "v2": {}, "winner": None, "elected": None})
    meta = {}
    for r in csv.DictReader(io.StringIO("\n".join(lines[start:])), delimiter=";"):
        if r["Gebietsart"] != "Wahlkreis":
            continue
        wk = r["Gebietsnummer"].zfill(3)
        if r["Gruppenart"] == "System-Gruppe":
            if r["Gruppenname"] == "Wahlberechtigte":
                meta.setdefault(wk, {})["eligible"] = num(r["Anzahl"])
            if r["Gruppenname"] == "Gültige" and r["Stimme"] == "2":
                meta.setdefault(wk, {})["valid2"] = num(r["Anzahl"])
            if r["Gruppenname"] == "Gültige" and r["Stimme"] == "1":
                meta.setdefault(wk, {})["valid1"] = num(r["Anzahl"])
            continue
        if r["Gruppenart"] not in ("Partei", "Einzelbewerber", "Wählergruppe"):
            continue
        k = key(r["Gruppenname"])
        n = num(r["Anzahl"])
        if not n:
            continue
        d = out[wk]["v1" if r["Stimme"] == "1" else "v2"]
        d[k] = d.get(k, 0) + n
        # «Gewählt» angir partiet til den valgte kretskandidaten, eller «–» hvis ingen ble valgt.
        g = (r.get("Gewählt") or "").strip()
        if r["Stimme"] == "1" and g and g != "–":
            out[wk]["elected"] = key(g)
    for wk, d in out.items():
        d["winner"] = max(d["v1"], key=d["v1"].get)
        d.update(meta.get(wk, {}))
    return out


def parse_2021_on_2025():
    txt = (RAW / "btwkr25_umrechnung_btw21.csv").read_text(encoding="utf-8-sig")
    rows = [r for r in csv.reader(io.StringIO(txt), delimiter=";") if r and not r[0].startswith("#")]
    head = rows[0]
    sub = rows[1] if not rows[1][0].strip().isdigit() else None
    data_rows = rows[2:] if sub else rows[1:]
    out = {}
    for r in data_rows:
        if not r[0].strip().isdigit() or int(r[0]) > 299:  # rader over 299 er summer for delstater
            continue
        wk = r[0].strip().zfill(3)
        v1, v2 = {}, {}
        seen = defaultdict(int)
        for i, col in enumerate(head):
            if i < 13 or not col.strip():
                continue
            seen[col] += 1
            target = v1 if seen[col] == 1 else v2
            n = num(r[i])
            if n:
                k = key(col)
                target[k] = target.get(k, 0) + n
        out[wk] = {"v1": v1, "v2": v2, "winner": max(v1, key=v1.get) if v1 else None, "elected": None,
                   "eligible": num(r[3])}
    return out


def main():
    db = parse_db()
    elections = []
    for year in sorted(db):
        e = db[year]
        nat = {k: v for k, v in e["votes2"]["Deutschland"].items()}
        seats = dict(e["seats"]["Deutschland"])
        assert sum(seats.values()) == e["meta"]["seatsTotal"], (year, sum(seats.values()), e["meta"]["seatsTotal"])
        elections.append({
            "year": year, "nominal": NOMINAL[year], "seatsTotal": e["meta"]["seatsTotal"], "seatsTotalBE": e["meta"]["seatsTotalBE"],
            "eligible": e["meta"]["Wahlberechtigte"]["Deutschland"], "voters": e["meta"]["Wählende"]["Deutschland"],
            "valid2": e["meta"]["gültige Stimmen/Sitze insgesamt"]["Deutschland"],
            "votes2": nat, "votes1": dict(e["votes1"]["Deutschland"]), "seats": seats,
            "seatsWk": dict(e["seatsWk"]["Deutschland"]), "seatsList": dict(e["seatsList"]["Deutschland"]),
            "lander": {l: {"votes2": dict(e["votes2"][l]), "seats": dict(e["seats"][l]), "seatsWk": dict(e["seatsWk"][l]),
                           "valid2": e["meta"]["gültige Stimmen/Sitze insgesamt"][l], "eligible": e["meta"]["Wahlberechtigte"][l]}
                       for l in LAND if e["meta"]["Wahlberechtigte"][l]},
        })
        print(year, e["meta"]["seatsTotal"], {k: v for k, v in sorted(seats.items(), key=lambda kv: -kv[1])})

    names = {}
    for r in csv.reader(io.StringIO((RAW / "btw25_wahlkreisnamen_utf8.csv").read_text(encoding="utf-8-sig")), delimiter=";"):
        if r and r[0].strip().isdigit():
            names[r[0].strip().zfill(3)] = {"navn": r[1].strip(), "land": r[2].strip() if len(r) > 2 else ""}
    wk = {"names": names, "2025": parse_kerg2_2025(), "2021": parse_2021_on_2025()}
    orphans = [k for k, d in wk["2025"].items() if d["elected"] is None]
    print(f"2025: {len(wk['2025'])} kretser, {len(orphans)} kretsvinnere uten mandat")

    out = {
        "source": "Die Bundeswahlleiterin (Datenlizenz Deutschland – Namensnennung – 2.0).",
        "parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIES.items()},
        "order": ORDER,
        "lander": LAND,
        "elections": elections,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "tyskland.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    (OUT / "valgkretser.json").write_text(json.dumps(wk, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev tyskland.json ({(OUT / 'tyskland.json').stat().st_size // 1024} kB) og valgkretser.json "
          f"({(OUT / 'valgkretser.json').stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
