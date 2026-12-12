#!/usr/bin/env python3
"""Bygger land/tsjekkia/data/tsjekkia.json og omrader.json fra ČSÚ-dataene i data/tsjekkia/raw/ (se hent_data.py).

  * 1990–1998: åtte valgkretser. Stemmene per parti og krets (u5), manntall og frammøte (u52), mandatene i første
    skrutinium per krets (u68) og andre skrutinium på landsbasis (u610). Andre skrutinium lagres som et nasjonalt nivå.
  * 2002–2025: 14 valgkretser (kraje). Stemmer, mandater, manntall og frammøte per krets fra vysledky.xml, og
    partienes koalisjonsstørrelse fra partiregisteret (psrkl.csv).
  * Kartet: stemmene per okres (2002–2025), summert fra stemmekretsene (pst4/pst4p) med okres fra kodelisten.
    python3 scripts/tsjekkia/bygg_data.py
"""
import csv
import html
import io
import json
import pathlib
import re
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "tsjekkia" / "raw"
OUT = ROOT / "land" / "tsjekkia" / "data"
GAMLE = ["1990", "1992", "1996", "1998"]
NYE = ["2002", "2006", "2010", "2013", "2017", "2021", "2025"]
DATO = {"1990": "1990-06-09", "1992": "1992-06-06", "1996": "1996-06-01", "1998": "1998-06-20", "2002": "2002-06-15",
        "2006": "2006-06-03", "2010": "2010-05-29", "2013": "2013-10-26", "2017": "2017-10-21", "2021": "2021-10-09",
        "2025": "2025-10-04"}
KRETS_GAMMEL = {"31": "Praha", "32": "Středočeský kraj", "33": "Jihočeský kraj", "34": "Západočeský kraj",
                "35": "Severočeský kraj", "36": "Východočeský kraj", "37": "Jihomoravský kraj", "38": "Severomoravský kraj"}

PARTIER = {
    "KSCM": {"name": "Kommunistpartiet (KSČ 1990, Levý blok 1992, KSČM; Stačilo! 2025)", "short": "KSČM", "color": "#c8102e"},
    "CSSD": {"name": "Sosialdemokratene (ČSSD)", "short": "ČSSD", "color": "#f07c00"},
    "LSU": {"name": "Liberal-sosial union (LSU)", "short": "LSU", "color": "#8bc34a"},
    "SZ": {"name": "De grønne (SZ)", "short": "SZ", "color": "#3cb043"},
    "PIR": {"name": "Piratpartiet", "short": "Piráti", "color": "#222222"},
    "PIRSTAN": {"name": "Piratene og borgermesterne (PirSTAN, 2021)", "short": "PirSTAN", "color": "#4a4a4a"},
    "STAN": {"name": "Borgermestre og uavhengige (STAN)", "short": "STAN", "color": "#2fa36b"},
    "ANO": {"name": "ANO", "short": "ANO", "color": "#21b6c9"},
    "VV": {"name": "Věci veřejné", "short": "VV", "color": "#5ab4e5"},
    "MOR": {"name": "Moravisk-schlesisk bevegelse (HSD-SMS)", "short": "HSD-SMS", "color": "#d4a017"},
    "OF": {"name": "Borgerforumet (OF)", "short": "OF", "color": "#2f6fb5"},
    "KDU": {"name": "Kristendemokratene (KDU-ČSL; Koalice 2002)", "short": "KDU-ČSL", "color": "#f2c200"},
    "US": {"name": "Frihetsunionen (US)", "short": "US", "color": "#56a0d3"},
    "ODA": {"name": "Borgerlig-demokratisk allianse (ODA)", "short": "ODA", "color": "#7f9fd1"},
    "TOP": {"name": "TOP 09", "short": "TOP 09", "color": "#7b2d8e"},
    "ODS": {"name": "Borgerlig-demokratisk parti (ODS; SPOLU 2021–2025)", "short": "ODS/SPOLU", "color": "#1d4e9e"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#9a9a9a"},
    "PRIS": {"name": "Přísaha", "short": "Přísaha", "color": "#3d5a80"},
    "MOT": {"name": "Motoristene (Motoristé sobě)", "short": "Motoristé", "color": "#5c6b7a"},
    "USV": {"name": "Úsvit", "short": "Úsvit", "color": "#8a6d3b"},
    "SPD": {"name": "Frihet og direkte demokrati (SPD)", "short": "SPD", "color": "#6b4423"},
    "SPR": {"name": "Republikanerne (SPR-RSČ)", "short": "SPR-RSČ", "color": "#3b2f2f"},
}
ORDER = ["KSCM", "CSSD", "LSU", "SZ", "PIR", "PIRSTAN", "STAN", "ANO", "VV", "MOR", "OTH", "PRIS", "OF", "KDU", "US", "ODA",
         "TOP", "ODS", "MOT", "USV", "SPD", "SPR"]

GRUPPER = [
    (r"^stačilo|komunistick|^levý ?blok$|^ksčm$|^ksč$", "KSCM"),
    (r"sociálně demokratick|sociál\.demokrat|sociální demokracie|^čssd|socdem", "CSSD"),
    (r"liberálně sociální unie|^lsu$", "LSU"),
    (r"strana zelených|^sz$", "SZ"),
    (r"piráti a starostové|^pirstan|pirátů a starost", "PIRSTAN"),
    (r"pirátská", "PIR"),
    (r"starostové a nezávislí|^stan$", "STAN"),
    (r"^ano( 2011)?$|^ano 2011", "ANO"),
    (r"věci veřejné", "VV"),
    (r"samosprávnou demokracii|^hsd-sms|sp\.mor\.a sl|samosp\.m\.asl|moravské", "MOR"),
    (r"občanské fórum|^of$", "OF"),
    (r"^koalice$|křesť.*lidov|kdu-čsl|^kdu$|ks.\s*a\s*dem\.unie", "KDU"),
    (r"unie svobody|^us$", "US"),
    (r"občanská demokratická aliance|^oda$", "ODA"),
    (r"top 09", "TOP"),
    (r"^spolu|občanská demokratická strana|^ods", "ODS"),
    (r"přísaha", "PRIS"),
    (r"motoristé", "MOT"),
    (r"úsvit", "USV"),
    (r"svoboda a přímá demokracie|^spd", "SPD"),
    (r"sdruž.*republik|republikánská strana|^spr-rsč", "SPR"),
]


def gruppe(*navn):
    for n in navn:
        n = (n or "").strip().lower()
        for monster, g in GRUPPER:
            if n and re.search(monster, n):
                return g
    return "OTH"


def tall(s):
    s = str(s).replace("\xa0", "").replace(" ", "").strip()
    return int(s) if re.fullmatch(r"\d+", s) else 0


def celler(fil):
    s = (RAW / fil).read_bytes().decode("utf-8", "replace")
    ut = []
    for tr in re.split(r"<tr[^>]*>", s, flags=re.I)[1:]:
        cs = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip()
              for c in re.findall(r"<t[dh][^>]*>(.*?)(?=<t[dh]|</tr|</table|$)", tr, re.S | re.I)]
        if cs:
            ut.append(cs)
    return ut


def gammelt_valg(aar):
    # Stemmer per parti og krets.
    navn, stemmer = {}, {}
    for r in celler(f"html/{aar}/u5.html"):
        i = r.index("hlasy") if "hlasy" in r else -1
        if i >= 2 and re.fullmatch(r"\d+", r[i - 2]):
            nr = r[i - 2].zfill(2)
            navn[nr] = r[i - 1]
            stemmer[nr] = [tall(x) for x in r[i + 2:i + 10]]
    # Manntall og frammøte per krets.
    kt = {}
    for r in celler(f"html/{aar}/u52.html"):
        if re.fullmatch(r"3\d", r[0]):
            kt[r[0]] = {"el": tall(r[5]), "vo": tall(r[6]), "va": tall(r[9])}
    # Mandatene i første skrutinium per krets, og andre skrutinium.
    forste, kort = {}, {}
    for r in celler(f"html/{aar}/u68.html"):
        if re.fullmatch(r"\d\d", r[0]) and len(r) >= 11:
            kort[r[0]] = r[1]
            forste[r[0]] = [tall(x) for x in r[2:10]]
    andre = {}
    for r in celler(f"html/{aar}/u610.html"):
        if re.fullmatch(r"\d\d", r[0]) and len(r) >= 10:
            kort[r[0]] = r[1]
            andre[r[0]] = tall(r[8])
            assert tall(r[9]) == tall(r[2]) + tall(r[8]), (aar, r)
    koder = list(KRETS_GAMMEL)
    by = {}
    for j, c in enumerate(koder):
        v = {nr: s[j] for nr, s in stemmer.items() if s[j]}
        s = {nr: f[j] for nr, f in forste.items() if f[j]}
        by[c] = {"v": v, "s": s, **{k: kt[c][k] for k in ("el", "vo")}}
        assert sum(v.values()) == kt[c]["va"], (aar, c, sum(v.values()), kt[c]["va"])
    lister = []
    for nr, s in sorted(stemmer.items(), key=lambda x: -sum(x[1])):
        g = gruppe(kort.get(nr), navn[nr])
        seats = sum(forste.get(nr, [])) + andre.get(nr, 0)
        lister.append([nr, f"{kort.get(nr, '')} – {navn[nr]}".strip(" –"), g, sum(s), seats, KOALISJON.get((aar, nr), 1)])
    nat = {nr: n for nr, n in andre.items() if n}
    return by, lister, nat, dict(KRETS_GAMMEL)


# Antall partier i valgkoalisjoner 1990–1998 (sperregrensen øker med antallet).
KOALISJON = {("1992", "33"): 2, ("1992", "42"): 2}


def les_xml(aar):
    t = (RAW / f"xml/{aar}/vysledky.xml").read_bytes().decode("utf-8")
    t = re.sub(r"<\?xml[^>]*\?>", "", t)
    t = re.sub(r"<!DOCTYPE.*?\]>", "", t, flags=re.S)
    t = re.sub(r'\sxmlns(:\w+)?="[^"]*"', "", t)
    t = re.sub(r'\sxsi:\w+="[^"]*"', "", t)
    return ET.fromstring(t)


def csvfil(z, navn):
    """Leser en CSV-fil fra et ČSÚ-arkiv: csv_od/ (med overskrift) eller roten (2017), UTF-8 eller cp1250, komma eller semikolon."""
    kandidater = [n for n in z.namelist() if n.endswith("csv_od/" + navn)] or [n for n in z.namelist() if n.split("/")[-1] == navn]
    data = z.read(kandidater[0])
    try:
        tekst = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        tekst = data.decode("cp1250")
    skille = ";" if tekst.split("\n", 1)[0].count(";") > tekst.split("\n", 1)[0].count(",") else ","
    return csv.DictReader(io.StringIO(tekst), delimiter=skille)


def registret(aar):
    with zipfile.ZipFile(RAW / f"opendata/{aar}/reg.zip") as z:
        return {r["KSTRANA"]: r for r in csvfil(z, "psrkl.csv")}


def nytt_valg(aar):
    root = les_xml(aar)
    reg = registret(aar)
    by, navn = {}, {}
    stemmer = defaultdict(int)
    if root[0].tag == "STRANA":  # 2002: parti → krets
        for st in root.findall("STRANA"):
            k = st.get("KSTRANA")
            for kr in st.findall("KRAJ"):
                c = kr.get("VOLKRAJ")
                h = kr.find("HODNOTY_STRANA")
                d = by.setdefault(c, {"v": {}, "s": {}})
                navn[c] = kr.get("NAZ_KRAJ")
                if int(h.get("HLASY")):
                    d["v"][k] = int(h.get("HLASY"))
                if int(h.get("MANDATY") or 0):
                    d["s"][k] = int(h.get("MANDATY"))
        for kr in root.find("UCAST").findall("KRAJ"):
            h = kr.find("HODNOTY")
            by[kr.get("VOLKRAJ")].update({"el": int(h.get("ZAPSANI_VOLICI")), "vo": int(h.get("VYDANE_OBALKY"))})
    else:  # 2006–2025: krets → parti
        for kr in root.findall("KRAJ"):
            c = kr.get("CIS_KRAJ")
            navn[c] = kr.get("NAZ_KRAJ")
            u = kr.find("UCAST")
            d = by[c] = {"v": {}, "s": {}, "el": int(u.get("ZAPSANI_VOLICI")), "vo": int(u.get("VYDANE_OBALKY"))}
            for st in kr.findall("STRANA"):
                k = st.get("KSTRANA")
                h = st.find("HODNOTY_STRANA")
                if int(h.get("HLASY")):
                    d["v"][k] = int(h.get("HLASY"))
                if int(h.get("MANDATY") or 0):
                    d["s"][k] = int(h.get("MANDATY"))
    lister = defaultdict(lambda: [0, 0])
    for d in by.values():
        for k, n in d["v"].items():
            lister[k][0] += n
        for k, n in d["s"].items():
            lister[k][1] += n
    rows = []
    for k, (v, s) in sorted(lister.items(), key=lambda x: -x[1][0]):
        r = reg[k]
        kortnavn = r["ZKRATKAK8"].strip()
        fullt = r["NAZEVCELK"].strip().strip('"')
        g = gruppe(kortnavn, fullt)
        rows.append([k, f"{kortnavn} – {fullt}" if kortnavn and kortnavn != fullt else fullt, g, v, s, int(r["POCSTRVKO"] or 1)])
    return by, rows, None, navn


def okresy(aar):
    """Stemmer per okres (gruppene), manntall og frammøte, fra stemmekretsene."""
    z = zipfile.ZipFile(RAW / f"opendata/{aar}/data.zip")
    zc = zipfile.ZipFile(RAW / f"opendata/{aar}/ciselniky.zip")
    les = csvfil
    obec = {r["OBEC"]: r for r in les(zc, "pscoco.csv")}
    reg = registret(aar)
    grp = {k: gruppe(r["ZKRATKAK8"], r["NAZEVCELK"]) for k, r in reg.items()}
    ut = {}

    def okres_av(r):
        o = r.get("OKRES") or obec.get(r["OBEC"], {}).get("OKRES")
        if not o or o.startswith("99"):
            return None
        return "1100" if o.startswith("11") else o  # Praha er ett okres på kartet
    # Rettede rader (OPRAVA=1) erstatter de opprinnelige for samme stemmekrets.
    rader = list(les(z, "pst4.csv"))
    siste = {}
    for r in rader:
        siste[r["ID_OKRSKY"]] = r
    for r in siste.values():
        o = okres_av(r)
        if not o:
            continue
        d = ut.setdefault(o, {"v": defaultdict(int), "el": 0, "vo": 0, "c": obec.get(r["OBEC"], {}).get("VOLKRAJ")})
        d["el"] += int(r["VOL_SEZNAM"])
        d["vo"] += int(r["VYD_OBALKY"])
    stemmer = defaultdict(dict)
    for r in les(z, "pst4p.csv"):
        stemmer[r["ID_OKRSKY"]][r["KSTRANA"]] = (r, int(r["POC_HLASU"]))
    for idk, partier in stemmer.items():
        for k, (r, n) in partier.items():
            o = okres_av(r)
            if o and n:
                ut[o]["v"][grp.get(k, "OTH")] += n
    return {o: {"d": d["c"], "v": dict(d["v"]), "el": d["el"], "vo": d["vo"]} for o, d in ut.items()}


def okresnavn():
    with zipfile.ZipFile(RAW / "opendata/2025/ciselniky.zip") as z:
        return {r["NUMNUTS"]: r["NAZEVNUTS"] for r in csvfil(z, "cnumnuts.csv")}


def obec_okres():
    """Kommune (obec, også bydelene i Praha, Brno, Ostrava og Plzeň via OBEC_PREZ) → okres, til kartbyggingen."""
    ut = {}
    for aar in reversed(NYE):  # nyeste først; eldre lister fyller inn kommuner som er slått sammen eller nedlagt
        with zipfile.ZipFile(RAW / f"opendata/{aar}/ciselniky.zip") as z:
            if not any(n.endswith("pscoco.csv") for n in z.namelist()):
                continue
            for r in csvfil(z, "pscoco.csv"):
                ok = "1100" if r["OKRES"].startswith("11") else r["OKRES"]
                ut.setdefault(r["OBEC"], ok)
                if r.get("OBEC_PREZ"):
                    ut.setdefault(r["OBEC_PREZ"], ok)
    return ut


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    elections, by_district, circles, omr = [], {}, {}, {}
    onavn = okresnavn()
    for aar in GAMLE + NYE:
        by, rows, nat, navn = gammelt_valg(aar) if aar in GAMLE else nytt_valg(aar)
        votes, seats = defaultdict(int), defaultdict(int)
        for r in rows:
            votes[r[2]] += r[3]
            seats[r[2]] += r[4]
        el = sum(d["el"] for d in by.values())
        vo = sum(d["vo"] for d in by.values())
        S = sum(seats.values())
        e = {"year": int(aar), "id": aar, "date": DATO[aar], "seatsTotal": S, "electorate": el, "voters": vo,
             "valid": sum(votes.values()), "turnout": round(vo / el * 100, 2), "votes": dict(votes),
             "seats": {k: n for k, n in seats.items() if n}, "lists": rows, "nat": nat}
        elections.append(e)
        by_district[aar] = by
        circles[aar] = navn
        if aar in NYE:
            o = okresy(aar)
            for k, d in o.items():
                d["n"] = onavn.get(k, k)
            omr[aar] = o
        print(aar, S, len(by), "kretser", f"{e['turnout']} %", {k: n for k, n in sorted(seats.items(), key=lambda x: -x[1]) if n},
              len(omr.get(aar, {})), "okresy")
    D = {"parties": PARTIER, "order": ORDER, "circles": circles, "elections": elections, "byDistrict": by_district}
    (OUT / "tsjekkia.json").write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")))
    (OUT / "omrader.json").write_text(json.dumps(omr, ensure_ascii=False, separators=(",", ":")))
    (RAW / "kart").mkdir(exist_ok=True)
    (RAW / "kart/obec_okres.json").write_text(json.dumps(obec_okres(), separators=(",", ":")))
    print("skrev", (OUT / "tsjekkia.json").stat().st_size, (OUT / "omrader.json").stat().st_size)


if __name__ == "__main__":
    main()
