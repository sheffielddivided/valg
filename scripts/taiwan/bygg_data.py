#!/usr/bin/env python3
"""Bygger land/taiwan/data/taiwan.json fra CEC-filene i data/taiwan/raw/cec (se hent_data.py).

Valgene 1995–2004 brukte enkeltstemme i flermannskretser (SNTV): hver velger har én stemme på én kandidat, og de
M kandidatene med flest stemmer i kretsen vinner. Setene for urfolkene (sletta og fjellet) velges på samme måte.
I tillegg ble 30 (1995) eller 41 (1998–2004) seter i hele landet og 6 eller 8 seter for taiwanere i utlandet fordelt
på partiene etter summen av stemmene til partiets kandidater i valgkretsene, med sperregrense 5 prosent og største
brøk (Hare). CEC-arkivet har ikke disse setene, så de regnes ut her og kontrolleres mot de kjente setetallene.

Fra 2008 er det 113 seter: 73 enmannskretser med flertallsvalg, 3 + 3 urfolksseter (SNTV) og 34 seter fra en egen
partistemme med 5 prosent sperregrense og største brøk. De to delene er uavhengige (parallelt system).
"""
import csv
import json
import pathlib
from collections import Counter, defaultdict

ROT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROT / "data" / "taiwan" / "raw" / "cec"
UT = ROT / "land" / "taiwan" / "data"

# valg-id: (mappe, dato, regionale kretser, urfolk fjell, urfolk slette, liste)
VALG = {
    1995: ("3屆立委", "1995-12-02", "區域", "山原", "平原", None),
    1998: ("4屆立委", "1998-12-05", "區域", "山原", "平原", None),
    2001: ("5屆立委", "2001-12-01", "區域", "山原", "平原", None),
    2004: ("2004第6屆立法委員", "2004-12-11", "區域", "山原", "平原", None),
    2008: ("2008立委", "2008-01-12", "區域", "山原", "平原", "不分區政黨"),
    2012: ("20120114-總統及立委", "2012-01-14", "區域立委", "山地立委", "平地立委", "不分區政黨"),
    2016: ("2016總統立委", "2016-01-16", "區域立委", "山地立委", "平地立委", "不分區政黨"),
    2020: ("2020總統立委", "2020-01-11", "區域立委", "山地立委", "平地立委", "不分區政黨"),
    2024: ("2024總統立委", "2024-01-13", "區域立委", "山地立委", "平地立委", "不分區政黨"),
}
# Setene i hele landet og for utlandet ved SNTV-valgene (fordelt etter kretsstemmene).
LANDSLISTE = {1995: (30, 6), 1998: (41, 8), 2001: (41, 8), 2004: (41, 8)}

PARTIER = {
    "KMT": {"name": "Kuomintang (KMT)", "short": "KMT", "color": "#1b4f9c"},
    "NP": {"name": "Nytt parti (New Party)", "short": "Nytt parti", "color": "#e0b000"},
    "PFP": {"name": "Folket først (PFP)", "short": "PFP", "color": "#f08a24"},
    "NPSU": {"name": "Upartisk solidaritetsunion (NPSU)", "short": "NPSU", "color": "#c2185b"},
    "TPP": {"name": "Taiwans folkeparti (TPP)", "short": "TPP", "color": "#28b7c0"},
    "NPP": {"name": "Den nye kraften (NPP)", "short": "NPP", "color": "#2b2b2b"},
    "TSU": {"name": "Taiwans solidaritetsunion (TSU)", "short": "TSU", "color": "#8d5a2b"},
    "TSP": {"name": "Taiwan Statebuilding Party (TSP)", "short": "TSP", "color": "#a5352a"},
    "GPT": {"name": "Grønt parti Taiwan", "short": "Grønne", "color": "#7cb342"},
    "DPP": {"name": "Det demokratiske progressive partiet (DPP)", "short": "DPP", "color": "#1a8f3c"},
    "IND": {"name": "Uavhengige", "short": "Uavh.", "color": "#9e9e9e"},
    "OTH": {"name": "Andre partier", "short": "Andre", "color": "#c8c3b8"},
}
# Rekkefølgen fra blått til grønt (venstre til høyre i halvsirkelen).
ORDEN = ["NP", "KMT", "PFP", "NPSU", "TPP", "IND", "OTH", "NPP", "GPT", "TSP", "TSU", "DPP"]
PARTINAVN = {
    "中國國民黨": "KMT", "民主進步黨": "DPP", "新黨": "NP", "親民黨": "PFP", "台灣團結聯盟": "TSU",
    "無黨團結聯盟": "NPSU", "時代力量": "NPP", "台灣民眾黨": "TPP", "台灣基進": "TSP", "綠黨": "GPT", "台灣綠黨": "GPT",
    "無": "IND", "無黨籍": "IND", "無黨籍及未經政黨推薦": "IND", "": "IND",
}
BLÅ = {"KMT", "NP", "PFP", "NPSU"}
GRØNN = {"DPP", "TSU", "NPP", "TSP", "GPT"}

# Fylker og byer (navn i CEC-filene) -> kode i kartet (ISO 3166-2:TW uten «TW-») og norsk/engelsk navn.
FYLKE = {
    "臺北市": ("TPE", "Taipei"), "台北市": ("TPE", "Taipei"), "新北市": ("TPQ", "New Taipei"),
    "臺北縣": ("TPQ", "Taipei fylke"), "台北縣": ("TPQ", "Taipei fylke"), "桃園市": ("TAO", "Taoyuan"),
    "桃園縣": ("TAO", "Taoyuan"), "臺中市": ("TXG", "Taichung"), "台中市": ("TXG", "Taichung"),
    "臺中縣": ("TXG", "Taichung fylke"), "台中縣": ("TXG", "Taichung fylke"), "臺南市": ("TNN", "Tainan"),
    "台南市": ("TNN", "Tainan"), "臺南縣": ("TNN", "Tainan fylke"), "台南縣": ("TNN", "Tainan fylke"),
    "高雄市": ("KHH", "Kaohsiung"), "高雄縣": ("KHH", "Kaohsiung fylke"), "基隆市": ("KEE", "Keelung"),
    "新竹市": ("HSZ", "Hsinchu by"), "新竹縣": ("HSQ", "Hsinchu fylke"), "苗栗縣": ("MIA", "Miaoli"),
    "彰化縣": ("CHA", "Changhua"), "南投縣": ("NAN", "Nantou"), "雲林縣": ("YUN", "Yunlin"),
    "嘉義市": ("CYI", "Chiayi by"), "嘉義縣": ("CYQ", "Chiayi fylke"), "屏東縣": ("PIF", "Pingtung"),
    "宜蘭縣": ("ILA", "Yilan"), "花蓮縣": ("HUA", "Hualien"), "臺東縣": ("TTT", "Taitung"), "台東縣": ("TTT", "Taitung"),
    "澎湖縣": ("PEN", "Penghu"), "金門縣": ("KIN", "Kinmen"), "連江縣": ("LIE", "Lienchiang (Matsu)"),
}


def rens(s):
    return s.strip().strip("'").strip()


def les(mappe, fil):
    """CSV-filen (navnet kan ha et suffiks som «_T4» eller en dato) som lister av rensede felt."""
    kandidater = sorted(mappe.glob(f"{fil}*.csv"), key=lambda p: (p.stem != fil, len(p.stem)))
    p = kandidater[0]
    return [[rens(c) for c in r] for r in csv.reader(open(p, encoding="utf-8-sig")) if r and any(c.strip() for c in r)]


def parti(navn):
    return PARTINAVN.get(navn, "OTH")


def er_krets(r):  # krets-nivå: valgkrets satt, ikke kommune/landsby/stemmested
    return r[2] != "00" and r[3] == "000" and r[4] == "0000" and int(r[5] or 0) == 0


def er_fylke(r):  # fylkes-/bynivå
    return r[2] == "00" and r[3] == "000" and r[4] == "0000" and int(r[5] or 0) == 0


def fylkesrader(rader):
    """Rader på fylkesnivå uten provinssummene (Taiwan-provinsen 10 og Fujian 09 med fylkeskode 000)."""
    f = [r for r in rader if er_fylke(r) and r[0] != "00"]
    med_fylke = {r[0] for r in f if r[1] != "000"}
    return [r for r in f if not (r[1] == "000" and r[0] in med_fylke)]


def del_resultat(mappe):
    """Én del av valget (kretsene, urfolkskretsene eller listene): kandidater, stemmer og kretser."""
    cand, paty, ctks, prof, base = (les(mappe, f) for f in ("elcand", "elpaty", "elctks", "elprof", "elbase"))
    pnavn = {r[0]: r[1] for r in paty}
    kand = {}
    for r in cand:
        navn = r[6]
        p = pnavn.get(r[7], r[7]) if r[7].isdigit() else r[7]
        kand[(r[0], r[1], r[2], r[5])] = {"navn": navn, "parti": parti(p), "partinavn": p, "valgt": r[14] in ("*", "!"),
                                          "kvinne": r[8] == "2", "sittende": r[13] == "Y"}
    return kand, pnavn, ctks, prof, base


def fylke_av(navn):
    for k in sorted(FYLKE, key=len, reverse=True):
        if navn.startswith(k):
            return k
    return None


def kretser(mappe, urfolk=None):
    """Kretsene med kandidatenes stemmer, manntall og frammøte."""
    kand, _, ctks, prof, base = del_resultat(mappe)
    navn = {(r[0], r[1], r[2]): r[5] for r in base if r[2] != "00" and r[3] == "000" and r[4] == "0000"}
    stemmer = defaultdict(dict)
    if urfolk:
        # Urfolkskretsen er hele landet: landsraden hvis den finnes, ellers summen av fylkene.
        land = [r for r in ctks if er_fylke(r) and r[0] == "00"]
        for r in land or fylkesrader(ctks):
            d = stemmer[("00", "000", "00")]
            d[r[6]] = d.get(r[6], 0) + int(r[7])
        pl = [r for r in prof if er_fylke(r) and r[0] == "00"] or fylkesrader(prof)
        pr = {("00", "000", "00"): ["", "", "", "", "", ""] + [str(sum(int(r[i]) for r in pl)) for i in range(6, 10)]}
    else:
        for r in ctks:
            if er_krets(r):
                stemmer[(r[0], r[1], r[2])][r[6]] = int(r[7])
        pr = {(r[0], r[1], r[2]): r for r in prof if er_krets(r)}
    ut = []
    for key, st in stemmer.items():
        c = []
        for nr, v in st.items():
            k = kand.get((key[0], key[1], key[2], nr)) or kand.get(("00", "000", "00", nr)) or kand.get(("00", "000", "01", nr))
            c.append([k["navn"], k["parti"], v, 1 if k["valgt"] else 0, k["partinavn"]])
        c.sort(key=lambda x: -x[2])
        p = pr.get(key)
        kn = navn.get(key, "")
        if urfolk:
            kode, st_navn, n = "ABO", urfolk, urfolk
        else:
            f = fylke_av(kn)
            kode, st_navn = FYLKE[f]
            nr = "".join(ch for ch in kn[len(f):] if ch.isdigit())
            n = f"{st_navn} {int(nr)}" if nr else st_navn
        k = {"n": n, "zh": kn, "st": kode, "c": c, "m": sum(x[3] for x in c)}
        if p:
            k.update(fv=int(p[6]), inv=int(p[7]), to=int(p[8]), el=int(p[9]))
        ut.append(k)
    # Kretser med samme navn i flere fylkesdeler (eldre filer) slås sammen.
    samlet = {}
    for k in ut:
        if k["n"] in samlet:
            s = samlet[k["n"]]
            idx = {x[0]: x for x in s["c"]}
            for x in k["c"]:
                if x[0] in idx:
                    idx[x[0]][2] += x[2]
                else:
                    s["c"].append(x)
            for f in ("fv", "inv", "to", "el"):
                if f in k:
                    s[f] = s.get(f, 0) + k[f]
        else:
            samlet[k["n"]] = k
    return list(samlet.values())


def summer(kk):
    v, s = Counter(), Counter()
    for k in kk:
        for x in k["c"]:
            v[x[1]] += x[2]
            s[x[1]] += x[3]
    return dict(v), {p: n for p, n in s.items() if n}


def hare(stemmer, seter):
    tot = sum(stemmer.values())
    kvoter = {p: v * seter / tot for p, v in stemmer.items()}
    ut = {p: int(q) for p, q in kvoter.items()}
    rest = seter - sum(ut.values())
    for p in sorted(kvoter, key=lambda p: -(kvoter[p] - int(kvoter[p])))[:rest]:
        ut[p] += 1
    return {p: n for p, n in ut.items() if n}


def listevalg(mappe):
    kand, pnavn, ctks, prof, base = del_resultat(mappe)
    nr2p = {nr: k["parti"] for (a, b, c, nr), k in kand.items()}
    nr2navn = {nr: k["partinavn"] for (a, b, c, nr), k in kand.items()}
    v = Counter()
    for r in fylkesrader(ctks):
        v[nr2p[r[6]]] += int(r[7])
    retks = les(mappe, "elretks")
    s = Counter()
    navn2kode = {n: parti(n) for n in pnavn.values()}
    for r in retks:
        if int(r[4] or 0):
            s[navn2kode.get(pnavn.get(r[0], ""), "OTH")] += int(r[4])
    pv = defaultdict(int)
    for r in fylkesrader(ctks):
        pv[nr2navn[r[6]]] += int(r[7])
    # Listestemmene per fylke/by til kartet.
    fnavn = {(r[0], r[1]): r[5] for r in base if r[2] == "00" and r[3] == "000" and r[4] == "0000"}
    reg = defaultdict(Counter)
    for r in fylkesrader(ctks):
        f = fylke_av(fnavn.get((r[0], r[1]), ""))
        if f:
            reg[FYLKE[f][0]][nr2p[r[6]]] += int(r[7])
    pr = fylkesrader(prof)
    tot = {"fv": sum(int(r[6]) for r in pr), "inv": sum(int(r[7]) for r in pr), "to": sum(int(r[8]) for r in pr),
           "el": sum(int(r[9]) for r in pr)}
    return dict(v), dict(s), tot, dict(pv), {k: {"lv": dict(c)} for k, c in reg.items()}


def bygg_valg(aar):
    mappe, dato, reg, fjell, slette, liste = VALG[aar]
    m = RAW / mappe
    kk = kretser(m / reg)
    ab = kretser(m / fjell, "Urfolk, fjellet") + kretser(m / slette, "Urfolk, sletta")
    dv, ds = summer(kk)
    av, as_ = summer(ab)
    e = {"id": str(aar), "year": aar, "date": dato, "system": "SNTV" if aar < 2008 else "MMM"}
    tiers = {"d": {"votes": dv, "seats": ds, "n": sum(k["m"] for k in kk), "k": len(kk)},
             "a": {"votes": av, "seats": as_, "n": sum(k["m"] for k in ab)}}
    if liste:
        lv, ls, tot, _, regioner = listevalg(m / liste)
        e["regions"] = regioner
        tiers["l"] = {"votes": lv, "seats": ls, "n": sum(ls.values())}
        ref = lv
    else:
        # Landslisten og utlandssetene fordeles på kretsstemmene (regionale kretser og urfolk) med 5 % sperregrense.
        grunnlag = Counter(dv) + Counter(av)
        tot_v = sum(grunnlag.values())
        over = {p: v for p, v in grunnlag.items() if p not in ("IND", "OTH") and v / tot_v >= 0.05}
        nl, no = LANDSLISTE[aar]
        tiers["l"] = {"votes": {}, "seats": hare(over, nl), "n": nl}
        tiers["o"] = {"votes": {}, "seats": hare(over, no), "n": no}
        ref = dict(grunnlag)
        tot = None
    seats = Counter()
    for t in tiers.values():
        seats.update(t["seats"])
    e["tiers"] = tiers
    e["seats"] = dict(seats)
    e["seatsTotal"] = sum(seats.values())
    e["votes"] = ref
    # Frammøte og ugyldige fra kretsvalget (samme manntall som listevalget).
    el = sum(k.get("el", 0) for k in kk)
    to = sum(k.get("to", 0) for k in kk)
    inv = sum(k.get("inv", 0) for k in kk)
    if el:
        e["turnout"] = round(to / el * 100, 2)
        e["invalid"] = round(inv / to * 100, 2)
        e["electorate"] = el
    if tot:
        e["listTurnout"] = round(tot["to"] / tot["el"] * 100, 2)
    return e, kk, ab


def avled(k):
    """Vinner, nummer to og margin for en enmannskrets; for SNTV-kretser stemmer på tapere og «overskudd»."""
    c = k["c"]
    tot = sum(x[2] for x in c) or 1
    vinnere = [x for x in c if x[3]]
    k["fv"] = k.get("fv") or tot
    if k["m"] == 1 and vinnere:
        w = vinnere[0]
        andre = [x for x in c if not x[3]]
        k["w"], k["wp"], k["pw"] = w[0], w[1], round(w[2] / tot * 100, 2)
        if andre:
            r = andre[0]
            k["r"], k["ru"] = r[0], r[1]
            k["mg"] = round((w[2] - r[2]) / tot * 100, 2)
        else:
            k["uc"] = True
    else:
        # SNTV: andelen av stemmene som gikk til tapere, og stemmer vinnerne fikk over den laveste vinneren.
        laveste = min((x[2] for x in vinnere), default=0)
        k["tap"] = round(sum(x[2] for x in c if not x[3]) / tot * 100, 2)
        k["over"] = round(sum(x[2] - laveste for x in vinnere) / tot * 100, 2)
    return k


def main():
    UT.mkdir(parents=True, exist_ok=True)
    valg, div, abo = [], {}, {}
    for aar in VALG:
        e, kk, ab = bygg_valg(aar)
        valg.append(e)
        div[e["id"]] = [avled(k) for k in sorted(kk, key=lambda k: (k["st"], k["n"]))]
        abo[e["id"]] = [avled(k) for k in ab]
        t = e["tiers"]
        print(aar, e["seatsTotal"], dict(sorted(e["seats"].items(), key=lambda x: -x[1])), "kretser", t["d"]["n"], len(kk),
              "liste", t["l"]["seats"], "utland", t.get("o", {}).get("seats"), e.get("turnout"))
    brukt = set()
    for e in valg:
        brukt |= set(e["seats"]) | {p for p, v in e["votes"].items() if v / sum(e["votes"].values()) >= 0.005}
    data = {"parties": {k: v for k, v in PARTIER.items() if k in brukt or k in ("IND", "OTH")},
            "order": [k for k in ORDEN if k in brukt or k in ("IND", "OTH")],
            "blue": sorted(BLÅ), "green": sorted(GRØNN),
            "elections": valg, "divisions": div, "aboriginal": abo}
    (UT / "taiwan.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print("skrevet", (UT / "taiwan.json").stat().st_size)


if __name__ == "__main__":
    main()
