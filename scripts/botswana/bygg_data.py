"""Bygger land/botswana/data/{botswana,omrader,historie}.json.

- Valgene til nasjonalforsamlingen 1965–2024 per krets: engelsk Wikipedia, som viser til Election Passport, EISA og valgkommisjonen IEC.
- V-Dems indekser fra Our World in Data.
Kjør: python3 scripts/botswana/bygg_data.py
"""
import re
import sys
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROT / "scripts"))
from byggefelles import bygg_vdem, maler, skriv, slug, stemmer, tall

RAW = ROT / "data/botswana/raw"
UT = ROT / "land/botswana/data"
DATO = {1965: "1965-03-01", 1969: "1969-10-18", 1974: "1974-10-26", 1979: "1979-10-20", 1984: "1984-09-08", 1989: "1989-10-07", 1994: "1994-10-15", 1999: "1999-10-16",
        2004: "2004-10-30", 2009: "2009-10-16", 2014: "2014-10-24", 2019: "2019-10-23", 2024: "2024-10-30"}
GRUPPER = {
    "BNF": ("Botswana National Front", "BNF", "#d9a520"),
    "UDC": ("Umbrella for Democratic Change (BNF med flere)", "UDC", "#3b82c4"),
    "BCP": ("Botswana Congress Party", "BCP", "#4f9d5d"),
    "BPF": ("Botswana Patriotic Front", "BPF", "#7a5195"),
    "BPP": ("Botswana People's Party", "BPP", "#33383d"),
    "BIP": ("Botswana Independence Party og etterfølgerne IFP og BAM", "BIP/BAM", "#e07b39"),
    "AP": ("Alliance for Progressives", "AP", "#8d6e97"),
    "OTH": ("Uavhengige og andre", "Andre", "#a8a39a"),
    "BDP": ("Botswana Democratic Party", "BDP", "#c8323c"),
}
# Kolonnenavn i tabellene → (liste, navn, gruppe)
LISTER = {k: (k, GRUPPER[k][0], k) for k in ("BDP", "BNF", "UDC", "BCP", "BPF", "BPP", "AP")} | {
    "UDC": ("UDC", "Umbrella for Democratic Change", "UDC"), "BIP": ("BIP", "Botswana Independence Party", "BIP"), "IFP": ("IFP", "Independence Freedom Party", "BIP"), "BAM": ("BAM", "Botswana Alliance Movement", "BIP"),
    "BPP-1": ("BPP1", "Botswana People's Party (Motsete-fløyen)", "OTH"), "BPU": ("BPU", "Botswana Progressive Union", "OTH"),
    "Ind.": ("IND", "Uavhengige", "OTH"), "Other": ("ANDRE", "Andre partier", "OTH")}
# Skrivefeil i kildens tabeller, avgjort av prosentene og summen på raden og av partienes landstall.
RETTELSER = {
    (1969, "mahalapye"): {"BDP": 3324}, (1974, "molepolole"): {"BDP": 1869}, (1979, "boteti"): {"BDP": 2863},
    (1984, "maun-chobe"): {"BPP": 0, "BIP": 2358}, (1989, "ngami"): {"BNF": 323, "BIP": 1816}, (1989, "mochudi"): {"ANDRE": 0}, (1989, "molepolole"): {"BDP": 6530},
    (1994, "mahalapye"): {"BNF": 2700}, (1994, "serowe-south"): {"BDP": 6064}, (1999, "kgalagadi"): {"BCP": 958},
    # Sammenholdt med listene over medlemmer av det 11. og 12. parlamentet
    (2014, "jwaneng-mabutsane"): {"BDP": 6069}, (2014, "letlhakeng-lephephe"): {"UDC": 4713}, (2019, "gabane-mmankgodi"): {"UDC": 4940}, (2019, "takatokwane"): {"BDP": 5750},
    (2019, "bobonong"): {"BDP": 8103}, (2019, "ngami"): {"BDP": 7682}, (2019, "gaborone-north"): {"UDC": 3828, "AP": 2287},
}
# Rader der kolonnene til de to største er byttet om: vinneren, prosentene og partienes setetall viser hvem som vant.
BYTTET = {(1974, "north-east"), (1974, "francistown"), (1984, "gaborone-north"), (1984, "kanye"), (1994, "okavango")}


def rens(s):
    s = re.sub(r"<ref.*?(</ref>|/>)|\{\{efn.*?\}\}|\{\{refn.*?\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{nowrap\|(.*?)\}\}", r"\1", s)
    return s.replace("&nbsp;", " ").strip(" '|\n")


def les(y):
    t = (RAW / f"wiki/en/g{y}.txt").read_text()
    s = t[re.search(r"===\s*Results by constituency\s*===", t).end():]
    s = s[:s.index("\n|}")]
    i = s.index("Margin<br>{{small|(% points)}}")
    kol = [rens(k) for k in re.findall(r'!\s*scope="col"\s*\|\s*(.*)', s[i:])]
    ut, brukt = {}, set()
    for rad in s.split("\n|-")[1:]:
        if "text-align:left" not in rad or "||" not in rad:
            continue
        c = [rens(re.sub(r'^[\s|]*(?:style="[^"]*"|colspan=\d+)\s*\|(?!\|)', "", x.strip())) for x in re.split(r"\|\|", rad.strip().lstrip("- "))]
        navn = c[0]
        if "annulled" in navn:  # Gaborone South 1984: omvalget teller
            continue
        navn = re.sub(r"\s*\{\{small.*", "", navn).replace("Lentswelatau", "Lentsweletau")
        if navn == "Mmankgodi":  # samme krets som i 2019, der hele navnet står
            navn = "Gabane-Mmankgodi"
        if navn in brukt:  # tabellen for 2004 har to Ngwaketse South. Den andre er Kanye South (tabellen for 2009)
            assert y == 2004 and navn == "Ngwaketse South"
            navn = "Kanye South"
        brukt.add(navn)
        n = len(kol)
        if "ncontested" in rad:
            vinner = [LISTER[x][0] for x in c if x in LISTER][-1]
            ut[slug(navn)] = {"n": navn, "v": {}, "s": {vinner: 1}, "tot": 0, "delt": None}
            continue
        v = {LISTER[k][0]: tall(x) for k, x in zip(kol, c[-n - 1:-1]) if tall(x)}
        nokkel = (y, slug(navn))
        if nokkel in BYTTET:
            a, b = sorted(v, key=v.get)[:-3:-1]
            v[a], v[b] = v[b], v[a]
        v = {k: n for k, n in {**v, **RETTELSER.get(nokkel, {})}.items() if n}
        delt = re.search(r"[\d.]+", c[-n - 2])
        vinner = c[-n - 7]
        rang = sorted(v.values(), reverse=True) + [0]
        for feil, hva in ((LISTER[vinner][0] != max(v, key=v.get), "vinner"), (tall(c[-n - 6]) != rang[0], "vinnerstemmer"), (tall(c[-n - 4]) != rang[0] - rang[1], "margin"),
                          (not -2 <= tall(c[-1]) - sum(v.values()) <= 0.09 * tall(c[-1]) + 40, "sum")):
            if feil:
                if "-v" in sys.argv:
                    print("  sjekk", y, navn, hva, vinner, c[-n - 6:], v)
        navn = re.sub(r"\s*<small>.*", "", navn)  # «(rerun)» i Gaborone South 1984
        ut[slug(navn)] = {"n": navn, "v": v, "s": {max(v, key=v.get): 1}, "tot": tall(c[-1]), "delt": float(delt[0]) if delt else None}
    return ut


def bygg():
    parties = {k: dict(zip(("name", "short", "color"), v)) for k, v in GRUPPER.items()}
    D = {"parties": parties, "order": list(GRUPPER), "circles": {}, "elections": [], "byDistrict": {}}
    O = {}
    for y in DATO:
        bd = les(y)
        f = maler(RAW / f"wiki/en/g{y}.txt")[0]
        manntall = tall(f["electorate"])
        lister = {}
        for d in bd.values():
            for k, n in d["v"].items():
                lister.setdefault(k, [0, 0])[0] += n
            for k in d["s"]:
                lister.setdefault(k, [0, 0])[1] += 1
        navn = {v[0]: v for v in LISTER.values()}
        L = sorted(([k, navn[k][1], navn[k][2], *n] for k, n in lister.items()), key=lambda l: (-l[4], -l[3]))
        votes, seats = {}, {}
        for _, _, g, v, s in L:
            votes[g] = votes.get(g, 0) + v
            if s:
                seats[g] = seats.get(g, 0) + s
        gyldige = sum(votes.values())
        nasj = sum(stemmer(f).values()) or tall(f.get("avotes"))
        ugyldige = tall(f.get("invalid"))
        uten = [d for d in bd.values() if not d["v"]]
        print(y, len(bd), "kretser; gyldige", gyldige, "landstall", nasj, round(gyldige / nasj * 100 - 100, 2), "%; manntall", manntall, "ugyldige", ugyldige, "uten motkandidat", len(uten), seats)
        e = {"id": str(y), "year": y, "date": DATO[y], "seatsTotal": len(bd), "electorate": manntall, "valid": nasj, "invalid": ugyldige or None, "voters": nasj + ugyldige,
             "turnout": round((nasj + ugyldige) / manntall * 100, 2), "votes": votes, "seats": seats, "lists": L, "walkover": len(uten)}
        D["elections"].append(e)
        D["circles"][str(y)] = {k: d["n"] for k, d in bd.items()}
        D["byDistrict"][str(y)] = {k: {"v": d["v"], "s": d["s"], **({"t": d["delt"]} if d["delt"] else {})} for k, d in bd.items()}
        gr = lambda v: {g: n for g in GRUPPER if (n := sum(x for k, x in v.items() if navn[k][2] == g))}
        O[str(y)] = {k: {"n": d["n"], "d": k, "v": gr(d["v"]) or gr(d["s"]), **({"wo": 1} if not d["v"] else {}), **({"t": d["delt"]} if d["delt"] else {})} for k, d in bd.items()}
    skriv(UT, "botswana.json", D)
    skriv(UT, "omrader.json", O)
    skriv(UT, "historie.json", {"vdem": bygg_vdem(RAW, 1900)})


if __name__ == "__main__":
    bygg()
