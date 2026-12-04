#!/usr/bin/env python3
"""Bygger land/sveits/data/*.json fra rådataene i data/sveits/raw (se hent_data.py).

Nasjonalt 1902–1967: ParlGov (parlgov.org, CC BY-SA), stemmeandel og seter per parti, og stemmeberettigede, avgitte
og gyldige stemmer.
Nasjonalt og per kanton 1971–2023: Bundesamt für Statistik (BFS). Partistyrken er BFS' «fiktive velgere»
(partistemmene delt på antall seter i kantonen), som gjør kantoner med ulikt antall stemmer per velger sammenlignbare.
Setene per parti og kanton er antall valgte. Stemmeberettigede, velgere og gyldige stemmesedler: BFS.
Kommuner 1971–2023: BFS, partistemmer per kommune med dagens kommuneinndeling. Andelene lagres i promille.
Kantoner uten avstemning (stille valg, like mange kandidater som seter) er merket med tacit.

Utdata:
  land/sveits/data/sveits.json    nasjonale tall og kantonene 1971–2023
  land/sveits/data/kommuner.json  navn og kanton per kommune, og per år stemmeberettigede, velgere og partiandeler (promille)
"""
import collections
import csv
import itertools
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "sveits" / "raw"
OUT = ROOT / "land" / "sveits" / "data"
YEARS = ["1971", "1975", "1979", "1983", "1987", "1991", "1995", "1999", "2003", "2007", "2011", "2015", "2019", "2023"]

PARTIES = {
    "ALT": {"name": "Ytre venstre (PdA, POCH, Solidarités, PSA)", "short": "Ytre v.", "color": "#a3001b"},
    "SP": {"name": "SP (sosialdemokratene)", "short": "SP", "color": "#e3001b"},
    "GRUNE": {"name": "De grønne (inkl. grønn-alternative lister)", "short": "Grüne", "color": "#84b414"},
    "GLP": {"name": "Grünliberale (GLP)", "short": "GLP", "color": "#c4d600"},
    "EVP": {"name": "EVP (evangeliske)", "short": "EVP", "color": "#f2c200"},
    "CSP": {"name": "Kristelig-sosiale (CSP)", "short": "CSP", "color": "#2fa0a0"},
    "LDU": {"name": "Landesring der Unabhängigen (LdU)", "short": "LdU", "color": "#b07ac0"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#a3a3a3"},
    "MITTE": {"name": "Die Mitte (til 2020 CVP, før 1957 Katholisch-Konservative)", "short": "Mitte", "color": "#f28c00"},
    "BDP": {"name": "BDP (2008–2020)", "short": "BDP", "color": "#ffd200"},
    "LPS": {"name": "Liberale (LPS, til 2009)", "short": "LPS", "color": "#5b8fd6"},
    "FDP": {"name": "FDP (Freisinn, fra 2009 FDP.Die Liberalen)", "short": "FDP", "color": "#0e52a0"},
    "SVP": {"name": "SVP (til 1971 BGB, bonde- og borgerpartiet)", "short": "SVP", "color": "#3f8b3a"},
    "EDU": {"name": "EDU (føderal-demokratisk union)", "short": "EDU", "color": "#7a5a2b"},
    "LEGA": {"name": "Lega dei Ticinesi og MCR (Genève)", "short": "Lega/MCR", "color": "#5a4a8a"},
    "NR": {"name": "Nasjonal høyre (SD, Republikaner, Autopartei/FPS)", "short": "SD/FPS", "color": "#7a2e2e"},
}
ORDER = ["ALT", "SP", "GRUNE", "GLP", "EVP", "CSP", "LDU", "OTH", "MITTE", "BDP", "LPS", "FDP", "SVP", "EDU", "LEGA", "NR"]

# BFS-partikoder -> nøkkel
BFS = {"1": "FDP", "34": "MITTE", "2": "MITTE", "3": "SP", "4": "SVP", "5": "LPS", "7": "EVP", "8": "CSP", "31": "GLP",
       "9": "ALT", "27": "ALT", "11": "ALT", "10": "ALT", "12": "GRUNE", "13": "GRUNE", "15": "NR", "14": "NR", "17": "NR",
       "16": "EDU", "18": "LEGA", "33": "LEGA", "32": "BDP", "6": "LDU", "26": "OTH", "35": "OTH"}
PG = {"FDP-PRD": "FDP", "KK/CVP": "MITTE", "SP-PS": "SP", "SVP-UDC": "SVP", "LPS": "LPS", "PdA": "ALT", "KPS": "ALT",
      "EVP-PEP": "EVP", "LdU-ADI": "LDU", "NA|SD": "NR", "RB": "NR", "CsP-PCS": "CSP"}

CANTONS = {"ZH": "Zürich", "BE": "Bern", "LU": "Luzern", "UR": "Uri", "SZ": "Schwyz", "OW": "Obwalden", "NW": "Nidwalden",
           "GL": "Glarus", "ZG": "Zug", "FR": "Fribourg", "SO": "Solothurn", "BS": "Basel-Stadt", "BL": "Basel-Landschaft",
           "SH": "Schaffhausen", "AR": "Appenzell Ausserrhoden", "AI": "Appenzell Innerrhoden", "SG": "St. Gallen",
           "GR": "Graubünden", "AG": "Aargau", "TG": "Thurgau", "TI": "Ticino", "VD": "Vaud", "VS": "Valais", "NE": "Neuchâtel",
           "GE": "Genève", "JU": "Jura"}
# språkregion etter flertallsspråket i kantonen
LANG = {c: "D" for c in CANTONS} | {"FR": "F", "VD": "F", "VS": "F", "NE": "F", "GE": "F", "JU": "F", "TI": "I"}
# kantonsnummer (første siffer i BFS' distriktskode 00kk..) -> forkortelse
KNR = {i + 1: c for i, c in enumerate(CANTONS)}


def key(p, y):
    """BFS-partikode -> nøkkel. LPS gikk inn i FDP i 2009; BFS regner Basels LDP som FDP nasjonalt, men LPS i kantonen."""
    k = BFS[p]
    return "FDP" if k == "LPS" and int(y) >= 2011 else k


def jstat(path):
    d = json.loads(path.read_text())
    cats = []
    for k in d["id"]:
        idx = d["dimension"][k]["category"]["index"]
        cats.append(sorted(idx, key=idx.get) if isinstance(idx, dict) else idx)
    vals = d["value"]
    out = {}
    for i, combo in enumerate(itertools.product(*cats)):
        v = vals[i] if isinstance(vals, list) else vals.get(str(i))
        if v is not None:
            out[combo] = v
    labels = {k: d["dimension"][k]["category"].get("label", {}) for k in d["id"]}
    return out, labels, cats


def add(a, b):
    for k, n in b.items():
        if n:
            a[k] = a.get(k, 0) + n
    return a


def national_pg():
    pg = collections.defaultdict(list)
    for r in csv.DictReader(open(RAW / "parlgov_che.csv", encoding="utf-8")):
        if "1900" <= r["election_date"] < "1971":
            pg[int(r["election_date"][:4]), r["election_date"]].append(r)
    meta = {r["date"]: r for r in csv.DictReader(open(RAW / "parlgov_che_valg.csv", encoding="utf-8"))}
    out = []
    for (year, date), rs in sorted(pg.items()):
        votes, seats, parties = {}, {}, []
        for r in rs:
            k = PG.get(r["party_name_short"], "OTH")
            v = float(r["vote_share"]) if r["vote_share"] else 0
            s = int(r["seats"]) if r["seats"] else 0
            add(votes, {k: v})
            add(seats, {k: s})
            parties.append([r["party_name_short"], r["party_name_english"], v or None, s])
        rest = 100 - sum(votes.values())
        if rest > 0.05:  # stemmer ParlGov ikke fordeler på partier: regnes som andre
            add(votes, {"OTH": rest})
        m = meta.get(date)
        el = int(m["electorate"]) if m and m["electorate"] else None
        cast = int(m["votes_cast"] or m["votes_valid"]) if el else None  # før 1919 bare gyldige stemmer
        out.append({"year": year, "date": date, "votes": {k: round(v, 2) for k, v in votes.items()}, "seats": seats,
                    "seatsTotal": int(rs[0]["seats_total"]), "eligible": el, "cast": cast,
                    "turnout": round(100 * cast / el, 2) if el else None, "parties": parties, "source": "ParlGov"})
    return out


def bfs():
    v104, lab104, _ = jstat(RAW / "bfs" / "104.json")
    s103, lab103, _ = jstat(RAW / "bfs" / "103.json")
    by_canton, nat = {}, {}
    for y in YEARS:
        part = {}
        for c in ["CH", *CANTONS]:
            votes, fict, seats = {}, {}, {}
            for p in lab104["Partei"]:
                k = key(p, y)
                add(votes, {k: v104.get((c, y, p, "1")) or 0})
                add(fict, {k: v104.get((c, y, p, "2")) or 0})
            for p in lab103["Partei"]:
                if p == "0":
                    continue
                add(seats, {key(p, y): int(s103.get((c, y, p, "Z", "2")) or 0)})
            total = int(s103.get((c, y, "0", "Z", "2")) or 0)
            if not total:
                continue  # Jura før 1979
            assert sum(seats.values()) == total, (y, c, seats, total)
            part[c] = {"votes": {k: int(round(n)) for k, n in votes.items()}, "fict": {k: round(n, 1) for k, n in fict.items()}, "seats": seats}
            if not votes:
                part[c]["tacit"] = True  # stille valg: like mange kandidater som seter, ingen avstemning
        t, _, _ = jstat(RAW / "bfs" / f"101_{y}.json")
        for c, d in part.items():
            g = lambda e: int(t[(c, y, e)]) if t.get((c, y, e)) is not None else None  # noqa: E731
            d["eligible"], d["voters"], d["valid"], d["blank"], d["invalid"] = g("1"), g("2"), g("6"), g("4") or 0, g("5") or 0
        nat[y] = part.pop("CH")
        cs = {}
        for d in part.values():
            add(cs, d["seats"])
        assert cs == nat[y]["seats"], (y, cs, nat[y]["seats"])
        by_canton[y] = part
        assert sum(sum(d["seats"].values()) for d in part.values()) == 200, y
    return by_canton, nat


def elections_bfs(nat):
    out = []
    for y in YEARS:
        n = nat[y]
        tot = sum(n["fict"].values())
        out.append({"year": int(y), "date": y, "votes": {k: round(100 * v / tot, 2) for k, v in n["fict"].items()}, "seats": n["seats"],
                    "seatsTotal": 200, "eligible": n["eligible"], "cast": n["voters"], "turnout": round(100 * n["voters"] / n["eligible"], 2),
                    "invalid": round(100 * (n["blank"] + n["invalid"]) / n["voters"], 2), "source": "BFS"})
    return out


def municipalities():
    """Per år: partinøklene (p) og per kommune [stemmeberettigede, velgere, andel per parti i promille]."""
    out, cantons = {}, {}
    for y in YEARS:
        v, lab, cats = jstat(RAW / "bfs" / f"105_{y}.json")
        t, _, _ = jstat(RAW / "bfs" / f"101_{y}.json")
        units = cats[0]
        m = {}
        canton = None
        for u in units:
            if len(u) == 6:  # distrikt: 00kkdd
                canton = KNR.get(int(u[2:4]))
                continue
            if int(u) >= 9000:  # utenlandssveitsere o.l.
                continue
            votes = {}
            for p in lab["Partei"]:
                add(votes, {key(p, y): v.get((u, y, p, "1")) or 0})
            tot = sum(votes.values())
            if not tot:
                continue
            m[str(int(u))] = (canton, int(t.get((u, y, "1")) or 0), int(t.get((u, y, "2")) or 0), {k: round(1000 * n / tot) for k, n in votes.items()})
        keys = [k for k in ORDER if any(r[3].get(k) for r in m.values())]
        out[y] = {"p": keys, "d": {nr: [r[1], r[2], *[r[3].get(k, 0) for k in keys]] for nr, r in m.items()}}
        for nr, r in m.items():
            cantons[nr] = r[0]
    names = {}
    _, lab, cats = jstat(RAW / "bfs" / "105_2023.json")
    for u in cats[0]:
        if len(u) == 4 and int(u) < 9000:
            names[str(int(u))] = [lab[next(iter(lab))][u].lstrip("."), cantons.get(str(int(u)))]
    return out, names


def main():
    by_canton, nat = bfs()
    elections = national_pg() + elections_bfs(nat)
    for e in elections:
        assert sum(e["seats"].values()) == e["seatsTotal"], e["year"]
    kommuner, names = municipalities()
    data = {"parties": PARTIES, "order": ORDER, "cantons": CANTONS, "lang": LANG, "elections": elections, "byCanton": by_canton}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "sveits.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps({"names": names, "years": kommuner}, ensure_ascii=False, separators=(",", ":")))
    print("valg", len(elections), "kommuner", {y: len(m["d"]) for y, m in kommuner.items()})


if __name__ == "__main__":
    main()
