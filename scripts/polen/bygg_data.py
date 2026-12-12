#!/usr/bin/env python3
"""Bygger land/polen/data/polen.json og omrader.json fra KBW-dataene i data/polen/raw/ (se hent_data.py).

  * Stemmene på hver liste i hver valgkrets er summen av kandidatstemmene (i Polen stemmer velgerne på en kandidat,
    og listens stemmer er summen). Setene per liste og krets er kandidatene merket valgt (O/T/Tak); i 1991–1997 er
    setene fra landslistene merket K og samles i et eget nasjonalt nivå.
  * Manntall, frammøte og gyldige stemmer per krets er fra kretstabellen, eller summert fra gminaene (2007, 2011).
  * Kartet bruker powiat-tabellene 2001–2023 (TERYT med fire sifre).
    python3 scripts/polen/bygg_data.py
"""
import glob
import io
import json
import pathlib
import re
import sys
import zipfile
import csv
from collections import defaultdict

import openpyxl
import xlrd

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "polen" / "raw"
OUT = ROOT / "land" / "polen" / "data"
AAR = ["1991", "1993", "1997", "2001", "2005", "2007", "2011", "2015", "2019", "2023"]
DATO = {"1991": "1991-10-27", "1993": "1993-09-19", "1997": "1997-09-21", "2001": "2001-09-23", "2005": "2005-09-25",
        "2007": "2007-10-21", "2011": "2011-10-09", "2015": "2015-10-25", "2019": "2019-10-13", "2023": "2023-10-15"}

PARTIER = {
    "SLD": {"name": "Venstrealliansen (SLD; LiD 2007, ZL 2015, Lewica 2019–2023)", "short": "SLD/Lewica", "color": "#c8102e"},
    "UP": {"name": "Arbeidsunionen (UP; Solidarność Pracy 1991)", "short": "UP", "color": "#e8708a"},
    "RP": {"name": "Ruch Palikota", "short": "RP", "color": "#f28c28"},
    "RAZ": {"name": "Razem", "short": "Razem", "color": "#8b1d55"},
    "SO": {"name": "Samoobrona", "short": "Samoobrona", "color": "#7a5c2e"},
    "PSL": {"name": "Bondepartiet (PSL)", "short": "PSL", "color": "#2e8b3d"},
    "TD": {"name": "Tredje vei (Polska 2050 og PSL, 2023)", "short": "TD", "color": "#e0b000"},
    "UW": {"name": "Den demokratiske union / Frihetsunionen (UD, UW)", "short": "UD/UW", "color": "#f2a900"},
    "KLD": {"name": "Liberal-demokratisk kongress (KLD)", "short": "KLD", "color": "#4aa3df"},
    "N": {"name": "Nowoczesna", "short": "N", "color": "#2f5fa8"},
    "KO": {"name": "Borgerplattformen (PO; KO fra 2019)", "short": "PO/KO", "color": "#f68b1f"},
    "BBWR": {"name": "Den partiløse blokken for reformer (BBWR)", "short": "BBWR", "color": "#7f8c8d"},
    "AWS": {"name": "Solidaritet (NSZZ «S» 1991–93, AWS 1997, AWSP 2001)", "short": "AWS", "color": "#5a2d82"},
    "PC": {"name": "Senterforbundet (POC 1991, PC 1993)", "short": "PC", "color": "#3c5a9a"},
    "PIS": {"name": "Lov og rettferdighet (PiS)", "short": "PiS", "color": "#263778"},
    "WAK": {"name": "Katolsk valgaksjon (WAK 1991, Ojczyzna 1993)", "short": "WAK", "color": "#8e6fb5"},
    "KPN": {"name": "Konføderasjonen for et uavhengig Polen (KPN)", "short": "KPN", "color": "#6b4f2a"},
    "ROP": {"name": "Bevegelsen for Polens gjenreisning (ROP)", "short": "ROP", "color": "#9c7d4f"},
    "LPR": {"name": "Polske familiers liga (LPR)", "short": "LPR", "color": "#4d7a3a"},
    "PL": {"name": "Bondeavtalen (PL)", "short": "PL", "color": "#7fb069"},
    "PPPP": {"name": "Ølvennenes parti (PPPP)", "short": "PPPP", "color": "#d4a017"},
    "KUK": {"name": "Kukiz'15", "short": "Kukiz'15", "color": "#111111"},
    "KON": {"name": "Konfederacja (KORWiN, UPR, Nowa Prawica før 2019)", "short": "Konf.", "color": "#1b3d6d"},
    "BS": {"name": "Bezpartyjni Samorządowcy", "short": "BS", "color": "#5f8fa8"},
    "MN": {"name": "Den tyske minoriteten (MN)", "short": "MN", "color": "#b5b5b5"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#9a9a9a"},
}
ORDER = ["SLD", "UP", "RAZ", "RP", "SO", "PSL", "TD", "PL", "UW", "KLD", "N", "KO", "PPPP", "BBWR", "MN", "OTH", "BS",
         "AWS", "PC", "WAK", "KPN", "ROP", "LPR", "KUK", "PIS", "KON"]

# Komiteenavn (små bokstaver) → partigruppe. Første treff gjelder.
GRUPPER = [
    (r"lewica i demokraci|zjednoczona lewica|sojusz lewicy demokratycznej|sojuszu lewicy demokratycznej|nowa lewica", "SLD"),
    (r"unia pracy|unii pracy|solidarność pracy", "UP"),
    (r"ruch palikota", "RP"),
    (r"partia razem", "RAZ"),
    (r"samoobrona", "SO"),
    (r"trzecia droga", "TD"),
    (r"polskie stronnictwo ludowe - porozumienie ludowe", "PSL"),
    (r"polskie stronnictwo ludowe|polskiego stronnictwa ludowego", "PSL"),
    (r"porozumienie ludowe", "PL"),
    (r"unia demokratyczna|unii wolności|unia wolności", "UW"),
    (r"kongres liberalno-demokratyczny", "KLD"),
    (r"nowoczesna", "N"),
    (r"platforma obywatelska|koalicja obywatelska", "KO"),
    (r"bezpartyjny blok wspierania reform", "BBWR"),
    (r"akcja wyborcza solidarność|nszz \"solidarność\"$|komisja krajowa nszz \"solidarność\"", "AWS"),
    (r"prawo i sprawiedliwość", "PIS"),
    (r"porozumienie obywatelskie centrum|^porozumienie centrum", "PC"),
    (r"wyborcza akcja katolicka|katolicki komitet wyborczy \"ojczyzna\"", "WAK"),
    (r"konfederacja polski niepodległej", "KPN"),
    (r"ruchu odbudowy polski", "ROP"),
    (r"liga polskich rodzin", "LPR"),
    (r"przyjaciół piwa", "PPPP"),
    (r"kukiz", "KUK"),
    (r"konfederacja wolność|korwin|unia polityki realnej|nowa prawica|platformy janusza korwin", "KON"),
    (r"bezpartyjni samorządowcy|koalicja bezpartyjni", "BS"),
    (r"mniejszość niemiecka|mniejszości niemieckiej|niemców|niemiecka mniejszość|niemiecka wspólnota", "MN"),
]


# Valgkoalisjoner som ikke heter «Koalicyjny komitet …» (sperregrense 8 %). Ojczyzna fikk 6,4 % i 1993 og ingen seter.
KOALISJONER = {"1993": r"ojczyzna|^sojusz lewicy demokratycznej$", "1997": r"akcja wyborcza solidarność|sojuszu lewicy demokratycznej"}


def gruppe(navn):
    n = navn.lower()
    for monster, g in GRUPPER:
        if re.search(monster, n):
            return g
    return "OTH"


def kort(navn):
    """Kortere listenavn: uten «Komitet Wyborczy …» foran."""
    n = re.sub(r"\s+", " ", navn).strip()
    n = re.sub(r"^(koalicyjny komitet wyborczy( -)?|komitet wyborczy wyborców|komitet wyborczy|komitet wykonawczy|"
               r"krajowy komitet wyborczy|zarząd główny|zarząd|naczelny komitet wykonawczy|rada naczelna|"
               r"prezydium rady naczelnej|komitet wyborczy obywateli)\s+", "", n, flags=re.I)
    return n.strip(' "')[:90]


def rader(sti, indre=None):
    sti = str(sti)
    if sti.endswith(".zip"):
        z = zipfile.ZipFile(sti)
        navn = indre or [n for n in z.namelist() if not re.search(r"proc", n) and n.endswith((".xls", ".xlsx", ".csv"))][0]
        data, sti = z.read(navn), navn
    else:
        data = open(sti, "rb").read()
    if sti.endswith(".csv"):
        try:
            tekst = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            tekst = data.decode("cp1250")
        return list(csv.reader(io.StringIO(tekst), delimiter=";"))
    if sti.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True)
        return [["" if c is None else c for c in r] for r in wb.worksheets[0].iter_rows(values_only=True)]
    ark = xlrd.open_workbook(file_contents=data).sheet_by_index(0)
    return [ark.row_values(i) for i in range(ark.nrows)]


def tall(x):
    s = str(x).strip().replace("\xa0", "").replace(" ", "")
    if s in ("", "x", "-", "None"):
        return 0
    return int(round(float(s.replace(",", "."))))


def kol(hode, *monstre, unntak=None):
    for m in monstre:
        for i, h in enumerate(hode):
            h = re.sub(r"\s+", " ", str(h)).strip().lower()
            if re.search(m, h) and not (unntak and re.search(unntak, h)):
                return i
    raise KeyError(monstre)


def okr_nr(x):
    m = re.match(r"\s*(\d+)", str(x))
    return str(int(m.group(1))) if m else None


def fil(aar, navn):
    f = glob.glob(str(RAW / aar / f"{navn}.*"))
    return f[0] if f else None


def kandidater(aar):
    r = rader(fil(aar, "kand"))
    h = [str(x) for x in r[0]]
    ko, ci, mi = 0, kol(h, r"komitet"), kol(h, r"mandat")
    li = kol(h, r"^nr\s*listy", r"^lista$")
    nummer = {}
    vi = kol(h, r"^l\. głosów$", r"^l\. gł\.$", r"^głosy$", r"^gł\.$", r"^liczba głosów$")
    stemmer = defaultdict(lambda: defaultdict(int))  # krets → liste → stemmer
    seter = defaultdict(lambda: defaultdict(int))
    nasjonalt = defaultdict(int)
    for x in r[1:]:
        o = okr_nr(x[ko])
        if not o:
            continue
        k = re.sub(r"\s+", " ", str(x[ci])).strip()
        stemmer[o][k] += tall(x[vi])
        nummer[(o, str(tall(x[li])))] = k
        m = str(x[mi]).strip()
        if m in ("O", "T", "Tak"):
            seter[o][k] += 1
        elif m == "K":
            nasjonalt[k] += 1
    return stemmer, seter, nasjonalt, nummer


def listestemmer(aar, nummer):
    """Offisielle stemmer per liste og krets fra krets- eller gminatabellen, koblet til komiteene via listenummeret."""
    r = rader(fil(aar, "okreg") or fil(aar, "gm"))
    i0 = 0
    while not any(re.match(r"\d+ - |komitet|koalicyjny|listy nr", str(c), re.I) for c in r[i0]):
        i0 += 1
    h = [re.sub(r"\s+", " ", str(c)).strip() for c in r[i0]]
    navn_til_komite = {}
    for (o, nr), k in nummer.items():
        navn_til_komite.setdefault(k.upper(), k)
    kolonner = []
    for i, c in enumerate(h):
        m = re.match(r"(\d+) - ", c) or re.match(r"listy nr (\d+)$", c, re.I)
        if m:
            kolonner.append((i, m.group(1), None))
        elif re.match(r"komitet|koalicyjny", c, re.I):
            kolonner.append((i, None, navn_til_komite.get(re.sub(r" - ZPOW-.*$", "", c).upper())))
    ut = defaultdict(lambda: defaultdict(int))
    for x in r[i0 + 1:]:
        o = okr_nr(x[0])
        if not o or "polska" in str(x[0]).lower():
            continue
        for i, nr, k in kolonner:
            n = tall(x[i])
            if not n:
                continue
            k = k or nummer.get((o, nr))
            if not k:
                raise KeyError((aar, o, h[i]))
            ut[o][k] += n
    return ut


def kretstall(aar):
    """Manntall, frammøte og gyldige stemmer per krets, og navnet på kretsen."""
    ut = {}
    if aar in ("2007", "2011"):
        r = rader(fil(aar, "gm"))
        h = r[0]
        el = kol(h, r"^upr\.$", r"uprawnionych")
        vo = kol(h, r"^frekw\.$", r"kart wydanych")
        va = kol(h, r"^ważne$", r"^głosy ważne$")
        for x in r[1:]:
            o = okr_nr(x[0])
            if not o:
                continue
            d = ut.setdefault(o, {"el": 0, "vo": 0, "va": 0})
            d["el"] += tall(x[el]); d["vo"] += tall(x[vo]); d["va"] += tall(x[va])
        return ut
    r = rader(fil(aar, "okreg"))
    h = r[0]
    el = kol(h, r"^l\. upr\.$", r"uprawnieni", r"^upr\.$", r"^liczba wyborców uprawnionych", r"^liczba wyborców$")
    vo = kol(h, r"karty wydane", r"^wydane karty$", r"^liczba wyborców, którym wydano karty do głosowania$",
             r"^liczba wyborców, którym wydano karty", r"^gł\. odd\.$", r"^głosy oddane$", r"^odd\.$",
             unntak=r"pakiet|zaświadcz|pełnomoc|w lokalu wyborczym")
    va = kol(h, r"^gl\. ważne$", r"^głosy ważne$", r"^ważne$", r"^liczba głosów ważnych")
    navn = None
    for m in (r"siedziba", r"^obszar"):
        try:
            navn = kol(h, m)
            break
        except KeyError:
            pass
    for x in r[1:]:
        o = okr_nr(x[0])
        if not o or "polska" in str(x[0]).lower():
            continue
        n = str(x[navn]).strip() if navn is not None else re.sub(r"^\d+\s*-\s*", "", str(x[0])).strip()
        ut[o] = {"el": tall(x[el]), "vo": tall(x[vo]), "va": tall(x[va]), "n": n}
    return ut


NAVN_41 = None


NUMMER = {}


def bygg_aar(aar):
    global NAVN_41
    _, seter, nasjonalt, nummer = kandidater(aar)
    NUMMER[aar] = nummer
    stemmer = listestemmer(aar, nummer)
    kt = kretstall(aar)
    if aar == "2015":
        NAVN_41 = {o: d["n"] for o, d in kt.items()}
    lister = defaultdict(lambda: [0, 0])
    by = {}
    for o in sorted(stemmer, key=int):
        v = {k: n for k, n in stemmer[o].items() if n}
        s = {k: n for k, n in seter[o].items() if n}
        for k, n in v.items():
            lister[k][0] += n
        for k, n in s.items():
            lister[k][1] += n
        d = kt[o]
        by[o] = {"v": v, "s": s, "el": d["el"], "vo": d["vo"]}
        if abs(sum(v.values()) - d["va"]) > max(50, 0.002 * d["va"]):
            print(f"  {aar} krets {o}: kandidatstemmer {sum(v.values())} mot gyldige {d['va']}", file=sys.stderr)
    for k, n in nasjonalt.items():
        lister[k][1] += n
    navn = {o: (kt[o].get("n") or "") for o in by}
    return by, lister, dict(nasjonalt), navn


def powiat(aar):
    f = fil(aar, "pow")
    if not f:
        return None
    r = rader(f)
    h = [str(x) for x in r[0]]
    ti = kol(h, r"teryt", r"kod pow")
    try:
        oi = kol(h, r"^nr okr", r"^okręg", r"^okr\.?$", r"^numer okręgu")
    except KeyError:
        oi = None
    el = kol(h, r"^l\. upr\.$", r"^uprawnieni", r"^upr\.$", r"^liczba wyborców uprawnionych", r"^liczba uprawnionych",
             r"^liczba wyborców$")
    vo = kol(h, r"karty wydane", r"^wydane karty$", r"^liczba kart wydanych$", r"^liczba wyborców, którym wydano karty do głosowania$",
             r"^liczba wyborców, którym wydano karty", r"^frekw\.$", unntak=r"pakiet|zaświadcz|pełnomoc|w lokalu")
    ni = kol(h, r"^powiat$")
    nummer = NUMMER[aar]
    navn_til_komite = {k.upper(): k for k in nummer.values()}
    kolonner = []
    for i, c in enumerate(h):
        c = re.sub(r"\s+", " ", c).strip()
        m = re.match(r"(\d+) - ", c)
        if m:
            kolonner.append((i, m.group(1), None))
        elif re.match(r"komitet|koalicyjny", c, re.I):
            navn = re.sub(r" - ZPOW-.*$", "", c)
            kolonner.append((i, None, navn_til_komite.get(navn.upper(), navn)))
    # Listenummer uten krets (fil uten kretskolonne): det vanligste komiteenavnet for nummeret.
    per_nr = defaultdict(lambda: defaultdict(int))
    for (o, nr), k in nummer.items():
        per_nr[nr][k] += 1
    ut = {}
    for x in r[1:]:
        t = re.sub(r"\D", "", str(x[ti]).split(".")[0])
        if not t:
            continue
        t = t.zfill(6)[:4] if len(t) > 4 else t.zfill(4)
        if t[2:] in ("98", "99") or not str(x[ni]).strip() or "statki" in str(x[ni]).lower():  # utlandet og skip
            continue
        t = {"1431": "1465", "0263": "0265"}.get(t, t)  # 2001: powiat warszawski = Warszawa, Wałbrzych fikk ny kode i 2013
        v = defaultdict(int)
        o = okr_nr(x[oi]) if oi is not None else None
        for i, nr, k in kolonner:
            n = tall(x[i])
            if not n:
                continue
            if not k:
                k = nummer.get((o, nr)) or max(per_nr[nr].items(), key=lambda z: z[1])[0]
            v[gruppe(k)] += n
        d = ut.setdefault(t, {"n": str(x[ni]).strip(), "d": okr_nr(x[oi]) if oi is not None else None, "v": defaultdict(int), "el": 0, "vo": 0})
        for k, n in v.items():
            d["v"][k] += n
        d["el"] += tall(x[el]); d["vo"] += tall(x[vo])
    return ut


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    elections, by_district, circles, omr = [], {}, {}, {}
    for aar in AAR:
        by, lister, nasj, navn = bygg_aar(aar)
        S = sum(n for _, n in lister.values())
        votes, seats = defaultdict(int), defaultdict(int)
        rows = []
        for k, (v, s) in sorted(lister.items(), key=lambda x: -x[1][0]):
            g = gruppe(k)
            votes[g] += v
            seats[g] += s
            okr = sum(1 for d in by.values() if k in d["v"])
            koal = bool(re.match(r"koalicyjny", k, re.I) or re.search(KOALISJONER.get(aar, "$^"), k, re.I))
            rows.append([k, kort(k), g, v, s, okr, 1 if koal else 0, 1 if g == "MN" else 0])
        el = sum(d["el"] for d in by.values())
        vo = sum(d["vo"] for d in by.values())
        valid = sum(votes.values())
        e = {"year": int(aar), "id": aar, "date": DATO[aar], "seatsTotal": S, "electorate": el, "voters": vo, "valid": valid,
             "turnout": round(vo / el * 100, 2), "votes": dict(votes), "seats": {k: n for k, n in seats.items() if n},
             "lists": rows, "nat": nasj or None}
        elections.append(e)
        by_district[aar] = by
        circles[aar] = navn
        p = powiat(aar)
        if p:
            omr[aar] = {t: {"n": d["n"], "d": d["d"], "v": dict(d["v"]), "el": d["el"], "vo": d["vo"]} for t, d in p.items()}
        print(aar, S, "seter", len(by), "kretser", f"{e['turnout']} %", {k: n for k, n in sorted(seats.items(), key=lambda x: -x[1]) if n},
              len(p or {}), "powiater")
    # Kretsnavn 2001–2023: setet for valgkommisjonen (fra 2015-tabellen).
    for aar in AAR[3:]:
        circles[aar] = {o: NAVN_41[o] for o in by_district[aar]}
    # Powiat → krets der tabellen mangler kretsen (2019): samme som 2015.
    ref = {t: d["d"] for t, d in omr["2015"].items()}
    for aar, m in omr.items():
        for t, d in m.items():
            if not d["d"]:
                d["d"] = ref.get(t) or omr["2023"].get(t, {}).get("d")
    D = {"parties": PARTIER, "order": ORDER, "circles": circles, "elections": elections, "byDistrict": by_district}
    (OUT / "polen.json").write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")))
    (OUT / "omrader.json").write_text(json.dumps(omr, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT / "polen.json", (OUT / "polen.json").stat().st_size, (OUT / "omrader.json").stat().st_size)


if __name__ == "__main__":
    main()
