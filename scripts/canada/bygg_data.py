#!/usr/bin/env python3
"""Bygger land/canada/data/*.json fra rådataene i data/canada/raw (se hent_data.py).

1867–2011: Winer og Ferris, «Data Set on Federal Elections, With Superconstituencies, Canada
1867–2015» (CC0), basert på Library of Parliament, History of Federal Ridings. Én rad per krets
med opptil 13 kandidater (parti og stemmer). Vinneren er kandidaten med flest stemmer; i de få
tomannskretsene (før 1968) de to med flest stemmer. Kandidater valgt uten motkandidat
(acclamation) har ingen stemmer.

2015–2025: Elections Canada, offisielle resultater per krets (tabell 11 og 12).
Kartet: kretsene fra 2023-inndelingen (343) med resultatene fra 2025 og Elections Canadas
omregning av 2021-resultatene til de samme kretsene.

Utdata:
  land/canada/data/canada.json   nasjonale tall og provinstall per valg
  land/canada/data/kretser.json  resultater per krets 2021 (omregnet) og 2025
"""
import collections
import csv
import json
import pathlib
import re

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "canada" / "raw"
OUT = ROOT / "land" / "canada" / "data"

PARTIES = {
    "LIB": {"name": "Liberal Party", "short": "Liberale", "color": "#d71920"},
    "CON": {"name": "Konservative (Conservative, Progressive Conservative, Unionist)", "short": "Konservative", "color": "#1a4782"},
    "NDP": {"name": "New Democratic Party (CCF til 1958)", "short": "NDP/CCF", "color": "#f37021"},
    "BQ": {"name": "Bloc Québécois", "short": "Bloc", "color": "#33b2cc"},
    "REF": {"name": "Reform Party / Canadian Alliance", "short": "Reform/CA", "color": "#1f7a6a"},
    "GRN": {"name": "Green Party", "short": "Grønne", "color": "#5fae3d"},
    "SC": {"name": "Social Credit / Ralliement créditiste", "short": "Social Credit", "color": "#7a9a2f"},
    "PRO": {"name": "Progressive og bondepartier (1921–1940)", "short": "Progressive", "color": "#a1785c"},
    "PPC": {"name": "People's Party of Canada", "short": "PPC", "color": "#4b306a"},
    "IND": {"name": "Uavhengige", "short": "Uavh.", "color": "#8c8c8c"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#bdbdbd"},
}
ORDER = ["NDP", "PRO", "GRN", "LIB", "BQ", "IND", "OTH", "SC", "CON", "REF", "PPC"]
# Grønne og konservative har like farger i mørk modus? Løses i JS.

FAM = {
    "Lib": "LIB", "Lib_Lab": "LIB", "Lib_Prog": "LIB", "I_Lib": "LIB", "Opposition_Lib": "LIB", "Laurier_Lib": "LIB",
    "Cons": "CON", "Lib_Cons": "CON", "PC": "CON", "C": "CON", "Nat_Gov": "CON", "Unionist": "CON", "I_Cons": "CON",
    "I_PC": "CON", "Nat_Con": "CON", "Cons_Lab": "CON", "Govt": "CON",
    "CCF": "NDP", "NDP": "NDP", "CCF_NDP": "NDP",
    "BQ": "BQ", "Ref": "REF", "CA": "REF", "GP": "GRN",
    "SC": "SC", "RC": "SC", "ND": "SC", "Rec": "SC",
    "Prog": "PRO", "UFA": "PRO", "UFO_Lab": "PRO", "Farm": "PRO", "Farm_Lab": "PRO", "UFO": "PRO", "Prog_Farm": "PRO",
    "Ind": "IND",
}
# Elections Canada: partinavn (fransk del av merkelappen) -> familie
EC = {
    "Libéral": "LIB", "Conservateur": "CON", "NPD-Nouveau Parti démocratique": "NDP", "Bloc Québécois": "BQ",
    "Parti Vert": "GRN", "Parti populaire - PPC": "PPC", "Indépendant(e)": "IND", "Aucune appartenance": "IND", "Candidat": "IND",
}
EC_EN = {"LIB": "Liberal", "CON": "Conservative", "NDP": "NDP-New Democratic Party", "BQ": "Bloc Québécois", "GRN": "Green Party", "PPC": "People's Party - PPC", "IND": "Independent"}

PROV = ["Newfoundland and Labrador", "Prince Edward Island", "Nova Scotia", "New Brunswick", "Quebec", "Ontario", "Manitoba",
        "Saskatchewan", "Alberta", "British Columbia", "Yukon", "Northwest Territories", "Nunavut"]
PROV_NB = {"Newfoundland and Labrador": "Newfoundland og Labrador", "Prince Edward Island": "Prince Edward Island", "Nova Scotia": "Nova Scotia",
           "New Brunswick": "New Brunswick", "Quebec": "Québec", "Ontario": "Ontario", "Manitoba": "Manitoba", "Saskatchewan": "Saskatchewan",
           "Alberta": "Alberta", "British Columbia": "British Columbia", "Yukon": "Yukon", "Northwest Territories": "Nordvestterritoriene", "Nunavut": "Nunavut"}
PROV_ID = {10: "Newfoundland and Labrador", 11: "Prince Edward Island", 12: "Nova Scotia", 13: "New Brunswick", 24: "Quebec", 35: "Ontario",
           46: "Manitoba", 47: "Saskatchewan", 48: "Alberta", 59: "British Columbia", 60: "Yukon", 61: "Northwest Territories", 62: "Nunavut"}


def fam(code):
    return FAM.get(code, "OTH")


def num(v):
    if v in (None, ""):
        return 0
    return int(float(str(v).replace(",", "").strip() or 0))


def new_election(year):
    return {"year": year, "votes": collections.Counter(), "seats": collections.Counter(), "eligible": 0, "voters": 0, "valid": 0,
            "acclaimed": 0, "ridings": 0, "seatsTotal": 0, "wasted": 0, "prov": {}}


def add_riding(e, prov, cands, seats, electors, ballots, acclaimed=False):
    """cands: liste av (familie, stemmer, navn)."""
    p = e["prov"].setdefault(prov, {"votes": collections.Counter(), "seats": collections.Counter(), "valid": 0, "eligible": 0, "ridings": 0})
    ranked = sorted(cands, key=lambda c: -c[1])
    winners = ranked[:seats] if not acclaimed else ranked[:seats]
    for f, v, _ in cands:
        e["votes"][f] += v
        p["votes"][f] += v
    valid = sum(v for _, v, _ in cands)
    for w in winners:
        e["seats"][w[0]] += 1
        p["seats"][w[0]] += 1
    e["seatsTotal"] += seats
    e["ridings"] += 1
    p["ridings"] += 1
    if acclaimed:
        e["acclaimed"] += 1
        return
    e["valid"] += valid
    e["eligible"] += electors
    e["voters"] += ballots
    p["valid"] += valid
    p["eligible"] += electors
    e["wasted"] += valid - sum(w[1] for w in winners)


def read_winer():
    wb = openpyxl.load_workbook(RAW / "winer_1867_2015.xlsx", read_only=True)
    ws = wb["Canada 1867-2015 (raw data)"]
    it = ws.iter_rows(values_only=True)
    head = next(it)
    I = {c: i for i, c in enumerate(head) if c}
    els = {}
    for r in it:
        if r[0] is None:
            continue
        y = r[I["election_year"]]
        if y >= 2015:
            continue
        e = els.setdefault(y, new_election(y))
        cands = []
        for k in range(1, 14):
            code = r[I[f"k{k}"]]
            if code:
                cands.append((fam(code), num(r[I[f"v{k}"]]), code))
        acc = r[I["acclamation"]] == 1
        add_riding(e, r[I["province_name"]], cands, int(r[I["seats_local"]] or 1), num(r[I["electors_local"]]), num(r[I["ballots_local"]]), acc)
    return els


def ec_party(s):
    s = s.replace("**", "").strip()
    i = s.rfind("/")
    fr = s[i + 1:].strip() if i >= 0 else ""
    f = EC.get(fr, "OTH")
    name = s[:i] if i >= 0 else s
    if f in EC_EN and name.endswith(EC_EN[f]):
        name = name[: -len(EC_EN[f])]
    elif f == "IND":
        name = re.sub(r"\s*(Independent|No Affiliation|Candidate)\s*$", "", name)
    else:
        # andre partier: fjern det engelske partinavnet (ord etter navnet) så godt det lar seg gjøre
        name = " ".join(name.split()[:2])
    return f, " ".join(name.split())


def read_ec(year):
    e = new_election(year)
    t11 = {}
    for r in csv.DictReader(open(RAW / f"ec{year}_t11.csv", encoding="utf-8-sig")):
        k = {kk.split("/")[0].strip(): v for kk, v in r.items() if kk}
        t11[k["Electoral District Number"].strip()] = k
    by = collections.defaultdict(list)
    meta = {}
    for r in csv.reader(open(RAW / f"ec{year}_t12.csv", encoding="utf-8-sig")):
        if not r or not r[2].strip().isdigit():
            continue
        f, name = ec_party(r[3])
        by[r[2].strip()].append((f, num(r[6]), name))
        meta[r[2].strip()] = (r[0].split("/")[0].strip(), r[1].strip())
    ridings = {}
    for ed, cands in by.items():
        prov, rname = meta[ed]
        t = t11[ed]
        add_riding(e, prov, cands, 1, num(t["Electors"]), num(t["Total Ballots Cast"]))
        ridings[ed] = {"prov": prov, "name": rname.split("/")[0].strip(), "cands": cands, "electors": num(t["Electors"]), "ballots": num(t["Total Ballots Cast"])}
    return e, ridings


TRANSP_FAM = {
    "Liberal Party of Canada": "LIB", "Conservative Party of Canada": "CON", "New Democratic Party": "NDP", "Bloc Québécois": "BQ",
    "Green Party of Canada": "GRN", "People's Party of Canada": "PPC", "Independent": "IND", "No Affiliation": "IND",
}


def read_transp():
    out = {}
    rows = list(csv.reader(open(RAW / "transp2021_343.csv", encoding="utf-8-sig")))
    head = rows[0]
    for r in rows[1:]:
        if not r or not r[2].strip().isdigit():
            continue
        v = collections.Counter()
        for i, h in enumerate(head):
            if i < 5 or r[i] in ("NA", ""):
                continue
            en = h.split("/")[0].strip()
            if en in ("Rejected_Ballots", "Transposed_Votes", "Registered_Electors", "Estimated_Turnout"):
                continue
            if en in TRANSP_FAM or en.startswith(tuple(TRANSP_FAM)):
                f = next(f for k, f in TRANSP_FAM.items() if en.startswith(k))
            else:
                f = "OTH"
            try:
                v[f] += int(r[i])
            except ValueError:
                continue
        I = {h: i for i, h in enumerate(head)}
        out[r[2].strip()] = {"v": dict(v), "prov": PROV_ID[int(r[0])], "el": num(r[I["Registered_Electors"]])}
    return out, head


def finish(e):
    e = dict(e)
    e["votes"] = dict(e["votes"])
    e["seats"] = dict(e["seats"])
    e["prov"] = {k: {"votes": dict(p["votes"]), "seats": dict(p["seats"]), "valid": p["valid"], "eligible": p["eligible"], "ridings": p["ridings"]}
                 for k, p in sorted(e["prov"].items(), key=lambda kv: PROV.index(kv[0]))}
    return e


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    els = read_winer()
    ec = {}
    for y in (2015, 2019, 2021, 2025):
        els[y], ec[y] = read_ec(y)
    elections = [finish(els[y]) for y in sorted(els)]
    for e in elections:
        print(e["year"], e["seatsTotal"], {k: e["seats"].get(k, 0) for k in ORDER if e["seats"].get(k)}, "akklamert", e["acclaimed"])
    # kretser: 2025 og 2021 omregnet
    tr, _ = read_transp()
    k25 = {}
    for ed, d in ec[2025].items():
        v = collections.Counter()
        for f, n, _ in d["cands"]:
            v[f] += n
        ranked = sorted(d["cands"], key=lambda c: -c[1])
        k25[ed] = {"v": dict(v), "w": ranked[0][0], "wn": ranked[0][2], "c": [[f, n, nm] for f, n, nm in ranked[:6]], "el": d["electors"], "bal": d["ballots"]}
    k21 = {ed: {"v": d["v"], "w": max(d["v"], key=d["v"].get)} for ed, d in tr.items()}
    names = {ed: {"navn": d["name"], "prov": d["prov"]} for ed, d in ec[2025].items()}
    data = {"parties": PARTIES, "order": ORDER, "provinces": PROV, "provNames": PROV_NB, "elections": elections}
    (OUT / "canada.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kretser.json").write_text(json.dumps({"names": names, "2025": k25, "2021": k21}, ensure_ascii=False, separators=(",", ":")))
    print("2021 omregnet:", collections.Counter(d["w"] for d in k21.values()))
    print("skrev", OUT)


if __name__ == "__main__":
    main()
