#!/usr/bin/env python3
"""Bygger land/sor-korea/data/sor-korea.json fra NEC-filene som hent_data.py har lagret.

Kretsvalget leses fra tabellene per provins: én overskriftsrad per krets med kandidatene («parti|navn»), deretter
en rad per kommune, eller en «소계»-rad (sum) først når kretsen dekker flere kommuner. Vinneren er kandidaten med
flest stemmer. Listesetene telles fra listen over valgte fra partilistene. Partistemmene er listestemmene fra 2004;
før det hadde velgerne én stemme, og partistemmene er summen av kretsstemmene.

Satellittpartiene som de to store partiene stilte på listene i 2020 og 2024 (미래한국당, 더불어시민당, 국민의미래,
더불어민주연합), regnes sammen med morpartiene. I dataene ligger de også som egne tall (feltet «satellites»).
    python3 scripts/sor-korea/bygg_data.py
"""
import html
import json
import pathlib
import re
from collections import Counter, defaultdict

ROT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROT / "data" / "sor-korea" / "raw" / "nec"
UT = ROT / "land" / "sor-korea" / "data" / "sor-korea.json"

VALG = ["19880426", "19920324", "19960411", "20000413", "20040415", "20080409", "20120411", "20160413", "20200415",
        "20240410"]

PARTIER = {
    "PPP": ("Konservative (Folkemaktpartiet og forløperne)", "Konservative", "#d7262e"),
    "DP": ("Demokratene (Det demokratiske partiet og forløperne)", "Demokratene", "#1a5fb4"),
    "RDP": ("Partiet for gjenforening og demokrati (Kim Young-sam)", "RDP", "#6b8fd6"),
    "ULD": ("De forente liberale demokrater (Kim Jong-pil)", "ULD", "#3a9d8f"),
    "UPP": ("Det forente folkeparti (Chung Ju-yung)", "UPP", "#8a6fb0"),
    "MDP": ("Mindre utbryterpartier (1996–2004)", "Utbrytere", "#7fb2e5"),
    "LFP": ("Frihetsfremskrittspartiet", "LFP", "#1d7a8c"),
    "PPC": ("Pro-Park-koalisjonen", "Pro-Park", "#f08080"),
    "JUS": ("Venstrepartiene (Arbeiderpartiet, Justispartiet og forløperne)", "Venstre", "#f2c200"),
    "PP": ("Folkepartiet (Ahn Cheol-soo)", "Folkep.", "#2e9e5b"),
    "RKP": ("Partiet for gjenoppbygging av Korea (Cho Kuk)", "Cho Kuk", "#0a3a8a"),
    "REF": ("Reformpartiet", "Reform", "#ff7a00"),
    "ODP": ("Det åpne demokratiske partiet", "Åpne dem.", "#4fa3d1"),
    "IND": ("Uavhengige", "Uavh.", "#9e9e9e"),
    "OTH": ("Andre partier", "Andre", "#c8c3b8"),
}
ORDEN = ["JUS", "RKP", "ODP", "DP", "MDP", "RDP", "PP", "UPP", "IND", "OTH", "REF", "ULD", "LFP", "PPC", "PPP"]

FELLES = {
    "민주정의당": "PPP", "민주자유당": "PPP", "신한국당": "PPP", "한나라당": "PPP", "새누리당": "PPP",
    "자유한국당": "PPP", "미래통합당": "PPP", "국민의힘": "PPP", "미래한국당": "PPP", "국민의미래": "PPP",
    "평화민주당": "DP", "새정치국민회의": "DP", "새천년민주당": "DP", "열린우리당": "DP", "민주통합당": "DP",
    "더불어민주당": "DP", "더불어시민당": "DP", "더불어민주연합": "DP",
    "통일민주당": "RDP", "신민주공화당": "ULD", "자유민주연합": "ULD", "자민련": "ULD",
    "통일국민당": "UPP", "민주국민당": "MDP",
    "자유선진당": "LFP", "선진통일당": "LFP", "친박연대": "PPC",
    "민주노동당": "JUS", "통합진보당": "JUS", "정의당": "JUS", "녹색정의당": "JUS", "진보당": "JUS",
    "국민의당": "PP", "조국혁신당": "RKP", "개혁신당": "REF", "열린민주당": "ODP",
    "무소속": "IND",
}
# Navn som betyr forskjellige partier i forskjellige år.
PER_AAR = {
    ("1992", "민주당"): "DP", ("1996", "통합민주당"): "MDP", ("2008", "통합민주당"): "DP",
    ("2004", "새천년민주당"): "MDP", ("2012", "민주당"): "OTH",
}
# Kretser uten motkandidat (무투표선거구) står i tabellen uten kandidat. Den valgte (NEC, 당선인 명부):
UTEN_MOTKANDIDAT = {("2016", "통영시고성군"): ("새누리당", "이군현")}
SATELLITTER = {"미래한국당", "더불어시민당", "국민의미래", "더불어민주연합"}

# NECs provinsnavn → ISO 3166-2-koden uten «KR-» (som i kartet fra Natural Earth).
PROVINS = [("서울", "11", "Seoul"), ("부산", "26", "Busan"), ("대구", "27", "Daegu"), ("인천", "28", "Incheon"),
           ("광주", "29", "Gwangju"), ("대전", "30", "Daejeon"), ("울산", "31", "Ulsan"), ("세종", "50", "Sejong"),
           ("경기", "41", "Gyeonggi"), ("강원", "42", "Gangwon"), ("충청북", "43", "Nord-Chungcheong"),
           ("충북", "43", "Nord-Chungcheong"), ("충청남", "44", "Sør-Chungcheong"), ("충남", "44", "Sør-Chungcheong"),
           ("전라북", "45", "Nord-Jeolla"), ("전북", "45", "Nord-Jeolla"), ("전라남", "46", "Sør-Jeolla"),
           ("전남", "46", "Sør-Jeolla"), ("경상북", "47", "Nord-Gyeongsang"), ("경북", "47", "Nord-Gyeongsang"),
           ("경상남", "48", "Sør-Gyeongsang"), ("경남", "48", "Sør-Gyeongsang"), ("제주", "49", "Jeju")]


def provins(navn):
    for k, kode, no in PROVINS:
        if navn.startswith(k):
            return kode, no
    raise KeyError(navn)


def parti(aar, navn):
    return PER_AAR.get((aar, navn)) or FELLES.get(navn, "OTH")


def tall(s):
    s = s.replace(",", "").strip()
    return int(s) if s.isdigit() else None


def rader(path):
    s = path.read_text(encoding="utf-8")
    i = s.find('id="table01"')
    s = s[i:s.find("</table>", i)]
    out = []
    for tr in re.split(r"<tr[^>]*>", s)[1:]:
        celler = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S)
        out.append([re.sub(r"<[^>]+>", "", html.unescape(re.sub(r"<br\s*/?>", "|", c))).replace("\xa0", " ").strip()
                    for c in celler])
    return out


def kretser(aar, dato):
    byer = json.loads((RAW / dato / "byer.json").read_text())["jsonResult"]["body"]
    ut = []
    for by in byer:
        st, st_navn = provins(by["NAME"])
        rr = rader(RAW / dato / f"krets_{by['CODE']}.html")
        k = None
        for r in rr:
            if len(r) < 6:
                continue
            if r[0] and "계" in r and any("|" in c for c in r[4:]):
                slutt = r.index("계")
                kand = [(i, *(c.split("|", 1) if "|" in c else ("", c))) for i, c in enumerate(r[4:slutt]) if c]
                k = {"navn": r[0], "kand": kand, "slutt": slutt, "data": None, "st": st,
                     "stn": st_navn}
                ut.append(k)
            elif "(무투표선거구)" in r[0]:
                navn = r[0].split("|")[0]
                p, n = UTEN_MOTKANDIDAT[(aar, navn)]
                ut.append({"navn": navn, "kand": [(0, p, n)], "slutt": 5, "st": st, "stn": st_navn,
                           "data": ["", "", "", "", "0", "0", "0"]})
                k = None
            elif k and not r[0] and r[1] and k["data"] is None and tall(r[2]) is not None:
                k["data"] = r  # «소계» eller den eneste kommunen
    res = []
    for k in ut:
        r = k["data"]
        s = k["slutt"]
        stemmer = [tall(r[4 + i]) or 0 if 4 + i < len(r) else 0 for i, _, _ in k["kand"]]
        c = [[navn, parti(aar, p or "무소속"), v, 0, p or "무소속"] for (_, p, navn), v in zip(k["kand"], stemmer)]
        if all(v == 0 for v in stemmer):  # uten motkandidat: ingen avstemning
            c[0][3] = 1
            res.append({"n": k["navn"], "st": k["st"], "c": c, "m": 1, "fv": 0, "inv": 0, "to": 0,
                        "el": tall(r[2]) or 0, "uc": 1, "w": c[0][0], "wp": c[0][1]})
            continue
        c.sort(key=lambda x: -x[2])
        c[0][3] = 1
        fv = tall(r[s]) or sum(stemmer)
        res.append({"n": k["navn"], "st": k["st"], "c": c, "m": 1, "fv": fv, "inv": tall(r[s + 1]) or 0,
                    "to": tall(r[3]) or 0, "el": tall(r[2]) or 0})
    return res


def listestemmer(aar, dato):
    p = RAW / dato / "liste.html"
    if not p.exists():
        return None
    s = p.read_text(encoding="utf-8")
    i = s.find('id="table01"')
    head = s[i:s.find("<tbody", i)]
    navn = [re.sub(r"<[^>]+>", "", x).strip() for x in re.findall(r'<th scope="col" class=alignC>(.*?)</th>', head, re.S)]
    rr = [r for r in rader(p) if len(r) > 5 and r[0]]
    tot = next(r for r in rr if r[0] == "합계")
    v = [tall(x) or 0 for x in tot[3:3 + len(navn)]]
    stemmer = dict(zip(navn, v))
    regioner = {}
    for r in rr:
        if r[0] == "합계" or r[0] in ("시도명",):
            continue
        try:
            st, _ = provins(r[0])
        except KeyError:
            continue
        c = Counter()
        for nv, x in zip(navn, r[3:3 + len(navn)]):
            c[parti(aar, nv)] += tall(x) or 0
        regioner.setdefault(st, Counter()).update(c)
    gyldig = tall(tot[3 + len(navn)])
    return {"navn": stemmer, "fv": gyldig, "inv": tall(tot[4 + len(navn)]), "el": tall(tot[1]), "to": tall(tot[2]),
            "regioner": {k: {"lv": dict(v)} for k, v in regioner.items()}}


def listevalgte(aar, dato):
    rr = rader(RAW / dato / "listevalgte.html")
    c = Counter()
    for r in rr:
        if len(r) > 3 and r[0] and r[0] != "정당명" and r[1].isdigit():
            c[r[0]] += 1
    return c


def summer(kk):
    v, s = Counter(), Counter()
    for k in kk:
        for x in k["c"]:
            v[x[1]] += x[2]
            s[x[1]] += x[3]
    return dict(v), {p: n for p, n in s.items() if n}


def avled(k):
    c = k["c"]
    if k.get("uc"):
        return
    fv = k["fv"] or sum(x[2] for x in c)
    k.update(w=c[0][0], wp=c[0][1], pw=round(c[0][2] / fv * 100, 2))
    if len(c) > 1:
        k.update(r=c[1][0], ru=c[1][1], mg=round((c[0][2] - c[1][2]) / fv * 100, 2))
    else:
        k["uc"] = 1


def bygg_valg(dato):
    aar = dato[:4]
    kk = kretser(aar, dato)
    for k in kk:
        avled(k)
    dv, ds = summer(kk)
    lv_navn = listevalgte(aar, dato)
    ls = Counter()
    for n, x in lv_navn.items():
        ls[parti(aar, n)] += x
    e = {"id": aar, "year": int(aar), "date": f"{aar}-{dato[4:6]}-{dato[6:]}", "system": "MMM"}
    lst = listestemmer(aar, dato)
    tiers = {"d": {"votes": dv, "seats": ds, "n": len(kk)},
             "l": {"votes": {}, "seats": dict(ls), "n": sum(ls.values())}}
    el = sum(k["el"] for k in kk)
    to = sum(k["to"] for k in kk)
    inv = sum(k["inv"] for k in kk)
    if lst:
        lv = Counter()
        for n, x in lst["navn"].items():
            lv[parti(aar, n)] += x
        tiers["l"]["votes"] = dict(lv)
        ref = dict(lv)
        e["regions"] = lst["regioner"]
        e["listTurnout"] = round(lst["to"] / lst["el"] * 100, 2)
        sat = {n: {"votes": lst["navn"].get(n, 0), "seats": lv_navn.get(n, 0)} for n in SATELLITTER if n in lst["navn"]}
        if sat:
            e["satellites"] = sat
    else:
        ref = dv
    seats = Counter(ds) + ls
    e.update(seats=dict(seats), seatsTotal=sum(seats.values()), votes=ref, tiers=tiers,
             turnout=round(to / el * 100, 2) if el else None, invalid=round(inv / to * 100, 2) if to else None,
             electorate=el)
    e["listParties"] = {n: x for n, x in sorted((lst or {}).get("navn", {}).items(), key=lambda t: -t[1])}
    e["listElected"] = dict(lv_navn)
    return e, kk


def main():
    valg, div = [], {}
    ukjente = Counter()
    for dato in VALG:
        if not (RAW / dato / "listevalgte.html").exists():
            print("mangler", dato)
            continue
        e, kk = bygg_valg(dato)
        for k in kk:
            for x in k["c"]:
                if x[1] == "OTH" and x[3]:
                    ukjente[(e["id"], x[4])] += 1
        for n, x in e["listElected"].items():
            if parti(e["id"], n) == "OTH":
                ukjente[(e["id"], n + " (liste)")] += x
        valg.append(e)
        div[e["id"]] = kk
        print(e["id"], e["seatsTotal"], dict(sorted(e["seats"].items(), key=lambda t: -t[1])), "kretser", e["tiers"]["d"]["n"],
              "liste", e["tiers"]["l"]["n"], "deltakelse", e["turnout"])
    for (a, n), x in sorted(ukjente.items()):
        print("  andre parti med sete:", a, n, x)
    D = {"parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIER.items()}, "order": ORDEN,
         "elections": valg, "divisions": div,
         "regionNames": {kode: no for _, kode, no in PROVINS}}
    UT.parent.mkdir(parents=True, exist_ok=True)
    UT.write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")))
    print("skrevet", UT.stat().st_size)


if __name__ == "__main__":
    main()
