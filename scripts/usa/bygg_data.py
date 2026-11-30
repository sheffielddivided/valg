#!/usr/bin/env python3
"""Bygger land/usa/data/*.json fra rådataene i data/usa/raw (se hent_data.py).

Representantenes hus:
  1976–2018  MIT Election Data and Science Lab, «U.S. House 1976–2018» (constituency-returns, CC0)
  2020, 2022 Federal Election Commission, «Federal Elections 2020/2022» (US House Results by State)
  2024       Clerk of the House, «Statistics of the Presidential and Congressional Election of
             November 5, 2024» (PDF, lest med pdftotext -layout)
Presidentvalg 1976–2024: MIT Election Data and Science Lab, «U.S. President 1976–2024» (CC0).

Vinneren i hver krets er kandidaten med flest stemmer i det ordinære valget (eller i en
omvalgsrunde der den finnes, som i Louisiana og Georgia). Kandidater på flere partilister
(«fusion» i New York og Connecticut) får stemmene samlet. I Maine 2018 avgjorde rangert
stemmegivning (RCV) 2. distrikt; der brukes det offisielle utfallet.

Utdata:
  land/usa/data/usa.json      nasjonale tall og delstatstall per valg (huset og valgmannskollegiet)
  land/usa/data/distrikter.json  resultater per distrikt 2024
"""
import collections
import csv
import json
import pathlib
import re
import subprocess

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "usa" / "raw"
OUT = ROOT / "land" / "usa" / "data"

PARTIES = {
    "D": {"name": "Demokratene", "short": "Demokrater", "color": "#2f6fd6"},
    "R": {"name": "Republikanerne", "short": "Republikanere", "color": "#d6312f"},
    "L": {"name": "Libertarian Party", "short": "Libertarianere", "color": "#d9a400"},
    "G": {"name": "Green Party", "short": "Grønne", "color": "#3c9a3c"},
    "O": {"name": "Uavhengige og andre", "short": "Andre", "color": "#9a9a9a"},
}
ORDER = ["D", "G", "O", "L", "R"]

STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut",
    "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois",
    "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland",
    "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska",
    "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina",
    "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island",
    "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia",
    "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
NAME_TO_PO = {v.upper(): k for k, v in STATES.items()}
FIPS = {"AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11", "FL": "12", "GA": "13",
        "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24", "MA": "25",
        "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36",
        "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48",
        "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56"}

# Rangert stemmegivning: offisiell vinner der førstevalgene ga en annen leder.
RCV_WINNER = {(2018, "ME", 2): "D"}


def party_code(s):
    s = (s or "").strip().lower()
    if not s:
        return "O"
    if "republican" in s or s in ("r", "rep") or s.endswith("/r") or s.startswith("r/"):
        return "R"
    if "democrat" in s or s in ("d", "dem", "dfl") or s.endswith("/d") or s.startswith("d/") or "farmer-labor" in s or "dfl" in s:
        return "D"
    if "libertarian" in s or s in ("lib", "l"):
        return "L"
    if "green" in s or s in ("gre", "grn", "g"):
        return "G"
    return "O"


def fec_party(s):
    s = (s or "").replace("*", "").strip()
    m = re.match(r"^[WN]\((.*?)\)", s)
    if m:
        s = m.group(1)
    s = s.split("/")[0].strip().upper()
    if s in ("D", "DFL", "DNL", "DEM"):
        return "D"
    if s in ("R", "REP"):
        return "R"
    if s in ("LIB", "L"):
        return "L"
    if s in ("GRE", "GRN", "GLC", "G", "GR"):
        return "G"
    return "O"


def num(v):
    if v in (None, "", "n/a"):
        return 0
    if isinstance(v, (int, float)):
        return int(v)
    try:
        return int(float(str(v).replace(",", "").strip()))
    except ValueError:
        return 0


# ------------------------------------------------------------ lesere: én post per distrikt
# distrikt = {"state": "AL", "d": 1, "cands": [(parti, stemmer, navn)], "winner": parti}

def read_medsl():
    out = collections.defaultdict(dict)  # år -> (stat, distrikt) -> data
    runoff = collections.defaultdict(dict)
    blank_party = collections.defaultdict(set)
    special = collections.defaultdict(dict)  # f.eks. Texas 1996: rettsbestemt åpent valg i november
    for r in csv.DictReader(open(RAW / "medsl_house_1976_2018.csv", encoding="latin-1")):
        if r["stage"] != "gen" and r["special"] != "TRUE":
            continue  # primærvalg (men Texas' åpne novembervalg 1996 og 2006 er kodet som spesialvalg)
        y = int(r["year"])
        key = (r["state_po"], int(r["district"]))
        target = special if r["special"] == "TRUE" else runoff if r["runoff"] == "TRUE" else out
        d = target[y].setdefault(key, {"state": r["state_po"], "d": int(r["district"]), "c": collections.OrderedDict()})
        name = r["candidate"].strip() or "(blank)"
        v = max(0, num(r["candidatevotes"]))
        p = party_code(r["party"])
        if not r["party"].strip() or r["party"].strip().upper() == "NA":
            blank_party[y].add(name)
        if r["writein"] == "TRUE" and not r["candidate"]:
            name = "write-in"
        c = d["c"].setdefault(name, [p, 0])
        if c[0] not in ("D", "R") and p in ("D", "R"):
            c[0] = p
        c[1] += v
    out.pop(None, None)
    for y, ds in special.items():
        for key, d in ds.items():
            if key not in out[y]:
                out[y][key] = d
    known = {}
    for y, ds in out.items():
        for d in ds.values():
            for n, (p, v) in d["c"].items():
                if p in ("D", "R"):
                    known[n] = p
    res = {}
    for y, ds in out.items():
        res[y] = {}
        for key, d in ds.items():
            cands = [(known.get(n, p) if p == "O" and n in blank_party.get(y, set()) else p, v, n) for n, (p, v) in d["c"].items()]
            win_src = runoff.get(y, {}).get(key)
            if win_src:
                rc = [(p, v, n) for n, (p, v) in win_src["c"].items()]
                winner = max(rc, key=lambda c: c[1])[0]
            else:
                winner = max(cands, key=lambda c: c[1])[0] if cands else "O"
            winner = RCV_WINNER.get((y, key[0], key[1]), winner)
            res[y][key] = {"state": key[0], "d": key[1], "cands": cands, "winner": winner}
    return res


def read_fec(year):
    wb = openpyxl.load_workbook(RAW / f"fec{year}.xlsx", read_only=True)
    ws = [w for w in wb.worksheets if "US House Results" in w.title][0]
    rows = ws.iter_rows(values_only=True)
    head = [str(h or "").strip().upper() for h in next(rows)]
    ix = lambda prefix: next(i for i, h in enumerate(head) if h.startswith(prefix))
    i_st, i_d, i_id, i_tot, i_party = ix("STATE ABBREVIATION"), ix("DISTRICT"), ix("FEC ID"), ix("TOTAL VOTES"), ix("PARTY")
    i_name = head.index("CANDIDATE NAME")
    i_ge, i_ro = ix("GENERAL VOTES"), ix("GE RUNOFF ELECTION VOTES")
    by = collections.defaultdict(lambda: collections.OrderedDict())
    ro = collections.defaultdict(dict)
    for r in rows:
        st = r[i_st]
        dist = str(r[i_d] or "").strip()
        if "unexpired" in dist.lower():
            continue  # ekstravalg for resten av en periode (f.eks. Indiana 2. distrikt 2022)
        dist = re.sub(r"-.*$", "", dist)
        if st not in STATES or st == "DC" or not dist.isdigit() or r[i_tot]:
            continue  # summerings-/overskriftsrader
        if int(dist) > 60:
            continue
        if str(r[i_party] or "").startswith("Combined"):
            continue  # summen av partilinjene, som legges sammen under
        unopposed = isinstance(r[i_ge], str) and "unopposed" in r[i_ge].lower()
        ge = num(r[i_ge]) if not isinstance(r[i_ge], str) else 0
        if not ge and not unopposed and not r[i_ro]:
            continue
        cid = str(r[i_id] or "").strip()
        name = str(r[i_name] or "").strip() or "Scattered"
        key = cid if cid and cid != "n/a" else name
        p = fec_party(str(r[i_party] or ""))
        c = by[(st, int(dist))].setdefault(key, [p, 0, name])
        if c[0] not in ("D", "R") and p in ("D", "R"):
            c[0] = p
        c[1] += ge
        if r[i_ro] not in (None, "") and not isinstance(r[i_ro], str):
            ro[(st, int(dist))][key] = (c[0], num(r[i_ro]))
    res = {}
    for key, cs in by.items():
        cands = [(p, v, n) for (p, v, n) in cs.values()]
        if key in ro:
            winner = max(ro[key].values(), key=lambda x: x[1])[0]
        else:
            winner = max(cands, key=lambda c: c[1])[0]
        res[key] = {"state": key[0], "d": key[1] if key[1] else 0, "cands": cands, "winner": winner}
    return res


def read_clerk(year):
    txt = subprocess.run(["pdftotext", "-layout", str(RAW / f"clerk_statistics{year}.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    res = {}
    state = None
    in_house = False
    cur = None
    dist = 0
    names = {v.upper() for v in STATES.values()}
    line_re = re.compile(r"^\s*(?:(\d+)\.\s+)?(.+?)\s*\.{3,}[\s.]*([\d,]+|\(\d+\))\s*$")
    for raw in txt.splitlines():
        s = raw.strip()
        if not s:
            continue
        base = s.split("—")[0].strip()
        if base in names and len(s) < 40:
            state = NAME_TO_PO[base]
            continue
        if s.startswith("FOR UNITED STATES REPRESENTATIVE") or s.startswith("FOR REPRESENTATIVE"):
            in_house = True
            dist = dist if "Continued" in s else 0
            continue
        if s.startswith("FOR ") or s.startswith("Recapitulation"):
            in_house = False
            continue
        if not in_house or state is None:
            continue
        if s == "AT LARGE":
            dist = 0
            continue
        m = line_re.match(raw)
        if not m:
            continue
        no, label = m.group(1), m.group(2).strip()
        votes = 0 if m.group(3).startswith("(") else num(m.group(3))  # «(1)»: fotnote, valgt uten motkandidat
        if no:
            dist = int(no)
        key = (state, dist)
        d = res.setdefault(key, {"state": state, "d": dist, "c": []})
        low = label.lower()
        if low.startswith(("blank", "void", "over vote", "under vote", "overvote", "undervote", "continuing ballots", "exhausted ballots")):
            continue
        if "," in label and not low.startswith(("write-in", "scatter")):
            name, party = label.rsplit(",", 1)
            cur = [party_code(party), votes, name.strip()]
            d["c"].append(cur)
        elif raw.startswith(" " * 8) and cur is not None and d["c"] and cur is d["c"][-1] and not low.startswith(("write-in", "scatter", "all others")):
            # tilleggslinje for samme kandidat (fusjon, f.eks. Conservative / Working Families)
            cur[1] += votes
        else:
            d["c"].append(["O", votes, label])
            cur = None
    out = {}
    for key, d in res.items():
        cands = [tuple(c) for c in d["c"]]
        if not cands:
            continue
        out[key] = {"state": key[0], "d": key[1], "cands": cands, "winner": max(cands, key=lambda c: c[1])[0]}
    return out


# ------------------------------------------------------------ analyse

def effgap(dists):
    """Effektivitetsgap (to-partistemmer), positiv = favoriserer republikanerne. Bare kretser med begge partier."""
    wd = wr = tot = 0
    for d in dists:
        vd = sum(v for p, v, _ in d["cands"] if p == "D")
        vr = sum(v for p, v, _ in d["cands"] if p == "R")
        t = vd + vr
        if not t or not vd or not vr:
            continue
        need = t / 2
        if vd > vr:
            wd += vd - need
            wr += vr
        else:
            wr += vr - need
            wd += vd
        tot += t
    return (wd - wr) / tot * 100 if tot else None


def build_house(year, dists):
    e = {"year": year, "votes": collections.Counter(), "seats": collections.Counter(), "uncontested": 0, "states": {}, "districts": len(dists)}
    by_state = collections.defaultdict(list)
    for d in dists.values():
        by_state[d["state"]].append(d)
        fv = collections.Counter()
        for p, v, _ in d["cands"]:
            fv[p] += v
        e["votes"].update(fv)
        e["seats"][d["winner"]] += 1
        major = [p for p in ("D", "R") if fv.get(p)]
        if len(major) < 2:
            e["uncontested"] += 1
    for st, ds in sorted(by_state.items()):
        v = collections.Counter()
        s = collections.Counter()
        unc = 0
        for d in ds:
            for p, n, _ in d["cands"]:
                v[p] += n
            s[d["winner"]] += 1
            if sum(1 for p in ("D", "R") if any(c[0] == p and c[1] for c in d["cands"])) < 2:
                unc += 1
        e["states"][st] = {"votes": dict(v), "seats": dict(s), "uncontested": unc, "eg": effgap(ds) if len(ds) >= 2 else None}
    e["effgap"] = effgap(list(dists.values()))
    e["votes"] = dict(e["votes"])
    e["seats"] = dict(e["seats"])
    return e


EC_SPLIT = {  # elektorer i Maine og Nebraska som gikk til en annen enn delstatsvinneren (per distrikt)
    2008: {"NE": ("D", 1)}, 2016: {"ME": ("R", 1)}, 2020: {"ME": ("R", 1), "NE": ("D", 1)}, 2024: {"ME": ("R", 1), "NE": ("D", 1)},
}


def build_president(house_seats_by_year):
    rows = list(csv.DictReader(open(RAW / "president_1976_2024.csv", encoding="utf-8")))
    # samme kandidat på flere partilinjer (f.eks. Conservative/Liberal i New York) slås sammen
    cand = collections.defaultdict(lambda: [None, 0])
    for r in rows:
        y = int(r["year"])
        p = r["party_simplified"].upper()
        code = "D" if p == "DEMOCRAT" else "R" if p == "REPUBLICAN" else "L" if p == "LIBERTARIAN" else "O"
        name = r["candidate"].strip() or f"_{code}"
        c = cand[(y, r["state_po"], name)]
        if c[0] not in ("D", "R"):
            c[0] = code if c[0] is None or code in ("D", "R") else c[0]
        c[1] += num(r["candidatevotes"])
    # navn som skrives ulikt i ulike delstater: partiet bestemmes av den største linjen nasjonalt
    by = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for (y, st, _), (code, v) in cand.items():
        by[y][st][code] += v
    out = []
    for y in sorted(by):
        # elektorer: antall husseter i delstaten (fra husdata samme år) + 2; DC 3
        hs = house_seats_by_year[y]
        st = {}
        ec = collections.Counter()
        for po, v in by[y].items():
            n = 3 if po == "DC" else hs.get(po, 1) + 2
            w = max(("D", "R", "L", "O"), key=lambda k: v.get(k, 0))
            ev = {w: n}
            if po in EC_SPLIT.get(y, {}):
                p2, k = EC_SPLIT[y][po]
                ev[w] -= k
                ev[p2] = ev.get(p2, 0) + k
            ec.update(ev)
            st[po] = {"votes": dict(v), "ev": ev, "electors": n}
        votes = collections.Counter()
        for v in by[y].values():
            votes.update(v)
        out.append({"year": y, "votes": dict(votes), "ev": dict(ec), "states": st})
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    dists = read_medsl()
    dists[2020] = read_fec(2020)
    dists[2022] = read_fec(2022)
    dists[2024] = read_clerk(2024)
    house = []
    seats_by_year = {}
    for y in sorted(dists):
        e = build_house(y, dists[y])
        house.append(e)
        cnt = collections.Counter(d["state"] for d in dists[y].values())
        seats_by_year[y] = cnt
        print(y, e["districts"], e["seats"], "ukonkurrert", e["uncontested"], "EG %.1f" % e["effgap"])
    pres = build_president({y: seats_by_year[y] for y in seats_by_year})
    for p in pres:
        print("pres", p["year"], p["ev"])
    data = {"parties": PARTIES, "order": ORDER, "states": STATES, "fips": FIPS, "house": house, "president": pres}
    (OUT / "usa.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    # distrikter 2024 for kartet
    k = {}
    for (st, d), x in dists[2024].items():
        v = collections.Counter()
        for p, n, _ in x["cands"]:
            v[p] += n
        ranked = sorted(x["cands"], key=lambda c: -c[1])
        k[f"{FIPS[st]}{d:02d}"] = {"st": st, "d": d, "v": dict(v), "w": x["winner"], "c": [[p, n, nm] for p, n, nm in ranked[:5]]}
    (OUT / "distrikter.json").write_text(json.dumps(k, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT)


if __name__ == "__main__":
    main()
