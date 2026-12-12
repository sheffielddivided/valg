#!/usr/bin/env python3
"""Bygger land/australia/data/australia.json og opptelling.json fra data/australia/raw/.

* 2004–2025: AEC-nedlastingene (offisielle tall): hver kandidat i hver valgkrets med førstepreferanser,
  to-kandidat-preferert (TCP) og topartipreferert (TPP), manntall, valgdeltakelse, ugyldige stemmer,
  preferanseflyt per parti og Senatet. Hele opptellingen (distribution of preferences) går til opptelling.json.
* 1949–2001: Wikipedia, sidene «Electoral results for the Division of …» (kandidatene og TCP/TPP per krets)
  og artikkelen om hvert valg (partienes førstepreferanser og seter, TPP, valgdeltakelse og Senatet).
"""
import csv
import html
import io
import json
import pathlib
import re
import unicodedata
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "australia" / "raw"
OUT = ROOT / "land" / "australia" / "data"
AAR = [1949, 1951, 1954, 1955, 1958, 1961, 1963, 1966, 1969, 1972, 1974, 1975, 1977, 1980, 1983, 1984, 1987, 1990,
       1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]
AEC_AAR = [2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]
STATER = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"]

# Partigrupper: nøkkel → (navn, kort, farge). Rekkefølgen er rekkefølgen i figurene (venstre til høyre).
PARTIER = {
    "GRN": ("De grønne (Australian Greens)", "Grønne", "#10a04a"),
    "ALP": ("Labor (Australian Labor Party)", "Labor", "#de2c34"),
    "DLP": ("Democratic Labor Party", "DLP", "#8c2f39"),
    "DEM": ("Australian Democrats", "Dem.", "#e8b10f"),
    "CA": ("Centre Alliance / Nick Xenophon Team", "CA", "#9b6bcc"),
    "IND": ("Uavhengige", "Uavh.", "#8f8f8f"),
    "OTH": ("Andre partier", "Andre", "#c4c4c4"),
    "KAP": ("Katter's Australian Party", "KAP", "#b50204"),
    "UAP": ("Palmer United / United Australia Party", "UAP", "#d4b106"),
    "ONP": ("Pauline Hanson's One Nation", "ONP", "#f36c21"),
    "NAT": ("Nationals (Country Party til 1975, National Country Party 1975–82)", "Nat", "#006644"),
    "LIB": ("Liberal (inkl. LNP i Queensland og CLP i Nordterritoriet)", "Lib", "#1c4f9c"),
}
KOALISJON = {"LIB", "NAT"}
# Hvem dannet regjering etter hvert valg (2010: Labor i mindretall med støtte fra Grønne og uavhengige).
REGJERING = {1949: "COA", 1951: "COA", 1954: "COA", 1955: "COA", 1958: "COA", 1961: "COA", 1963: "COA", 1966: "COA", 1969: "COA",
             1972: "ALP", 1974: "ALP", 1975: "COA", 1977: "COA", 1980: "COA", 1983: "ALP", 1984: "ALP", 1987: "ALP", 1990: "ALP",
             1993: "ALP", 1996: "COA", 1998: "COA", 2001: "COA", 2004: "COA", 2007: "ALP", 2010: "ALP", 2013: "COA", 2016: "COA",
             2019: "COA", 2022: "ALP", 2025: "ALP"}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


AEC_KODER = {"ALP": "ALP", "LP": "LIB", "LNP": "LIB", "LNQ": "LIB", "CLP": "LIB", "NP": "NAT", "NAT": "NAT", "NATS": "NAT",
             "GRN": "GRN", "GVIC": "GRN", "ON": "ONP", "HAN": "ONP", "DEM": "DEM", "AUD": "DEM", "DLP": "DLP",
             "PUP": "UAP", "UAPP": "UAP", "KAP": "KAP", "XEN": "CA", "NXT": "CA", "IND": "IND", "NAFD": "IND"}


def aec_gruppe(ab, navn=""):
    if ab in AEC_KODER:
        return AEC_KODER[ab]
    n = navn.lower()
    if "national" in n and "liberal national" not in n:
        return "NAT"
    return "IND" if not ab and "independent" in n else "OTH"


def etternavn(s):
    """AEC skriver etternavn med store bokstaver: «MCCALLUM» → «McCallum», «O'BRIEN» → «O'Brien»."""
    if not re.search(r"[A-Z]{3}", s):
        return s
    s = s.title()
    return re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), s)


def les(aar, navn):
    p = RAW / "aec" / str(aar) / f"{navn}.csv"
    if not p.exists():
        return []
    tekst = p.read_text(encoding="utf-8-sig", errors="replace").splitlines()
    return list(csv.DictReader(io.StringIO("\n".join(tekst[1:]))))


def i(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return 0


def aec_valg(aar):
    """Kretsene og opptellingen fra AEC for ett valg."""
    rader = les(aar, "HouseFirstPrefsByCandidateByVoteTypeDownload")
    valgt = {r["CandidateID"] for r in les(aar, "HouseMembersElectedDownload")}
    tcp = defaultdict(dict)
    for r in les(aar, "HouseTcpByCandidateByVoteTypeDownload"):
        tcp[r["DivisionNm"]][r["CandidateID"]] = i(r["TotalVotes"])
    tpp = {}
    for r in les(aar, "HouseTppByDivisionDownload"):
        tpp[r["DivisionNm"]] = (i(r["Australian Labor Party Votes"]), i(r["Liberal/National Coalition Votes"]))
    deltak = {r["DivisionNm"]: (i(r["Enrolment"]), i(r["Turnout"])) for r in les(aar, "HouseTurnoutByDivisionDownload")}
    kretser = {}
    for r in rader:
        d = r["DivisionNm"]
        k = kretser.setdefault(d, {"n": d, "st": r["StateAb"], "c": [], "ids": [], "inf": 0})
        if r["PartyNm"] == "Informal" or (not r["CandidateID"].strip("0") and not r["Surname"]):
            k["inf"] += i(r["TotalVotes"])
            continue
        navn = f"{r['GivenNm']} {etternavn(r['Surname'])}".strip()
        g = aec_gruppe(r["PartyAb"], r["PartyNm"])
        k["c"].append([navn, g, i(r["TotalVotes"]), 1 if r["CandidateID"] in valgt else 0, 1 if r.get("SittingMemberFl") in ("Y", "#") else 0])
        k["ids"].append(r["CandidateID"])
    # Opptellingen: stemmene til hver kandidat etter hver telling.
    dop = defaultdict(lambda: defaultdict(dict))
    for r in les(aar, "HouseDopByDivisionDownload"):
        if r["CalculationType"] == "Preference Count":
            dop[r["DivisionNm"]][i(r["CountNumber"])][r["CandidateID"]] = i(r["CalculationValue"])
    opptelling = {}
    ut = []
    for d, k in sorted(kretser.items()):
        idx = {cid: j for j, cid in enumerate(k["ids"])}
        t = tcp.get(d, {})
        k["tcp"] = sorted([[idx[cid], v] for cid, v in t.items() if cid in idx], key=lambda x: -x[1])
        if d in tpp:
            a, c = tpp[d]
            k["tpp"] = round(a / (a + c) * 100, 2) if a + c else None
        if d in deltak:
            k["el"], k["to"] = deltak[d]
        if d in dop:
            runder = [[dop[d][n].get(cid, 0) for cid in k["ids"]] for n in sorted(dop[d])]
            opptelling[d] = runder
        del k["ids"]
        ut.append(k)
    return ut, opptelling


# ---------------------------------------------------------------- Wikipedia
WIKI_NAVN = [
    ("one nation", "ONP"), ("greens", "GRN"), ("green", "GRN"), ("democratic labor", "DLP"), ("anti-communist labor", "DLP"),
    ("democrats", "DEM"), ("nick xenophon", "CA"), ("centre alliance", "CA"), ("katter", "KAP"), ("palmer", "UAP"),
    ("united australia party", "UAP"), ("liberal national", "LIB"), ("country liberal", "LIB"), ("liberal movement", "OTH"),
    ("liberal democrat", "OTH"), ("liberal", "LIB"), ("national", "NAT"), ("country party", "NAT"), ("country", "NAT"),
    ("lang labor", "OTH"), ("labor", "ALP"), ("independent", "IND"), ("clp", "LIB"),
]


def wiki_gruppe(navn):
    n = navn.lower().replace("_", " ")
    if "country labor" in n:
        return "ALP"
    if "new country" in n or "communist" in n or "christian" in n:
        return "OTH"
    return next((g for k, g in WIKI_NAVN if k in n), "OTH")


def rens(s):
    s = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->", "", s or "", flags=re.S)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{(?:sortname|sname)\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", s, flags=re.I)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    return html.unescape(s).replace("'''", "").replace("''", "").strip()


def tall(s):
    s = rens(s).replace(",", "").strip()
    m = re.match(r"^(\d+)", s)
    return int(m.group(1)) if m else None


def balansert(tekst, start):
    d, j = 0, start
    while j < len(tekst):
        if tekst.startswith("{{", j):
            d += 1
            j += 2
            continue
        if tekst.startswith("}}", j):
            d -= 1
            j += 2
            if d == 0:
                return tekst[start:j]
            continue
        j += 1
    return tekst[start:]


def toppdel(body):
    deler, d, cur, j = [], 0, "", 0
    while j < len(body):
        to = body[j:j + 2]
        if to in ("[[", "{{"):
            d += 1
            cur += to
            j += 2
            continue
        if to in ("]]", "}}"):
            d -= 1
            cur += to
            j += 2
            continue
        if body[j] == "|" and d == 0:
            deler.append(cur)
            cur = ""
        else:
            cur += body[j]
        j += 1
    deler.append(cur)
    return deler


def malfelt(mal):
    navn = re.match(r"\{\{\s*([^|}]+)", mal).group(1).strip()
    felt, pos = {}, 0
    for d in toppdel(mal[2:-2])[1:]:
        if "=" in d:
            k, v = d.split("=", 1)
            felt[k.strip().lower()] = v.strip()
        else:
            felt[str(pos)] = d.strip()
            pos += 1
    return navn.lower(), felt


DELSTAT = {"New South Wales": "NSW", "Victoria": "VIC", "Queensland": "QLD", "Western Australia": "WA", "South Australia": "SA",
           "Tasmania": "TAS", "the Australian Capital Territory": "ACT", "Australian Capital Territory": "ACT",
           "the Northern Territory": "NT", "Northern Territory": "NT"}


# Åpenbare skrivefeil i Wikipedia-tabellene, rettet mot summen av gyldige stemmer.
RETTELSER = {("Farrer", 1951, "Daniel Byrnes"): 16744}  # 26,744 på siden; 21 678 + 16 744 = 38 422 gyldige

# Kretser uten egen resultatside (se hent_data.py, avsnittet wiki_ekstra): fil -> (krets, delstat).
WIKI_EKSTRA = {"Namadgi": ("Namadgi", "ACT"), "Dickson 1993": ("Dickson", "QLD")}


def wiki_kretser():
    """{år: [krets]} for 1949–2001 fra sidene «Electoral results for the Division of …», i samme form som AEC-kretsene."""
    ut = defaultdict(list)
    sider = [(p, None) for p in sorted((RAW / "wiki_div").glob("*.txt"))]
    sider += [(RAW / "wiki_ekstra" / f"{fil}.txt", v) for fil, v in WIKI_EKSTRA.items()]
    for p, fast in sider:
        tekst = p.read_text()
        # Bare føderale kretser: sidene har navigasjonsmalen for delstatens føderale kretser.
        ms = re.search(r"\{\{Electoral results for the Australian federal divisions (?:of|in) ([^}|]+)\}\}", tekst)
        divisjon = re.sub(r"\s*\(.*\)$", "", p.stem)
        if fast:
            divisjon, st = fast
        elif ms and "Capital and Northern" in ms.group(1):  # felles navigasjonsmal for territoriene
            st = "NT" if divisjon in {"Northern Territory", "Solomon", "Lingiari"} else "ACT"
        elif ms and ms.group(1).strip() in DELSTAT:
            st = DELSTAT[ms.group(1).strip()]
        else:
            continue
        for m in re.finditer(r"\{\{\s*[Ee]lection box begin", tekst):
            ms2 = re.search(r"\{\{\s*[Ee]lection box end", tekst[m.start():])
            blokk = tekst[m.start():m.start() + ms2.start()] if ms2 else tekst[m.start():]
            _, f0 = malfelt(balansert(blokk, 0))
            tittel = rens(f0.get("title", ""))
            ma = re.search(r"\b(19[4-9]\d|20[0-2]\d)\b", tittel)
            # Et «supplementary election» er hovedvalget utsatt i én krets fordi en kandidat døde; det teller med.
            if not ma or re.search(r"by.election|state election", tittel, re.I):
                continue
            aar = int(ma.group(1))
            if aar not in AAR or aar >= 2004 or not re.search(r"federal election|supplementary election", tittel, re.I):
                continue
            # Noen kretser har både to-kandidat-preferert (2cp, de to siste i opptellingen) og topartipreferert (2pp).
            c, seksjoner, fase, vinnerparti, inf, to = [], [], "first", None, None, None
            for mm in re.finditer(r"\{\{\s*[Ee]lection box", blokk):
                navn, f = malfelt(balansert(blokk, mm.start()))
                if re.search(r"2pp|2cp|two (party|candidate) preferred", navn):
                    fase = "tcp"
                    seksjoner.append(("2cp" in navn or "candidate" in navn, []))
                elif "candidate" in navn:
                    rad = [rens(f.get("candidate", "")), wiki_gruppe(rens(f.get("party", ""))), tall(f.get("votes", "") or "")]
                    (c if fase == "first" else seksjoner[-1][1]).append(rad)
                elif "informal" in navn:
                    inf = tall(f.get("votes", "") or "")
                elif "turnout" in navn:
                    to = tall(f.get("votes", "") or "")
                elif re.search(r"hold|gain|win", navn):
                    vinnerparti = wiki_gruppe(rens(f.get("winner", "")))
            if not c:
                continue
            for x in c:
                x[2] = RETTELSER.get((divisjon, aar, x[0]), x[2])
            k = {"n": divisjon, "st": st, "c": [[x[0], x[1], x[2] or 0, 0, 0] for x in c], "tcp": []}
            nk = [norm(x[0]) for x in c]
            tcp = next((r for er_cp, r in seksjoner if er_cp), seksjoner[0][1] if seksjoner else [])
            for navn_, g, v in tcp[:2]:
                j = nk.index(norm(navn_)) if norm(navn_) in nk else next((i for i, x in enumerate(c) if x[1] == g), None)
                if j is not None and v:
                    k["tcp"].append([j, v])
            k["tcp"].sort(key=lambda x: -x[1])
            for _, r in seksjoner:  # topartipreferert: Labor mot koalisjonen
                v = {g: x for _, g, x in r[:2] if x}
                if "ALP" in v and len(v) == 2 and set(v) - {"ALP"} <= KOALISJON:
                    k["tpp"] = round(v["ALP"] / sum(v.values()) * 100, 2)
            if len(c) == 1 or not any(x[2] for x in c):
                w = 0
                k["uc"] = True
            elif len(k["tcp"]) == 2:
                w = k["tcp"][0][0]
            else:
                w = max(range(len(c)), key=lambda j: c[j][2] or 0)
            k["c"][w][3] = 1
            if vinnerparti == "IND" and k["c"][w][1] != "IND":
                k["c"][w][1] = "IND"  # Pauline Hanson (Oxley 1996) stod som liberal på seddelen, men ble fratatt nominasjonen
            elif vinnerparti and vinnerparti != k["c"][w][1]:
                k["avvik"] = vinnerparti
            if to:
                k["to"] = to
            if inf is not None:
                k["inf"] = inf
            ut[aar].append(k)
    return ut


def husetabell(tekst):
    """Partiene i tabellen for Representantenes hus: [(navn, stemmer, seter)], TPP {ALP, COA} og bildeteksten."""
    m = re.search(r"\{\|[^\n]*wikitable[^\n]*\n\|\+[^\n]*House of Rep", tekst)
    if not m:
        return None
    slutt = tekst.find("\n|}", m.start())
    tab = tekst[m.start():slutt]
    caption = tab.split("\n")[1]
    rader, tpp, i_tpp = [], {}, False
    for rad in re.split(r"\n\|-[^\n]*", tab)[1:]:
        if re.search(r"Two.party.preferred", rad) and rad.lstrip().startswith("!"):
            i_tpp = True
            continue
        celler = []
        for linje in rad.strip().split("\n"):
            if not linje.startswith("|"):
                continue
            for c in linje[1:].split("||"):
                # Fjern attributter som «align=right|» og «colspan=2|» (men ikke lenker og maler).
                c = re.sub(r"^\s*(?:[a-z]+\s*=\s*[^|\[{]*\|)+", "", c)
                c = re.sub(r"^\s*\{\{Australian party style\|[^}]*\}\}\s*\|", "", c)
                celler.append(c.strip())
        tekstceller = [rens(c) for c in celler]
        navnidx = next((j for j, c in enumerate(tekstceller) if re.search(r"[A-Za-z]{3}", c) and not re.match(r"^(Win|nbsp)", c)), None)
        if navnidx is None:
            continue
        navn = tekstceller[navnidx]
        resten = [c.replace("\u2013", "-").replace("\u2212", "-") for c in tekstceller[navnidx + 1:]]
        if i_tpp:
            pst = [float(c) for c in resten if re.fullmatch(r"\d+\.\d+", c)]
            if pst:
                tpp["ALP" if "labor" in navn.lower() else "COA"] = pst[0]
            continue
        tall_ = [c for c in resten if re.fullmatch(r"[+-]?[\d,]+(\.\d+)?", c)]
        if len(tall_) < 2:
            continue
        stemmer = int(tall_[0].replace(",", "")) if "," in tall_[0] or tall_[0].isdigit() else None
        seter = next((int(c) for c in reversed(tall_[2:]) if re.fullmatch(r"\d+", c)), None)
        # Seter står i nest siste tallkolonne (etter stemmer, %, svingning).
        heltall = [c for c in tall_[1:] if re.fullmatch(r"\d+", c)]
        seter = int(heltall[0]) if heltall else 0
        rader.append((navn, stemmer, seter))
    return {"rader": rader, "tpp": tpp, "caption": rens(caption)}


def stolper(tekst, tittel):
    """{navn: prosent} fra en «bar box»-mal med gitt tittel."""
    m = re.search(r"\{\{bar box[^{]*?title\s*=\s*" + tittel, tekst, re.I)
    if not m:
        return {}
    blokk = balansert(tekst, m.start())
    ut = {}
    for b in re.finditer(r"\{\{bar percent\|([^|]*)\|", blokk):
        mal = balansert(blokk, b.start())
        deler = toppdel(mal[2:-2])
        ut[rens(deler[1])] = float(rens(deler[-1]))
    return ut


def bildetekst_seter(tekst, aar):
    """Seter per parti fra bildeteksten til figuren over de valgte medlemmene."""
    m = re.search(r"\[\[File:Australian House of Representatives elected members, %d" % aar, tekst)
    if not m:
        return None
    slutt = tekst.find("\n]]", m.start())
    slutt2 = tekst.find("]]\n", m.start() + 60)
    blokk = tekst[m.start():max(slutt, slutt2) if min(slutt, slutt2) < 0 else min(slutt, slutt2) + 3]
    seter = Counter()
    for linje in blokk.split("<br />"):
        if "Color box" not in linje:
            continue
        linje = re.sub(r"\{\{Color box[^{}]*(\{\{[^{}]*\}\}[^{}]*)*\}\}", "", linje)
        mm = re.search(r"\((?:\[\[[^|\]]*\|)?(\d+)\]?\]?\)", linje)
        if mm:
            seter[wiki_gruppe(rens(linje.split("(")[0]))] += int(mm.group(1))
    return dict(seter)


def wiki_nasjonal(aar):
    """Landsresultatet for 1949–2001 fra artikkelen om valget."""
    tekst = (RAW / "wiki_valg" / f"{aar}.txt").read_text()
    e = {"id": str(aar), "year": aar, "gov": REGJERING[aar], "src": "wiki"}
    tab = husetabell(tekst)
    if tab and tab["rader"]:
        stemmer, seter = Counter(), Counter()
        for navn, v, s_ in tab["rader"]:
            if re.search(r"coalition|^total", navn, re.I) or v is None:
                continue
            g = wiki_gruppe(navn)
            stemmer[g] += v
            seter[g] += s_
        e["votes"], e["seats"] = dict(stemmer), {g: v for g, v in seter.items() if v}
        mi = re.search(r"Informal ([\d.]+)%", tab["caption"])
        if mi:
            e["informal"] = float(mi.group(1))
    else:
        pst = stolper(tekst, "Popular vote") or stolper(tekst, "First preference vote")
        e["votes"] = {}
        for navn, v in pst.items():
            g = wiki_gruppe(navn)
            e["votes"][g] = e["votes"].get(g, 0) + round(v * 1000)  # bare andeler (promille × 100)
        e["sharesOnly"] = True
        # 1983-artikkelen mangler figuren over de valgte, og i 1987 er bildeteksten ufullstendig for koalisjonen.
        # Infoboksene gir Labor 75 mot koalisjonen 50 (Liberal 33, National 17) og Labor 86 mot 62 (Liberal 43, National 19).
        kjente = {1983: {"ALP": 75, "LIB": 33, "NAT": 17}, 1987: {"ALP": 86, "LIB": 43, "NAT": 19}}
        e["seats"] = kjente.get(aar) or bildetekst_seter(tekst, aar)
    e["seatsTotal"] = sum(e["seats"].values())
    tpp = stolper(tekst, "Two-party-preferred vote")
    if tpp:
        e["tpp"] = {("ALP" if "labor" in k.lower() else "COA"): v for k, v in tpp.items()}
    mt = re.search(r"^\|\s*turnout\s*=[^\n(]*\(([\d.]+)\s*%", tekst, re.M) or re.search(r"Turnout ([\d.]+)%", tekst)
    if mt:
        e["turnout"] = float(mt.group(1))
    return e


SENAT_KODER = {"LPNP": "COA", "LNP": "COA", "LP": "COA", "LIB": "COA", "NP": "COA", "NAT": "COA", "CLP": "COA", "LNQ": "COA"}


def senat_gruppe(ab, navn):
    n = navn.lower()
    if ab in SENAT_KODER or ("liberal" in n and "democrat" not in n) or "national party" in n or n.startswith("the nationals") or "country liberal" in n:
        return "COA"
    if ab in ("DAVI", "IND", "") or (not ab and not navn):
        return "IND"  # David Pocock (ACT) og Nick Xenophon (2007) stilte som uavhengige
    g = aec_gruppe(ab, navn)
    if "xenophon" in n or "centre alliance" in n:
        return "CA"
    if "one nation" in n:
        return "ONP"
    if "green" in n:
        return "GRN"
    if "palmer" in n or "united australia" in n:
        return "UAP"
    if "democrats" in n and "liberal" not in n:
        return "DEM"
    if "independent" in n:
        return "IND"
    return g


def senatet(aar):
    stemmer, seter = Counter(), Counter()
    for r in les(aar, "SenateFirstPrefsByStateByGroupByVoteTypeDownload"):
        if r["GroupAb"] in ("", "UG") or "ungrouped" in r["GroupNm"].lower():
            g = "OTH"
        else:
            g = senat_gruppe(r["GroupAb"], r["GroupNm"])
        stemmer[g] += i(r["TotalVotes"])
    valgte = les(aar, "SenateSenatorsElectedDownload")
    for r in valgte:
        seter[senat_gruppe(r["PartyAb"], r["PartyNm"])] += 1
    return {"votes": dict(stemmer), "seats": dict(seter), "total": len(valgte)}


def avled(k):
    """Vinner, ledende på førstepreferanser, preferanseavgjort, vunnet bakfra og margin per krets."""
    c = k["c"]
    tot = sum(x[2] or 0 for x in c)
    k["fv"] = tot
    vinnere = [j for j, x in enumerate(c) if x[3]]
    if not vinnere:
        return
    w = vinnere[0]
    k["wp"] = c[w][1]
    k["w"] = c[w][0]
    if k.get("uc") or not tot:
        k["uc"] = True
        return
    leder = max(range(len(c)), key=lambda j: c[j][2] or 0)
    k["fp"] = c[leder][1]  # partiet som ledet på førstepreferanser
    k["pw"] = round((c[w][2] or 0) / tot * 100, 2)  # vinnerens andel av førstepreferansene
    k["pref"] = 1 if (c[w][2] or 0) * 2 <= tot else 0
    k["bak"] = 1 if leder != w else 0
    if len(k.get("tcp", [])) == 2:
        (a, va), (b, vb) = k["tcp"]
        if b == w:
            (a, va), (b, vb) = (b, vb), (a, va)
        k["m"] = round(va / (va + vb) * 100 - 50, 2)  # vinnerens margin i to-kandidat-preferert
        k["ru"] = c[b][1]
        k["r"] = c[b][0]
        par = {c[a][1], c[b][1]}
        k["klass"] = 1 if "ALP" in par and par & KOALISJON else 0
    elif len(c) > 1:  # uten to-kandidat-tall (Wikipedia før 1984): nummer to på førstepreferanser
        b = max((j for j in range(len(c)) if j != w), key=lambda j: c[j][2] or 0)
        k["ru"] = c[b][1]
        k["r"] = c[b][0]


def nasjonalt(aar, kk, ekstra=None):
    stemmer, seter = Counter(), Counter()
    for k in kk:
        for x in k["c"]:
            stemmer[x[1]] += x[2] or 0
            seter[x[1]] += x[3]
    e = {"id": str(aar), "year": aar, "seatsTotal": sum(seter.values()), "votes": dict(stemmer), "seats": {g: v for g, v in seter.items() if v},
         "gov": REGJERING[aar]}
    e.update(ekstra or {})
    return e


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = {"parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIER.items()}, "order": list(PARTIER),
            "elections": [], "divisions": {}, "flows": {}}
    data["parties"]["COA"] = {"name": "Koalisjonen (Liberal + Nationals)", "short": "Koal.", "color": "#2457a8"}
    opptelling = {}
    for aar in AEC_AAR:
        kk, op = aec_valg(aar)
        for k in kk:
            avled(k)
        data["divisions"][str(aar)] = kk
        opptelling[str(aar)] = op
        flyt = defaultdict(lambda: [0, 0])
        for r in les(aar, "HouseTppFlowByPartyDownload"):
            if not r["PartyAb"]:
                continue
            g = aec_gruppe(r["PartyAb"], r["PartyNm"])
            if g in KOALISJON or g == "ALP":
                continue
            flyt[g][0] += i(r["Liberal/National Coalition Transfer Votes"])
            flyt[g][1] += i(r["Australian Labor Party Transfer Votes"])
        data["flows"][str(aar)] = {g: [c, a] for g, (c, a) in flyt.items() if c + a}
        alp = sum(round(k["tpp"] * 0 + 0) for k in kk)  # plassholder
        tppr = les(aar, "HouseTppByDivisionDownload")
        a_ = sum(i(r["Australian Labor Party Votes"]) for r in tppr)
        c_ = sum(i(r["Liberal/National Coalition Votes"]) for r in tppr)
        el = sum(k.get("el", 0) for k in kk)
        to = sum(k.get("to", 0) for k in kk)
        inf = sum(k.get("inf", 0) for k in kk)
        e = nasjonalt(aar, kk, {"tpp": {"ALP": round(a_ / (a_ + c_) * 100, 2), "COA": round(c_ / (a_ + c_) * 100, 2)},
                                "turnout": round(to / el * 100, 2), "informal": round(inf / to * 100, 2), "enrolment": el, "src": "aec",
                                "senate": senatet(aar)})
        for k in kk:
            k.pop("inf", None)
        data["elections"].append(e)
        print(aar, len(kk), "kretser", e["seats"], e["tpp"], e["turnout"], e["informal"], e["senate"]["seats"])
    wk = wiki_kretser()
    for aar in AAR:
        if aar >= 2004:
            continue
        e = wiki_nasjonal(aar)
        data["elections"].append(e)
        kk = wk.get(aar, [])
        for k in kk:
            avled(k)
        # Kretsene brukes bare når alle er med og vinnerne gir de offisielle setene.
        vinnere = Counter(k["wp"] for k in kk if k.get("wp"))
        if len(kk) == e["seatsTotal"] and dict(vinnere) == e["seats"]:
            if e.get("sharesOnly"):
                e["votes"] = dict(nasjonalt(aar, kk)["votes"])
                del e["sharesOnly"]
            for k in kk:
                k.pop("inf", None)
                k.pop("avvik", None)
            data["divisions"][str(aar)] = kk
        else:
            if kk:
                print(f"  {aar}: {len(kk)} kretser fra Wikipedia, {e['seatsTotal']} seter; vinnere {dict(vinnere)} mot {e['seats']} - kretsene utelates")
            data["divisions"][str(aar)] = []
        print(aar, e["seatsTotal"], e["seats"], e.get("tpp"), e.get("turnout"), e.get("informal"), "andeler" if e.get("sharesOnly") else "")
    data["elections"].sort(key=lambda e: e["year"])
    (OUT / "australia.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "opptelling.json").write_text(json.dumps(opptelling, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
