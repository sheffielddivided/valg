#!/usr/bin/env python3
"""Bygger land/nederland/data/*.json fra rådataene i data/nederland/raw (se hent_data.py).

1918–2006: CBS StatLine, «Verkiezingsuitslag en zetelverdeling Tweede Kamer» (én tabell per valg):
           gyldige stemmer og seter per liste. Stemmeberettigede og valgdeltakelse fra tabell 37278.
2010–2025: Kiesraad (data.overheid.nl, CC0): stemmer per liste per kommune. For 2023 og 2025 også
           seter, stemmeberettigede og oppmøte fra «uitslag»-filene. Setene 2010–2021 er de offisielle
           (Kiesraad) og kontrolleres mot fordelingsreglene i tests/nederland.test.mjs.

Utdata:
  land/nederland/data/nederland.json   nasjonale tall per valg (lister, familier, seter)
  land/nederland/data/kommuner.json    stemmer per parti per kommune 2010–2025
"""
import collections
import csv
import io
import json
import os
import pathlib
import re
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "nederland" / "raw"
CBS = RAW / "cbs"
OUT = ROOT / "land" / "nederland" / "data"

CBS_TABLES = ["37682", "37733", "37972", "37933", "37993", "37388", "37475", "37517", "37147", "37381", "37635", "03761", "37607",
              "37299", "37185", "37153", "37166", "37322", "37109", "37613", "37864", "37628", "60045", "70148NED", "71277NED"]
KIESRAAD = [2010, 2012, 2017, 2021, 2023, 2025]
MAP_YEARS = [2010, 2012, 2021, 2023, 2025]

FAMILIES = {
    "COM": {"name": "Sosialister og kommunister (CPN, PSP, SP)", "short": "SP/venstre", "color": "#c8102e"},
    "SOC": {"name": "Sosialdemokrater (SDAP, PvdA, GL-PvdA)", "short": "PvdA", "color": "#e3101b"},
    "GRN": {"name": "Grønne (PPR, GroenLinks, Partij voor de Dieren)", "short": "Grønne", "color": "#48a23f"},
    "SL": {"name": "Sosialliberale (VDB, D66, Volt)", "short": "D66", "color": "#00ae41"},
    "CD": {"name": "Kristendemokrater (RKSP, KVP, ARP, CHU, CDA, NSC)", "short": "CDA", "color": "#007b5f"},
    "ORT": {"name": "Ortodokse protestanter (SGP, GPV, RPF, ChristenUnie)", "short": "CU/SGP", "color": "#00a7eb"},
    "LIB": {"name": "Liberale (Liberale Unie, PvdV, VVD)", "short": "VVD", "color": "#ff7709"},
    "AGR": {"name": "Bondepartier (Boerenpartij, BBB)", "short": "Bønder", "color": "#95c11f"},
    "POP": {"name": "Høyrepopulister og ytre høyre (NSB, CD, LPF, PVV, FvD, JA21)", "short": "PVV m.fl.", "color": "#0d2a52"},
    "OTH": {"name": "Andre (pensjonistpartier, DENK m.fl.)", "short": "Andre", "color": "#a3a3a3"},
}
FAM_ORDER = ["COM", "SOC", "GRN", "SL", "OTH", "CD", "ORT", "AGR", "LIB", "POP"]

# Partier 2010–2025 (for kartet og detaljvisningen)
PARTIES = {
    "SP": {"name": "SP", "color": "#e3101b", "fam": "COM"}, "BIJ1": {"name": "BIJ1", "color": "#f7d046", "fam": "COM"},
    "PVDA": {"name": "PvdA", "color": "#df111a", "fam": "SOC"}, "GLPVDA": {"name": "GL-PvdA", "color": "#d4002f", "fam": "SOC"},
    "GL": {"name": "GroenLinks", "color": "#39a935", "fam": "GRN"}, "PVDD": {"name": "Partij voor de Dieren", "color": "#006b2d", "fam": "GRN"},
    "D66": {"name": "D66", "color": "#00ae41", "fam": "SL"}, "VOLT": {"name": "Volt", "color": "#502379", "fam": "SL"},
    "CDA": {"name": "CDA", "color": "#007b5f", "fam": "CD"}, "NSC": {"name": "Nieuw Sociaal Contract", "color": "#f0c400", "fam": "CD"},
    "CU": {"name": "ChristenUnie", "color": "#00a7eb", "fam": "ORT"}, "SGP": {"name": "SGP", "color": "#ea5b0b", "fam": "ORT"},
    "VVD": {"name": "VVD", "color": "#ff7709", "fam": "LIB"}, "BBB": {"name": "BBB", "color": "#95c11f", "fam": "AGR"},
    "PVV": {"name": "PVV", "color": "#0d2a52", "fam": "POP"}, "FVD": {"name": "Forum voor Democratie", "color": "#841818", "fam": "POP"},
    "JA21": {"name": "JA21", "color": "#242b57", "fam": "POP"}, "50PLUS": {"name": "50PLUS", "color": "#92278f", "fam": "OTH"},
    "DENK": {"name": "DENK", "color": "#41bac2", "fam": "OTH"}, "OVR": {"name": "Andre", "color": "#a3a3a3", "fam": "OTH"},
}
PARTY_ORDER = ["SP", "BIJ1", "PVDA", "GLPVDA", "GL", "PVDD", "D66", "VOLT", "DENK", "50PLUS", "OVR", "CDA", "NSC", "CU", "SGP", "BBB", "VVD", "JA21", "FVD", "PVV"]


def party_key(name):
    n = name.upper()
    rules = [(r"GROENLINKS\s*/\s*PARTIJ VAN DE ARBEID|GL[-/ ]+PVDA|PVDA\s*/\s*GROENLINKS", "GLPVDA"), (r"^SP\b|SOCIALISTISCHE PARTIJ", "SP"),
             (r"PARTIJ VAN DE ARBEID|^PVDA", "PVDA"), (r"GROENLINKS|GROEN ?LINKS", "GL"), (r"PARTIJ VOOR DE DIEREN", "PVDD"),
             (r"D66|DEMOCRATEN 66", "D66"), (r"^VOLT", "VOLT"), (r"^CDA|CHRISTEN DEMOCRATISCH", "CDA"), (r"NIEUW SOCIAAL CONTRACT", "NSC"),
             (r"CHRISTENUNIE", "CU"), (r"SGP|STAATKUNDIG GEREFORMEERDE", "SGP"), (r"^VVD|VOLKSPARTIJ VOOR VRIJHEID", "VVD"),
             (r"^BBB|BOERBURGERBEWEGING", "BBB"), (r"PVV|PARTIJ VOOR DE VRIJHEID", "PVV"), (r"FORUM VOOR DEMOCRATIE", "FVD"),
             (r"^JA21", "JA21"), (r"50PLUS", "50PLUS"), (r"^DENK", "DENK"), (r"^BIJ1", "BIJ1")]
    for pat, k in rules:
        if re.search(pat, n):
            return k
    return "OVR"


def fam_cbs(title):
    t = title.strip()
    u = t.upper()
    exact = {"AR": "CD", "CHU": "CD", "KVP": "CD", "CDA": "CD", "RKPN": "CD", "GPV": "ORT", "RPF": "ORT", "SGP": "ORT", "CU": "ORT", "CPN": "COM",
             "PSP": "COM", "SP": "COM", "PPR": "GRN", "EVP": "GRN", "GL": "GRN", "GROENLINKS": "GRN", "PVDA": "SOC", "SDAP": "SOC", "VVD": "LIB",
             "D'66": "SL", "D66": "SL", "DS'70": "SL", "CD": "POP", "CP": "POP", "CP86": "POP", "NSB": "POP", "LPF": "POP", "LN": "POP", "BP": "AGR",
             "BOEREN-PARTIJ": "AGR", "BP/PLM": "AGR"}
    if u in exact:
        return exact[u]
    rules = [(r"ROOMSC?H-KATHOLIEKE STAATSPARTIJ|ROOMS-KATHOLIEKE|WELTER|KATHOLIEKE NATIONALE|CHRISTEN DEMOCRATISCH APP", "CD"),
             (r"CHRISTENUNIE|STAATKUNDIG GEREFORMEERDE|HERVORMD GEREFORMEERDE", "ORT"),
             (r"SOCIAAL-DEMOCRATISCHE PARTIJ|SOCIALISTISCHE PARTIJ$|REVOLUTIONAIRE? ?-?SOCIALISTISCHE|^SP \(SOCIALISTISCHE", "COM"),
             (r"PARTIJ VAN DE ARBEID", "SOC"), (r"PARTIJ VOOR DE DIEREN", "GRN"), (r"VRIJZINNIG.DEMOCRATISCHE|DEMOCRATEN 66", "SL"),
             (r"LIBERALE|VRIJE LIBERALEN|PARTIJ VAN DE VRIJHEID$|ECONOMISCHE BOND", "LIB"),
             (r"NATIONAAL HERSTEL|WILDERS|FORTUYN|CENTRUMDEMOCRATEN", "POP"), (r"PLATTELANDERSBOND", "AGR")]
    for pat, f in rules:
        if re.search(pat, u):
            return f
    return "OTH"


def fam_party(name):
    k = party_key(name)
    return PARTIES[k]["fam"] if k != "OVR" else "OTH"


# Offisielle seter 2010–2021 (Kiesraad, proces-verbaal), etter partinøkkel
SEATS = {
    2010: {"VVD": 31, "PVDA": 30, "PVV": 24, "CDA": 21, "SP": 15, "D66": 10, "GL": 10, "CU": 5, "SGP": 2, "PVDD": 2},
    2012: {"VVD": 41, "PVDA": 38, "PVV": 15, "SP": 15, "CDA": 13, "D66": 12, "CU": 5, "GL": 4, "SGP": 3, "PVDD": 2, "50PLUS": 2},
    2017: {"VVD": 33, "PVV": 20, "CDA": 19, "D66": 19, "GL": 14, "SP": 14, "PVDA": 9, "CU": 5, "PVDD": 5, "50PLUS": 4, "SGP": 3, "DENK": 3, "FVD": 2},
    2021: {"VVD": 34, "D66": 24, "PVV": 17, "CDA": 15, "SP": 9, "PVDA": 9, "GL": 8, "FVD": 8, "PVDD": 6, "CU": 5, "VOLT": 3, "JA21": 3, "SGP": 3,
           "DENK": 3, "50PLUS": 1, "BBB": 1, "BIJ1": 1},
}
# Offisiell valgdeltakelse (Kiesraad) der filene ikke har stemmeberettigede
TURNOUT = {2010: 75.4, 2012: 74.6, 2017: 81.9, 2021: 78.7}
DATES = {2010: "2010-06-09", 2012: "2012-09-12", 2017: "2017-03-15", 2021: "2021-03-17", 2023: "2023-11-22", 2025: "2025-10-29"}


def load_json(p):
    return json.load(open(p, encoding="utf-8"))["value"]


def read_cbs():
    series = {r["Perioden"][:4]: r for r in load_json(CBS / "37278_TypedDataSet.json")}
    out = []
    for t in CBS_TABLES:
        dimf = CBS / f"{t}_Partij.json" if (CBS / f"{t}_Partij.json").exists() else CBS / f"{t}_Partijen.json"
        names = {x["Key"]: x["Title"].strip() for x in load_json(dimf)}
        period = load_json(CBS / f"{t}_TableInfos.json")[0]["Period"].strip()
        year = int(period[-4:])
        rows = load_json(CBS / f"{t}_TypedDataSet.json")
        dk = "Partij" if "Partij" in rows[0] else "Partijen"
        sk = [k for k in rows[0] if k.startswith("Totaal")][0]
        lists = []
        total_seats = 0
        for r in rows:
            name = names[r[dk]]
            v = int(r["GeldigeStemmen_1"] or 0)
            s = int(r[sk] or 0)
            if name.lower().startswith("totaal"):
                total_seats = s
                continue
            lists.append({"name": name, "fam": fam_cbs(name), "votes": v, "seats": s})
        ser = series.get(str(year), {})
        out.append({"year": year, "date": period, "lists": lists, "seatsTotal": total_seats, "turnoutPct": ser.get("Opkomst_2")})
    return out


def read_kiesraad(year):
    zf = zipfile.ZipFile(RAW / f"csv{year}.zip")
    names = zf.namelist()
    munis = collections.defaultdict(lambda: {"name": "", "v": collections.Counter()})
    nat_votes = collections.Counter()
    seats = collections.Counter()
    eligible = voters = 0
    uit = [n for n in names if n.endswith("_uitslag.csv")]
    if uit:
        txt = zf.read(uit[0]).decode("utf-8-sig")
        for r in csv.DictReader(io.StringIO(txt), delimiter=";"):
            code = r["RegioCode"]
            vt = r["VeldType"]
            if code.startswith("L"):
                if vt == "LijstAantalStemmen":
                    nat_votes[r["LijstNaam"]] += int(r["Waarde"] or 0)
                elif vt == "LijstAantalZetels":
                    seats[party_key(r["LijstNaam"])] += int(r["Waarde"] or 0)
                elif vt == "Kiesgerechtigden":
                    eligible = int(r["Waarde"])
                elif vt == "Opkomst":
                    voters = int(r["Waarde"])
            elif code.startswith("G") and r["LijstNaam"] and vt == "LijstAantalStemmen":
                m = munis[code[1:].zfill(4)]
                m["name"] = r["Regio"]
                m["v"][party_key(r["LijstNaam"])] += int(r["Waarde"] or 0)
            elif code.startswith("G") and vt in ("Kiesgerechtigden", "Opkomst"):
                munis[code[1:].zfill(4)]["el" if vt == "Kiesgerechtigden" else "vo"] = int(r["Waarde"] or 0)
    elif year == 2017:
        # CSV-filene for 2017 mangler mange kommuner; landstallene tas fra Kiesraads totaltelling (EML 510d)
        import xml.etree.ElementTree as ET
        ns = {"e": "urn:oasis:names:tc:evs:schema:eml"}
        z = zipfile.ZipFile(RAW / "eml2017.zip")
        root = ET.fromstring(z.read("Dataset_TK2017/CSB_uitslag/Totaaltelling_TK2017.eml.xml"))
        tv = root.find(".//e:Count/e:Election/e:Contests/e:Contest/e:TotalVotes", ns)
        for sel in tv.findall("e:Selection", ns):
            aff = sel.find("e:AffiliationIdentifier/e:RegisteredName", ns)
            if aff is not None:
                nat_votes[aff.text or "?"] += int(sel.find("e:ValidVotes", ns).text)
        seats.update(SEATS[year])
        munis = {}
    else:
        n = [x for x in names if "Per_Gemeente" in x][0]
        txt = zf.read(n).decode("utf-8-sig", errors="replace")
        for r in csv.DictReader(io.StringIO(txt), delimiter=";"):
            name = r["PartijNaam"]
            if name.lower().startswith("blanco"):
                continue
            v = int(r["AantalStemmen"] or 0)
            nat_votes[name] += v
            m = munis[str(r["GemeenteCode"]).strip().zfill(4)]
            m["name"] = r["GemeenteNaam"]
            m["v"][party_key(name)] += v
        seats.update(SEATS[year])
    lists = []
    used = collections.Counter()
    for name, v in nat_votes.most_common():
        k = party_key(name)
        s = 0
        if k != "OVR" and not used[k]:
            s = seats.get(k, 0)
            used[k] = 1
        lists.append({"name": name, "fam": fam_party(name), "votes": v, "seats": s, "party": k})
    turnout = round(voters / eligible * 100, 1) if eligible and voters else TURNOUT.get(year)
    munis.pop("9010", None)  # kiezers buiten Nederland (brevstemmer fra utlandet)
    return {"year": year, "date": DATES[year], "lists": lists, "seatsTotal": 150, "turnoutPct": turnout}, munis


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    elections = read_cbs()
    kommuner = {}
    for y in KIESRAAD:
        e, munis = read_kiesraad(y)
        elections.append(e)
        if y not in MAP_YEARS:
            continue
        kommuner[str(y)] = {code: {"n": m["name"], "v": dict(m["v"]), **({"el": m["el"], "vo": m["vo"]} if "el" in m else {})} for code, m in munis.items()}
    for e in elections:
        votes = collections.Counter()
        seats = collections.Counter()
        for l in e["lists"]:
            votes[l["fam"]] += l["votes"]
            seats[l["fam"]] += l["seats"]
        e["votes"] = dict(votes)
        e["seats"] = dict(seats)
        e["valid"] = sum(votes.values())
        e["lists"] = [l for l in sorted(e["lists"], key=lambda l: -l["votes"]) if l["seats"] or l["votes"] / e["valid"] >= 0.002]
        assert sum(seats.values()) == e["seatsTotal"], (e["year"], sum(seats.values()), e["seatsTotal"])
        top = sorted(votes.items(), key=lambda kv: -kv[1])[:4]
        print(e["year"], e["seatsTotal"], len(e["lists"]), {k: f"{v / e['valid'] * 100:.1f}%/{seats.get(k, 0)}" for k, v in top})
    data = {"families": FAMILIES, "order": FAM_ORDER, "parties": PARTIES, "partyOrder": PARTY_ORDER, "elections": elections}
    (OUT / "nederland.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kommuner, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT, {y: len(k) for y, k in kommuner.items()})


if __name__ == "__main__":
    main()
