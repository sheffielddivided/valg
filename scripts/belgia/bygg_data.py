#!/usr/bin/env python3
"""Bygger land/belgia/data/*.json fra rådataene i data/belgia/raw (se hent_data.py).

Nasjonalt 1919–1999: ParlGov (parlgov.org, CC BY-SA), stemmeandel og seter per parti.
Nasjonalt og per valgkrets 2003–2024: FOD Binnenlandse Zaken / SPF Intérieur (api.electionresults.belgium.be),
stemmer og seter per liste i hver valgkrets. I 2003 mangler setene for Vest-Flandern på kretsnivå; de er regnet
ut som landstallet minus de andre kretsene.
Valgdeltakelse og blanke/ugyldige 1919–2024: samme arkiv, landsnivå.
Regionene 1919–2024: arkivets stemmetall per arrondissement (1919–1991), valgkrets (1995–1999) og kanton (2003–2024),
fordelt på Flandern, Wallonia og Brussel-Halle-Vilvoorde.
Kommuner 2014, 2019 og 2024: samme arkiv.

Utdata:
  land/belgia/data/belgia.json    nasjonale tall, valgkretser 2003–2024 og regioner 1919–2024
  land/belgia/data/kommuner.json  stemmer per parti per kommune 2014, 2019 og 2024
"""
import collections
import csv
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "belgia" / "raw"
OUT = ROOT / "land" / "belgia" / "data"

PARTIES = {
    "PTB": {"name": "PVDA-PTB og kommunistene", "short": "PVDA-PTB", "color": "#a3001b", "fam": "PTB"},
    "SOC": {"name": "Sosialistene (BWP-POB, BSP-PSB) til 1978", "short": "Sosialister", "color": "#e2001a", "fam": "SOC"},
    "PS": {"name": "Parti socialiste (PS)", "short": "PS", "color": "#e2001a", "fam": "SOC"},
    "VOORUIT": {"name": "Vooruit (SP, sp.a)", "short": "Vooruit", "color": "#ff7a5c", "fam": "SOC"},
    "ECOLO": {"name": "Ecolo", "short": "Ecolo", "color": "#3a9d23", "fam": "GRN"},
    "GROEN": {"name": "Groen (Agalev)", "short": "Groen", "color": "#8cc63f", "fam": "GRN"},
    "GRN": {"name": "De grønne (Ecolo og Groen)", "short": "Grønne", "color": "#5ab031", "fam": "GRN"},
    "DEFI": {"name": "DéFI (FDF) og Rassemblement wallon", "short": "DéFI/FDF", "color": "#d6006e", "fam": "DEFI"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#a3a3a3", "fam": "OTH"},
    "LDD": {"name": "Lijst Dedecker", "short": "LDD", "color": "#00a3b4", "fam": "OTH"},
    "PP": {"name": "Parti Populaire", "short": "PP", "color": "#7a2e8c", "fam": "OTH"},
    "CHR": {"name": "Katolikker og kristendemokrater (til 1968)", "short": "Kristelige", "color": "#f28c00", "fam": "CHR"},
    "CDH": {"name": "Les Engagés (PSC, cdH)", "short": "Les Engagés", "color": "#f2b544", "fam": "CHR"},
    "CDV": {"name": "CD&V (CVP)", "short": "CD&V", "color": "#e07000", "fam": "CHR"},
    "LIB": {"name": "Liberale (til 1971)", "short": "Liberale", "color": "#1f5fb4", "fam": "LIB"},
    "MR": {"name": "MR (PRL)", "short": "MR", "color": "#1a4fa3", "fam": "LIB"},
    "VLD": {"name": "Open Vld (PVV, VLD)", "short": "Open Vld", "color": "#4aa3df", "fam": "LIB"},
    "NVA": {"name": "Flamsk nasjonalisme: Frontpartij, VNV, Volksunie, N-VA", "short": "N-VA/VU", "color": "#f5d000", "fam": "NVA"},
    "VB": {"name": "Vlaams Belang (Vlaams Blok)", "short": "VB", "color": "#5c4a00", "fam": "VB"},
    "FN": {"name": "Front National", "short": "FN", "color": "#3b3b3b", "fam": "OTH"},
    "REX": {"name": "Rex (1936–1939)", "short": "Rex", "color": "#8a5a2b", "fam": "REX"},
}
ORDER = ["PTB", "SOC", "PS", "VOORUIT", "GRN", "ECOLO", "GROEN", "DEFI", "OTH", "LDD", "PP", "CHR", "CDH", "CDV", "LIB", "MR", "VLD", "NVA", "VB", "FN", "REX"]
FAMILIES = ["PTB", "SOC", "GRN", "DEFI", "OTH", "CHR", "LIB", "NVA", "VB", "REX"]

PG = {"KP-PC": "CHR", "CD": "CHR", "DC": "CHR", "KVV": "CHR", "LC": "CHR", "PSC-CVP": "CHR", "BWP-POB": "SOC", "BSP-PSB": "SOC",
      "LP-PL": "LIB", "FP|VNV": "NVA", "VU": "NVA", "N-VA": "NVA", "KPB-PCB": "PTB", "PA-PTB": "PTB", "Rex": "REX", "FDF": "DEFI", "RW": "DEFI",
      "CVP|CD&V": "CDV", "CD+NVA": "CDV", "PSC-CDH": "CDH", "PVV|VLD": "VLD", "PRL": "MR", "PL(B)": "MR", "MR": "MR", "PS": "PS", "SP": "VOORUIT",
      "SPa+Spi": "VOORUIT", "VB": "VB", "AGL-Gr": "GROEN", "Ecolo": "ECOLO", "FN": "FN", "LD|LDD": "LDD", "Pp": "PP"}

# Listenavn i arkivet -> partinøkkel. Testes i rekkefølge, uten hensyn til store/små bokstaver.
RULES = [
    (r"^(sp/ps|psb-rw|kartel lib soc)$", "OTH"),
    (r"comm|kpb|pcb|^kp$|^pc$|amada|pvda|ptb|^udp$", "PTB"),
    (r"^rex", "REX"),
    (r"vlaams (blok|belang)", "VB"),
    (r"^(fn|fnb)$", "FN"),
    (r"dedecker", "LDD"),
    (r"parti populaire$", "PP"),
    (r"agalev|^groen", "GROEN"),
    (r"^ecolo", "ECOLO"),
    (r"^(fdf|rw|défi)|front wallon|rassemblement wallon|^parti wallon$|^wallon$", "DEFI"),
    (r"^(sp|sp\.a.*|vooruit)$", "VOORUIT"),
    (r"^ps$", "PS"),
    (r"^(cvp|cd&v.*)$", "CDV"),
    (r"^(psc|psc[-/]csp|cdh|les engagés)$", "CDH"),
    (r"^(pvv|vld|open ?vld)$", "VLD"),
    (r"^(plp.*|prlw.*|prl.*|mr|pl)$", "MR"),
    (r"frontpartij|national\.fl|vlaamse concentratie|christelijke vlaamse vol|volksunie|^vu|^n-va$|vlaamse volkspartij", "NVA"),
    (r"social|^bsp|^psb|rode leeuw", "SOC"),
    (r"cath|kath|chrét|christ|psc/cvp|vdb/cvp|k\.v\.v", "CHR"),
    (r"liberal|pvv/plp|lob/lib", "LIB"),
]

DCODES = {"Anvers": "ANT", "Bruxelles-Capitale": "BRU", "Bruxelles-Hal-Vilvorde": "BHV", "Brabant flamand": "VBR", "Louvain": "LEU",
          "Brabant wallon": "BRW", "Flandre occidentale": "WVL", "Flandre orientale": "OVL", "Hainaut": "HAI", "Liège": "LIE",
          "Limbourg": "LIM", "Luxembourg": "LUX", "Namur": "NAM"}
DISTRICTS = {"ANT": "Antwerpen", "BRU": "Brussel", "BHV": "Brussel-Halle-Vilvoorde", "VBR": "Vlaams-Brabant", "LEU": "Leuven",
             "BRW": "Brabant wallon", "WVL": "West-Vlaanderen", "OVL": "Oost-Vlaanderen", "HAI": "Hainaut", "LIE": "Liège",
             "LIM": "Limburg", "LUX": "Luxembourg", "NAM": "Namur"}
DREGION = {"ANT": "F", "WVL": "F", "OVL": "F", "LIM": "F", "VBR": "F", "LEU": "F", "BRU": "B", "BHV": "B",
           "BRW": "W", "HAI": "W", "LIE": "W", "LUX": "W", "NAM": "W"}
WALLOON_ARR = re.compile(r"^(arlon|charleroi|dinant|huy|liège|mons|namur|neufchâteau|nivelles|soignies|thuin|tournai|verviers)", re.I)


def classify(label, year):
    s = label.strip().lower()
    if year >= 1978 and s == "bsp":
        return "VOORUIT"
    if year >= 1978 and s == "psb":
        return "PS"
    for pat, key in RULES:
        if re.search(pat, s):
            return key
    return "OTH"


def fr(x):
    return next((l["label"] for l in x["labels"] if l["language"] == "French"), "")


def nl(x):
    return next((l["label"] for l in x["labels"] if l["language"] == "Dutch"), "")


def region_of_nis(nis):
    p = nis // 1000
    if p == 21:
        return "B"
    if p == 23:
        return "B"  # Halle-Vilvoorde regnes med Brussel for å følge den gamle valgkretsen
    if p in (24,) or nis // 10000 in (1, 3, 4, 7):
        return "F"
    return "W"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    api = {p.stem: json.loads(p.read_text()) for p in sorted((RAW / "api").glob("*-*.json")) if p.stem >= "1919"}

    # ---------- landsnivå: valgdeltakelse og blanke ----------
    turnout, blank = {}, {}
    for date, levels in api.items():
        y = int(date[:4])
        c = next(x for x in levels if x["description"] == "Country")
        lv = "Canton" if y == 2003 else "Constituency" if y >= 1995 else "Arrondissement"
        xs = [x for x in levels if x["description"] == lv]
        listsum = sum(l["nrOfVotes"] or 0 for x in xs for l in x.get("electionLists") or [])
        src = [c]
        # Landstallet brukes, unntatt når de gyldige stemmene ikke stemmer med listene (1932 og 1939): da summeres kretsene
        if c.get("nrOfValidVotes") and listsum and abs(c["nrOfValidVotes"] / listsum - 1) > 0.01:
            src = xs
        el = sum(x.get("nrOfEligibleVoters") or 0 for x in src)
        va = sum(x.get("nrOfValidVotes") or 0 for x in src)
        bl = sum(x.get("nrOfBlankVotes") or 0 for x in src)
        if el and va and bl:
            turnout[y] = round((va + bl) / el * 100, 2)
            blank[y] = round(bl / (va + bl) * 100, 2)

    # ---------- valgkretser 2003–2024 ----------
    by_district = {}
    for date, levels in api.items():
        y = int(date[:4])
        if y < 2003:
            continue
        lv = "ConstituencyProvincial" if y == 2003 else "Constituency"
        yy = {}
        for x in levels:
            if x["description"] != lv:
                continue
            name = re.sub(r"^Circonscription (de |du |d')", "", fr(x)).strip()
            code = next((c for n, c in DCODES.items() if n.lower() == name.lower()), None)
            if y == 2003 and not name:
                code = "LEU"
            if code is None:
                raise SystemExit(f"ukjent krets {date} {fr(x)!r}")
            v, s = collections.Counter(), collections.Counter()
            for l in x.get("electionLists") or []:
                k = classify(l["partyLabel"], y)
                v[k] += l["nrOfVotes"] or 0
                s[k] += l.get("nrOfSeats") or 0
            yy[code] = {"votes": dict(v), "seats": {k: n for k, n in s.items() if n}, "eligible": x.get("nrOfEligibleVoters") or 0,
                        "voters": (x.get("nrOfValidVotes") or 0) + (x.get("nrOfBlankVotes") or 0)}
        if y == 2003:
            # Vest-Flandern står som eget «Constituency»-nivå uten seter; setene er landstallet minus de andre kretsene
            w = next(x for x in levels if x["description"] == "Constituency")
            v = collections.Counter()
            for l in w["electionLists"]:
                v[classify(l["partyLabel"], y)] += l["nrOfVotes"] or 0
            country = next(x for x in levels if x["description"] == "Country")
            nat = collections.Counter()
            for l in country["electionLists"]:
                nat[classify(l["partyLabel"], y)] += l.get("nrOfSeats") or 0
            for d in yy.values():
                for k, n in d["seats"].items():
                    nat[k] -= n
            yy["WVL"] = {"votes": dict(v), "seats": {k: n for k, n in nat.items() if n}, "eligible": w.get("nrOfEligibleVoters") or 0,
                         "voters": (w.get("nrOfValidVotes") or 0) + (w.get("nrOfBlankVotes") or 0)}
            assert all(n > 0 for n in nat.values() if n), nat
        tot = sum(sum(d["seats"].values()) for d in yy.values())
        assert tot == 150, (date, tot)
        by_district[str(y)] = dict(sorted(yy.items()))
        print(y, "kretser", len(yy), "seter", tot)

    # ---------- nasjonalt ----------
    pg = collections.defaultdict(list)
    for r in csv.DictReader(open(RAW / "parlgov_bel.csv", encoding="utf-8")):
        y = int(r["election_date"][:4])
        if 1919 <= y < 2003:
            pg[y].append(r)
    elections = []
    for y in sorted(pg):
        votes, seats, parties = collections.Counter(), collections.Counter(), []
        for r in pg[y]:
            k = PG.get(r["party_name_short"], "OTH")
            share, s = float(r["vote_share"] or 0), int(r["seats"] or 0)
            votes[k] += share
            seats[k] += s
            if s or share >= 0.5:
                parties.append([r["party_name_short"], r["party_name_english"].strip(), share, s])
        votes["OTH"] += max(0.0, 100 - sum(votes.values()))
        elections.append({"year": y, "votes": {k: round(v, 2) for k, v in votes.items()}, "seats": dict(seats), "seatsTotal": sum(seats.values()),
                          "turnout": turnout.get(y), "blank": blank.get(y), "parties": sorted(parties, key=lambda p: (-p[3], -p[2])), "source": "ParlGov"})
    for y, yy in by_district.items():
        votes, seats = collections.Counter(), collections.Counter()
        for d in yy.values():
            votes.update(d["votes"])
            seats.update(d["seats"])
        T = sum(votes.values())
        # listene i arkivet, samlet per partinavn
        lists = collections.Counter()
        lseats = collections.Counter()
        for x in api[next(k for k in api if k.startswith(y))]:
            if x["description"] in ("Constituency", "ConstituencyProvincial") or (y == "2003" and x["description"] == "Constituency"):
                for l in x.get("electionLists") or []:
                    lists[l["partyLabel"].strip()] += l["nrOfVotes"] or 0
                    lseats[l["partyLabel"].strip()] += l.get("nrOfSeats") or 0
        parties = [[k, PARTIES[classify(k, int(y))]["name"], round(n / T * 100, 2), lseats[k]] for k, n in lists.items() if n / T >= 0.005 or lseats[k]]
        elections.append({"year": int(y), "votes": {k: round(n / T * 100, 2) for k, n in votes.items()}, "seats": dict(seats), "seatsTotal": 150,
                          "turnout": turnout.get(int(y)), "blank": blank.get(int(y)), "parties": sorted(parties, key=lambda p: (-p[3], -p[2])),
                          "source": "FOD Binnenlandse Zaken", "votesAbs": dict(votes)})
    for e in elections:
        assert sum(e["seats"].values()) == e["seatsTotal"], (e["year"], sum(e["seats"].values()))

    # ---------- regioner 1919–2024 ----------
    regions = {}
    for date, levels in api.items():
        y = int(date[:4])
        acc = {r: collections.Counter() for r in "FWB"}
        if y < 2003:
            lv = "Constituency" if y >= 1995 else "Arrondissement"
            for x in levels:
                if x["description"] != lv:
                    continue
                name = fr(x).replace("Circonscription ", "")
                r = "B" if name.startswith("Bruxelles") else "W" if WALLOON_ARR.match(name) else "F"
                ls = x.get("electionLists") or []
                over = sum(l["nrOfVotes"] or 0 for l in ls) - (x.get("nrOfValidVotes") or 0)
                if x.get("nrOfValidVotes") and over > 0.02 * x["nrOfValidVotes"]:
                    # dobbeltført liste i arkivet (1968: FDF i Leuven); fjernes når den svarer til overskuddet
                    bad = [l for l in ls if abs((l["nrOfVotes"] or 0) - over) <= 0.01 * over]
                    if bad:
                        print("  fjerner", y, name, [(l["partyLabel"], l["nrOfVotes"]) for l in bad])
                    ls = [l for l in ls if l not in bad]
                for l in ls:
                    acc[r][classify(l["partyLabel"], y)] += l["nrOfVotes"] or 0
        elif y == 2003:  # kantonene mangler NIS-kode i 2003; kretsene følger samme regiongrenser (BHV = Brussel-Halle-Vilvoorde)
            for code, d in by_district["2003"].items():
                acc[DREGION[code]].update(d["votes"])
        else:
            for x in levels:
                if x["description"] != "Canton" or not x.get("nisCode") or x["nisCode"] % 1000 >= 990:
                    continue
                r = region_of_nis(x["nisCode"])
                for l in x.get("electionLists") or []:
                    acc[r][classify(l["partyLabel"], y)] += l["nrOfVotes"] or 0
        regions[str(y)] = {r: dict(c) for r, c in acc.items()}
        print(y, "regioner", {r: sum(c.values()) for r, c in acc.items()})

    # ---------- kommuner 2014–2024 ----------
    kommuner = {}
    for y in ("2014", "2019", "2024"):
        levels = api[next(k for k in api if k.startswith(y))]
        out = {}
        for x in levels:
            if x["description"] != "Municipality" or x["nisCode"] % 1000 >= 990:
                continue
            nis = x["nisCode"]
            reg = "B" if nis // 1000 == 21 else region_of_nis(nis)
            name = nl(x) if reg == "F" or nis // 1000 == 23 else fr(x)
            if nis // 1000 == 21 and nl(x) != fr(x):
                name = f"{fr(x)} / {nl(x)}"
            if 63000 <= nis < 64000:
                g = next((l["label"] for l in x["labels"] if l["language"] == "German"), name)
                name = g
            v = collections.Counter()
            for l in x.get("electionLists") or []:
                v[classify(l["partyLabel"], int(y))] += l["nrOfVotes"] or 0
            out[str(nis)] = {"n": name, "d": district_of(nis, int(y)), "v": dict(v), "el": x.get("nrOfEligibleVoters") or 0,
                             "vo": (x.get("nrOfValidVotes") or 0) + (x.get("nrOfBlankVotes") or 0)}
        kommuner[y] = out
        print(y, "kommuner", len(out))

    data = {"parties": PARTIES, "order": ORDER, "families": FAMILIES, "districts": DISTRICTS, "districtRegion": DREGION,
            "elections": elections, "byDistrict": by_district, "regions": regions}
    (OUT / "belgia.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kommuner, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT, len(elections), "valg")


def district_of(nis, year):
    a, p = nis // 1000, nis // 10000
    if a == 21:
        return "BRU" if year >= 2014 else "BHV"
    if a == 23:
        return "VBR" if year >= 2014 else "BHV"
    if a == 24:
        return "VBR" if year >= 2014 else "LEU"
    if a == 25:
        return "BRW"
    return {1: "ANT", 3: "WVL", 4: "OVL", 5: "HAI", 6: "LIE", 7: "LIM", 8: "LUX", 9: "NAM"}[p]


if __name__ == "__main__":
    main()
