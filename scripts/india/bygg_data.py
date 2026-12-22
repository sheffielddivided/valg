"""Bygger land/india/data/{india,omrader,historie}.json og data/india/raw/kretser.json (kretsgrensene, til scripts/kart/bygg_india_kart.mjs).

- Landstallene 1951–1999: engelsk Wikipedia, som bruker rapportene til valgkommisjonen (ECI).
- Kandidatene per krets 2004–2024: India Data Portal, også fra ECI. Kretsene som mangler i 2009 og 2014, er fra portalens eldre kandidatfil.
- V-Dems indekser fra Our World in Data.
Kjør: python3 scripts/india/bygg_data.py
"""
import csv
import difflib
import json
import re
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path

import pyarrow.parquet as pq

ROT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROT / "scripts"))
from byggefelles import bygg_vdem, maler, skriv, slug, tall

RAW = ROT / "data/india/raw"
UT = ROT / "land/india/data"
# Første og siste valgdag, og deltakelsen i prosent slik valgkommisjonen oppgir den.
VALG = {1952: ("1951-10-25", 44.87), 1957: ("1957-02-24", 45.44), 1962: ("1962-02-19", 55.42), 1967: ("1967-02-17", 61.04), 1971: ("1971-03-01", 55.27), 1977: ("1977-03-16", 60.49),
        1980: ("1980-01-03", 56.92), 1984: ("1984-12-24", 64.01), 1989: ("1989-11-22", 61.95), 1991: ("1991-05-20", 55.88), 1996: ("1996-04-27", 57.94), 1998: ("1998-02-16", 61.97), 1999: ("1999-09-05", 59.99),
        2004: ("2004-04-20", None), 2009: ("2009-04-16", None), 2014: ("2014-04-07", None), 2019: ("2019-04-11", None), 2024: ("2024-04-19", None)}
GRUPPER = {
    "VEN": ("Kommunistpartiene og andre i venstrefronten", "Venstre", "#c8323c"),
    "SP": ("Samajwadi Party", "SP", "#8a5fb0"),
    "BSP": ("Bahujan Samaj Party", "BSP", "#2f4f9e"),
    "INC": ("Kongresspartiet (Indian National Congress)", "INC", "#3a9bd1"),
    "TMC": ("All India Trinamool Congress", "TMC", "#5dbb8a"),
    "DMK": ("Dravida Munnetra Kazhagam", "DMK", "#8c3b2e"),
    "ADMK": ("All India Anna Dravida Munnetra Kazhagam", "AIADMK", "#b8902a"),
    "JAN": ("Janata-familien: sosialistene, Janata Party, Janata Dal og avleggere", "Janata", "#3f8f4f"),
    "TDP": ("Telugu Desam Party", "TDP", "#dcc24a"),
    "OTH": ("Regionale partier, uavhengige og NOTA", "Andre", "#a8a39a"),
    "SWA": ("Swatantra Party", "Swatantra", "#6f7f92"),
    "SHS": ("Shiv Sena (begge fløyene fra 2022)", "Shiv Sena", "#c75a1e"),
    "BJP": ("Bharatiya Janata Party og forgjengeren Jana Sangh", "BJP", "#f29a38"),
}
# nøkkel: (navn på siden, gruppe, navn i kildene med små bokstaver og uten tegn)
P = {
    "INC": ("Indian National Congress", "INC", "indiannationalcongress indiannationalcongressr indiannationalcongressindira"),
    "BJP": ("Bharatiya Janata Party", "BJP", "bharatiyajanataparty"),
    "BJS": ("Bharatiya Jana Sangh", "BJP", "bharatiyajanasangh"),
    "CPI": ("Communist Party of India", "VEN", "communistpartyofindia"),
    "CPM": ("Communist Party of India (Marxist)", "VEN", "communistpartyofindiamarxist"),
    "CPIML": ("CPI (Marxist-Leninist) Liberation", "VEN", "communistpartyofindiamarxistleninistliberation"),
    "RSP": ("Revolutionary Socialist Party", "VEN", "revolutionarysocialistparty revolutionarysocialistpartyindia"),
    "FBL": ("All India Forward Bloc", "VEN", "allindiaforwardbloc"),
    "SP": ("Samajwadi Party", "SP", "samajwadiparty"),
    "BSP": ("Bahujan Samaj Party", "BSP", "bahujansamajparty"),
    "TMC": ("All India Trinamool Congress", "TMC", "allindiatrinamoolcongress trinamoolcongress"),
    "DMK": ("Dravida Munnetra Kazhagam", "DMK", "dravidamunnetrakazhagam"),
    "ADMK": ("All India Anna Dravida Munnetra Kazhagam", "ADMK", "allindiaannadravidamunnetrakazhagam"),
    "TDP": ("Telugu Desam Party", "TDP", "telugudesamparty telugudesam"),
    "SWA": ("Swatantra Party", "SWA", "swatantraparty"),
    "SHS": ("Shiv Sena", "SHS", "shivsena shivsena19662022"),
    "SHSUBT": ("Shiv Sena (Uddhav Thackeray)", "SHS", "shivsenauddhavbalasahebthackrey"),
    "SOC": ("Socialist Party", "JAN", "socialistpartyindia1948 socialistparty socialistpartyofindia1955 socialistpartyofindialohia"),
    "KMPP": ("Kisan Mazdoor Praja Party", "JAN", "kisanmazdoorprajaparty"),
    "PSP": ("Praja Socialist Party", "JAN", "prajasocialistparty"),
    "SSP": ("Samyukta Socialist Party", "JAN", "samyuktasocialistparty"),
    "BKD": ("Bharatiya Kranti Dal", "JAN", "bharatiyakrantidal"),
    "NCO": ("Indian National Congress (Organisation)", "JAN", "indiannationalcongressorganisation"),
    "JNP": ("Janata Party", "JAN", "janataparty"),
    "JNPS": ("Janata Party (Secular)", "JAN", "janatapartysecular"),
    "LKD": ("Lok Dal", "JAN", "lokdal"),
    "LKDB": ("Lok Dal (Bahuguna)", "JAN", "lokdalbahuguna"),
    "JD": ("Janata Dal", "JAN", "janatadal"),
    "JDG": ("Janata Dal (Gujarat)", "JAN", "janatadalgujarat"),
    "SAP": ("Samata Party", "JAN", "samataparty"),
    "LS": ("Lok Shakti", "JAN", "lokshakti"),
    "SJPR": ("Samajwadi Janata Party (Rashtriya)", "JAN", "samajwadijanatapartyrashtriya"),
    "JDU": ("Janata Dal (United)", "JAN", "janatadalunited"),
    "JDS": ("Janata Dal (Secular)", "JAN", "janatadalsecular"),
    "RJD": ("Rashtriya Janata Dal", "JAN", "rashtriyajanatadal"),
    "BJD": ("Biju Janata Dal", "JAN", "bijujanatadal"),
    "RLD": ("Rashtriya Lok Dal", "JAN", "rashtriyalokdal"),
    "INLD": ("Indian National Lok Dal", "JAN", "indiannationallokdal"),
    "LJP": ("Lok Janshakti Party", "JAN", "lokjanshaktiparty"),
    "LJPRV": ("Lok Janshakti Party (Ram Vilas)", "JAN", "lokjanshaktipartyramvilas"),
    "INCU": ("Indian National Congress (Urs)", "OTH", "indiannationalcongressu"),
    "NCP": ("Nationalist Congress Party", "OTH", "nationalistcongressparty"),
    "NCPSP": ("Nationalist Congress Party (Sharadchandra Pawar)", "OTH", "nationalistcongresspartysharadchandrapawar"),
    "YSRCP": ("YSR Congress Party", "OTH", "yuvajanasramikarythucongressparty"),
    "TRS": ("Telangana Rashtra Samithi (BRS)", "OTH", "telanganarashtrasamithi bharatrashtrasamithi"),
    "AAP": ("Aam Aadmi Party", "OTH", "aamaadmiparty"),
    "SAD": ("Shiromani Akali Dal", "OTH", "shiromaniakalidal"),
    "JMM": ("Jharkhand Mukti Morcha", "OTH", "jharkhandmuktimorcha"),
    "TMAC": ("Tamil Maanila Congress", "OTH", "tamilmaanilacongress"),
    "NOTA": ("Ingen av kandidatene (NOTA)", "OTH", "noneoftheabove nota"),
    "IND": ("Uavhengige", "OTH", "independent independents"),
}
KJENT = {n: k for k, (_, _, navn) in P.items() for n in navn.split()}
# Forkortelsene i kandidatfila som brukes for Odisha, Chhattisgarh og tre andre kretser.
FORK = {"CPIM": "CPM", "AAAP": "AAP", "AITC": "TMC", "JD(U)": "JDU", "CPI(ML)(L)": "CPIML", "BJP": "BJP", "INC": "INC", "BSP": "BSP", "BJD": "BJD", "SP": "SP", "CPI": "CPI", "CPM": "CPM", "IND": "IND", "NOTA": "NOTA", "JMM": "JMM"}
KREV = 0.001  # partier under en promille av stemmene og uten sete føres sammen som «Andre partier»
STAT = {"Orissa": "Odisha", "Jammu And Kashmir": "Jammu & Kashmir", "Andaman And Nicobar Islands": "Andaman & Nicobar", "Andaman & Nicobar Islands": "Andaman & Nicobar",
        "The Dadra And Nagar Haveli And Daman And Diu": "Dadra & Nagar Haveli og Daman & Diu", "Dadra & Nagar Haveli": "Dadra & Nagar Haveli og Daman & Diu", "Daman & Diu": "Dadra & Nagar Haveli og Daman & Diu"}
KODE = {"Andhra Pradesh": "ap", "Telangana": "ap", "Jammu & Kashmir": "jk", "Ladakh": "jk", "Dadra & Nagar Haveli og Daman & Diu": "dd", "Uttar Pradesh": "up", "Uttarakhand": "uk"}
SAMME = {("as", "kaziranga"): "Kaliabor", ("as", "sonitpur"): "Tezpur", ("as", "nagaon"): "Nowgong", ("ka", "kalaburagi"): "Gulbarga"}

RETT = {"Dadar": "Dadra and Nagar Haveli", "Dadar & Nagar Haveli": "Dadra and Nagar Haveli", "Daman": "Daman and Diu", "Daman & Diu": "Daman and Diu", "Andaman": "Andaman and Nicobar Islands", "Andaman & Nicobar Islands": "Andaman and Nicobar Islands", "Aruku": "Araku", "Mandsour": "Mandsaur",
        "Chelvella": "Chevella", "Secundrabad": "Secunderabad", "Srerampur": "Sreerampur", "Nainital-Udhamsingh Nagar": "Nainital–Udhamsingh Nagar"}  # skrivefeil og forkortelser i kildene

# Kilden bruker nye og gamle navn om hverandre. Kretsene i Assam og Anantnag fikk nye navn først til valget i 2024.
NAVN = {2019: {"as-kaliabor": "Kaliabor", "as-nowgong": "Nowgong", "as-tezpur": "Tezpur"},
        2024: {"as-mangaldoi": "Darrang–Udalguri", "as-gauhati": "Guwahati", "as-autonomous-district": "Diphu", "jk-anantnag": "Anantnag–Rajouri"}}

enkel = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
krets = lambda t: re.sub(r"[^a-z]", "", re.sub(r"\((sc|st|gen)\)", "", t.lower().replace("&", "and")))
stat = lambda s: STAT.get(s, s)
f = lambda x: int(float(x or 0))


def kode(s):
    s = stat(s)
    return KODE.get(s) or slug(s)[:2] if s in KODE else {"Maharashtra": "mh", "Madhya Pradesh": "mp", "Manipur": "mn", "Meghalaya": "ml", "Mizoram": "mz", "Karnataka": "ka", "Kerala": "kl", "Assam": "as", "Arunachal Pradesh": "ar", "Andaman & Nicobar": "an",
                                                    "Tamil Nadu": "tn", "Tripura": "tr", "Punjab": "pb", "Puducherry": "py", "Goa": "ga", "Gujarat": "gj", "Chandigarh": "ch", "Chhattisgarh": "cg", "Haryana": "hr", "Himachal Pradesh": "hp",
                                                    "Bihar": "br", "Delhi": "dl", "Jharkhand": "jh", "Lakshadweep": "ld", "Nagaland": "nl", "Odisha": "od", "Rajasthan": "rj", "Sikkim": "sk", "West Bengal": "wb"}[s]


def parti(navn):
    n = enkel(navn)
    if n in KJENT:
        return KJENT[n], P[KJENT[n]][0]
    return "x" + n[:28], re.sub(r"\s+", " ", navn).strip()


def ren(t):
    t = re.sub(r"\{\{.*", "", t)
    t = re.sub(r"^\[\[(?:[^\]|]*\|)?|\]\]", "", t.strip())
    return t.split("|")[-1].strip()


def wikivalg(y):
    """Landstall fra {{Election results}}. 1984 og 1991 har egne tabeller for delstatene som stemte senere."""
    stemmer, seter, navn = Counter(), Counter(), {}
    ugyldige = manntall = 0
    for t in maler(RAW / f"wiki/en/g{y}.txt")[:2 if y in (1984, 1991) else 1]:
        for i in range(1, 400):
            if f"party{i}" not in t:
                continue
            k, n = parti(ren(t[f"party{i}"]))
            navn[k] = n
            stemmer[k] += tall(t.get(f"votes{i}"))
            seter[k] += tall(t.get(f"seats{i}"))
        ugyldige += tall(t.get("invalid"))
        manntall += tall(t["electorate"])
    return stemmer, seter, navn, ugyldige, manntall


def kandidater():
    """{år: {(delstat, krets): [(partinøkkel, partinavn, stemmer)]}} og {år: {(delstat, krets): deltakelse, manntall, velgere}}"""
    K, S = defaultdict(lambda: defaultdict(list)), defaultdict(dict)
    gamle = list(csv.DictReader((RAW / "kandidater.csv").open()))
    # I 2009 er kandidatene i Nainital og på Andamanene ført i Almora og Hardwar i detaljfila.
    feilfort = {r["candidate_name"] for r in gamle if r["year"][:4] == "2009" and re.search("Nainital|Andaman", r["pc_name"])}
    for fil in ("detaljer_2004_2014.csv", "detaljer_2019_2024.csv"):
        for r in csv.DictReader((RAW / fil).open()):
            if r["year"] == "2009" and r["state_name"] == "Uttarakhand" and r["candidate_name"] in feilfort:
                continue
            K[int(r["year"])][stat(r["state_name"]), r["pc_name"]].append((*parti(r["party_name"]), f(r["votes_secured_general"]) + f(r["votes_secured_postal"])))
    for fil in ("sammendrag_2004_2014.csv", "sammendrag_2019_2024.csv"):
        for r in csv.DictReader((RAW / fil).open()):
            S[int(r["year"])][stat(r["state_name"]), r["pc_name"]] = (f(r["total_electors_total"]), f(r.get("total_voters") or r.get("total_voters_total")), f(r["winner_votes"]), f(r["margin_votes"]))
    # Trinamools kandidat mangler i detaljfila. Tallet er fra sammendraget og er nøyaktig det som mangler på landstallet.
    K[2004]["West Bengal", "Calcutta North East"].append(("TMC", P["TMC"][0], 210647))
    gammel = defaultdict(lambda: defaultdict(list))
    for r in gamle:
        if r["year"][:4] in ("2009", "2014") and r["month"][:-2] in ("4", "5", ""):
            k = FORK.get(r["party"]) or (r["party"] if r["party"] in P else "x" + enkel(r["party"]))
            gammel[int(r["year"][:4])][stat(r["state_name"]), r["pc_name"]].append((k, P[k][0] if k in P else r["party"], f(r["votes"])))
    for y in (2009, 2014):
        har = {(kode(s), krets(p)) for s, p in K[y]}
        antall = Counter(kode(s) for s, _ in K[y])
        fasit = Counter(kode(s) for s, _ in S[y])
        for (s, p), L in gammel[y].items():
            if antall[kode(s)] < fasit[kode(s)] and (kode(s), krets(p)) not in har and "(GEN)" not in p:
                K[y][s, p] = L
                print("  fra kandidatfila:", y, s, p, len(L))
    return K, S


def koble(navn, fasit):
    """Kobler (delstat, krets) til nærmeste navn i samme delstat: først like navn, så de mest like."""
    ut, rest = {}, dict(fasit)  # fasit: {(kode, forenklet navn): id}
    vent = []
    for s, p in navn:
        n = (kode(s), krets(p))
        n = (n[0], krets(SAMME[n])) if n in SAMME else n
        if n in rest:
            ut[s, p] = rest.pop(n)
        else:
            vent.append((s, p))
    par = sorted(((difflib.SequenceMatcher(None, krets(p), n).ratio(), s, p, k, n) for s, p in vent for k, n in rest if k == kode(s)), reverse=True)
    for r, s, p, k, n in par:
        if (s, p) not in ut and (k, n) in rest:
            ut[s, p] = rest.pop((k, n))
            if r < 0.7:
                print("   usikker kobling", round(r, 2), s, p, "→", n)
    return ut, [q for q in vent if q not in ut], rest


def wkb(b):
    """Polygonene i en WKB-geometri: [[ring, …], …]"""
    i = 0

    def tall_(f):
        nonlocal i
        i += 4
        return struct.unpack_from(f, b, i - 4)[0]

    def les():
        nonlocal i
        assert b[i] == 1
        i += 1
        t = tall_("<I")
        n = tall_("<I")
        if t == 6:
            return [p for _ in range(n) for p in les()]
        assert t == 3
        ringer = []
        for _ in range(n):
            m = tall_("<I")
            ringer.append([list(q) for q in struct.iter_unpack("<2d", b[i:i + 16 * m])])
            i += 16 * m
        return [ringer]
    return les()


def bygg():
    D = {"parties": {k: dict(zip(("name", "short", "color"), v)) for k, v in GRUPPER.items()}, "order": list(GRUPPER), "circles": {}, "elections": [], "byDistrict": {}}
    O = {}
    kart = {}
    for r in pq.read_table(RAW / "kart.parquet").select(["state", "pc_name", "pc_id"]).to_pylist():
        if r["pc_id"] == 2730:  # kartet kaller to kretser Mumbai South
            r["pc_name"] = "Mumbai South Central"
        i = f"{kode(r['state'])}-{slug(r['pc_name'])}"
        if (kode(r["state"]), krets(r["pc_name"])) in kart:
            print("  dobbelt i kartet:", r)
            continue
        kart[kode(r["state"]), krets(r["pc_name"])] = i
    K, S = kandidater()
    for y, (dato, delt) in VALG.items():
        bd = None
        if y < 2004:
            stemmer, seter, navn, ugyldige, manntall = wikivalg(y)
            velgere = round(manntall * delt / 100)
        else:
            stemmer, seter, navn, bd = Counter(), Counter(), {}, {}
            for L in K[y].values():
                for k, n, v in L:
                    stemmer[k] += v
                    navn.setdefault(k, n)
                if L:
                    seter[max(L, key=lambda q: q[2])[0]] += 1
            if y == 2024:  # Surat: BJPs kandidat ble valgt uten motkandidat
                seter["BJP"] += 1
            manntall, velgere = (sum(q[i] for q in S[y].values()) for i in (0, 1))
            ugyldige = None
        T = sum(stemmer.values())
        stor = lambda k: stemmer[k] >= KREV * T or seter[k]
        nokkel = lambda k: k if stor(k) else "ANDRE"
        gruppe = lambda k: P[k][1] if k in P else "OTH"
        lister = defaultdict(lambda: [0, 0])
        for k in set(stemmer) | set(seter):
            lister[nokkel(k)][0] += stemmer[k]
            lister[nokkel(k)][1] += seter[k]
        navn["ANDRE"] = "Andre partier"
        L = sorted(([k, navn[k], gruppe(k), *n] for k, n in lister.items() if any(n)), key=lambda l: (-l[4], -l[3]))
        votes, seats = Counter(), Counter()
        for _, _, g, v, s in L:
            votes[g] += v
            if s:
                seats[g] += s
        e = {"id": str(y), "year": y, "date": dato, "seatsTotal": sum(seter.values()), "electorate": manntall, "valid": T, "invalid": ugyldige, "voters": velgere, "turnout": round(velgere / manntall * 100, 2) if bd is not None else delt,
             "votes": dict(votes), "seats": dict(seats), "lists": L}
        if y == 1952:
            e["label"] = "1951–52"
        D["elections"].append(e)
        print(y, e["seatsTotal"], "seter", T, "stemmer", e["turnout"], "%", dict(seats), len(L), "lister")
        if bd is None:
            continue
        if y == 2004:
            ider = {(s, p): f"{kode(s)}-{slug(p)}" for s, p in K[y]}
        else:
            ider, uten, rest = koble(list(K[y]), kart)
            print("   uten kobling", uten, "ledig i kartet", rest)
        sam, uten, _ = koble(list(S[y]), {(kode(s), krets(p)): i for (s, p), i in ider.items()})
        delt = {i: S[y][q] for q, i in sam.items()}
        avvik = []
        for (s, p), kand in K[y].items():
            i = ider.get((s, p))
            if not i:
                continue
            rang = sorted(kand, key=lambda q: -q[2])
            to = [q[2] for q in rang if q[0] != "NOTA"][:2]
            v = Counter()
            for j, (k, _, n) in enumerate(rang):
                # En uavhengig vinner står for seg. De andre uavhengige i kretsen føres under andre.
                v[nokkel(k) if not (k == "IND" and j and rang[0][0] == "IND") else "ANDRE"] += n
            v = {k: n for k, n in v.items() if n}
            d = delt.get(i)
            if d and (d[2] != rang[0][2] or d[3] != to[0] - to[1]):
                avvik.append((p, d[2] - rang[0][2], d[3] - to[0] + to[1]))
            bd[i] = {"v": v, "s": {nokkel(rang[0][0]): 1}, "m": round((to[0] - to[1]) / sum(v.values()) * 100, 2), "st": s, **({"t": round(d[1] / d[0] * 100, 1)} if d and d[0] else {})}
        print("   avvik mot sammendraget", len(avvik), avvik[:12], "uten deltakelse", [i for i, d in bd.items() if "t" not in d])
        vist = {ider[q]: re.sub(r"\s*\((SC|ST|GEN)\)", "", q[1]).strip() for q in K[y]}
        if y == 2024:
            bd["gj-surat"] = {"v": {}, "s": {"BJP": 1}, "m": None, "st": "Gujarat"}
            vist["gj-surat"] = "Surat"
        vist = {i: NAVN.get(y, {}).get(i) or RETT.get(v, v) for i, v in vist.items()}
        n = Counter(vist.values())
        vist = {i: v if n[v] == 1 else f"{v} ({bd[i]['st']})" for i, v in vist.items()}
        D["circles"][str(y)] = vist
        D["byDistrict"][str(y)] = bd
        if y >= 2009:
            def gr(v):
                c = Counter()
                for k, x in v.items():
                    c[gruppe(k) if k != "ANDRE" else "OTH"] += x
                return dict(c)
            O[str(y)] = {i: {"n": vist[i], "d": i, "v": gr(d["v"]) or gr(d["s"]), "w": next(iter(gr(d["s"]))), **({} if d["v"] else {"wo": 1}), **({"t": d["t"]} if "t" in d else {})} for i, d in bd.items()}
    skriv(UT, "india.json", D)
    form = {kart[kode(r["state"]), krets("Mumbai South Central" if r["pc_id"] == 2730 else r["pc_name"])]: wkb(r["geometry"]) for r in pq.read_table(RAW / "kart.parquet").to_pylist()}
    (RAW / "kretser.json").write_text(json.dumps(form))
    skriv(UT, "omrader.json", O)
    skriv(UT, "historie.json", {"vdem": bygg_vdem(RAW, 1900)})


if __name__ == "__main__":
    bygg()
