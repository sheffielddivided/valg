#!/usr/bin/env python3
"""Bygger land/new-zealand/data/new-zealand.json fra wikitekstene i data/new-zealand/raw/.

Per valg (1935–2023): stemmer og seter per partigruppe for hele landet (fra 1996 partistemmer og valgkretsstemmer,
valgkretsseter og listeseter), valgdeltakelse, og for hver valgkrets vinner, parti, flertall og nummer to (malene
«NZ electorate result …»). For 2017–2023 også partistemmene i prosent per valgkrets.
"""
import html
import json
import pathlib
import re
import unicodedata
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "new-zealand" / "raw"
OUT = ROOT / "land" / "new-zealand" / "data"
AAR = [1935, 1938, 1943, 1946, 1949, 1951, 1954, 1957, 1960, 1963, 1966, 1969, 1972, 1975, 1978, 1981, 1984, 1987, 1990,
       1993, 1996, 1999, 2002, 2005, 2008, 2011, 2014, 2017, 2020, 2023]

# Partigrupper: nøkkel → (navn, kort, farge). Rekkefølgen er rekkefølgen i figurene (venstre til høyre).
PARTIER = {
    "MANA": ("Mana / Internet Mana", "Mana", "#8a1c2b"),
    "MAO": ("Te Pāti Māori (Māori Party)", "Māori", "#a0522d"),
    "GRN": ("De grønne (Green Party; Values Party 1972–1990)", "Grønne", "#3e9b3e"),
    "ALL": ("Alliance (NewLabour, Mana Motuhake m.fl.)", "Alliance", "#2fb7b7"),
    "RAT": ("Rātana", "Rātana", "#d97a2b"),
    "LAB": ("Labour", "Lab", "#d82a20"),
    "PRO": ("Progressive (Jim Anderton)", "Prog", "#9e3c8c"),
    "SC": ("Social Credit / Democrats", "SoCred", "#e9c22e"),
    "TOP": ("The Opportunities Party", "TOP", "#36c3c3"),
    "NZF": ("New Zealand First", "NZF", "#2b2b2b"),
    "UF": ("United Future (United NZ, Future NZ)", "UF", "#8b4fa8"),
    "NZP": ("New Zealand Party (1984)", "NZP", "#b08d57"),
    "NAT": ("National (United–Reform 1935)", "Nat", "#1f5fbf"),
    "ACT": ("ACT New Zealand", "ACT", "#f2b705"),
    "CON": ("Conservative / New Conservative / Christian-partier", "Kons.", "#00a8e0"),
    "CTY": ("Country Party", "Country", "#7b6a3a"),
    "IND": ("Uavhengige", "Uavh.", "#8f8f8f"),
    "OTH": ("Andre partier", "Andre", "#c4c4c4"),
}
# Wikipedia-navn (lenkemål eller malargument) → gruppe. Første treff gjelder.
NAVN = [
    ("internet mana", "MANA"), ("mana movement", "MANA"), ("mana party", "MANA"),
    ("māori party", "MAO"), ("maori party", "MAO"), ("te pāti māori", "MAO"),
    ("green party", "GRN"), ("values party", "GRN"),
    ("alliance", "ALL"), ("newlabour", "ALL"), ("new labour party", "ALL"), ("mana motuhake", "ALL"),
    ("rātana", "RAT"), ("ratana", "RAT"),
    ("progressive", "PRO"), ("jim anderton", "PRO"),
    ("social credit", "SC"), ("democrats for social credit", "SC"), ("new zealand democratic party", "SC"),
    ("opportunities party", "TOP"),
    ("new zealand first", "NZF"), ("nz first", "NZF"),
    ("united future", "UF"), ("future new zealand", "UF"), ("united new zealand", "UF"),
    ("new zealand party", "NZP"),
    ("united–reform", "NAT"), ("united-reform", "NAT"), ("reform party", "NAT"), ("united party (new zealand)", "NAT"),
    ("national party", "NAT"),
    ("act new zealand", "ACT"),
    ("conservative", "CON"), ("christian coalition", "CON"), ("christian heritage", "CON"), ("christian democrat", "CON"),
    ("country party", "CTY"),
    ("labour party", "LAB"),
    ("independent", "IND"),
]
INFOBOKS_NAVN = {"Labour": "LAB", "National": "NAT", "Green": "GRN", "ACT": "ACT", "NZ First": "NZF", "Māori": "MAO"}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def gruppe(navn, aar=None):
    n = navn.lower().replace("_", " ")
    # «Democrat Party (1934)» var et antisosialistisk utbryterparti, ikke Social Credit.
    if "democrat party (1934)" in n:
        return "OTH"
    # Future New Zealand (kristendemokratene) slo seg sammen med United NZ først i 2000.
    if aar and aar < 2000 and "future new zealand" in n:
        return "CON"
    # «Labour» alene er Labour, men «New Labour»/«NewLabour» er Alliance (fanges over).
    return next((g for k, g in NAVN if k in n), "OTH")


def tall(s):
    s = s.replace(",", "").replace("'''", "").strip()
    return int(s) if re.fullmatch(r"\d+", s) else None


def rens(celle):
    """Celletekst uten attributter, referanser og formatering."""
    c = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->", "", celle, flags=re.S)
    # Attributter står før en enkelt «|» utenfor [[…]] og {{…}}.
    dybde, kutt = 0, None
    for i, ch in enumerate(c):
        if c[i:i + 2] in ("[[", "{{"):
            dybde += 1
        elif c[i:i + 2] in ("]]", "}}"):
            dybde -= 1
        elif ch == "|" and dybde == 0:
            kutt = i
    if kutt is not None and re.search(r"(align|style|rowspan|colspan|bgcolor|width|class)\s*=", c[:kutt]):
        c = c[kutt + 1:]
    return c.strip()


def celler(rad):
    ut = []
    for linje in rad.split("\n"):
        linje = linje.strip()
        if not linje.startswith("|") or linje.startswith(("|-", "|}", "|+")):
            continue
        for c in re.split(r"\|\|", linje[1:]):
            ut.append(rens(c))
    return ut


def radparti(rad):
    for mønster in (r"\{\{[Pp]arty name with colou?r\|([^}|]+)", r"\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]", r"\{\{[Pp]arty colou?r cell\|([^}|]+)",
                    r"\{\{[Pp]arty colou?r\|([^}|]+)"):
        for m in re.finditer(mønster, rad):
            navn = m.group(1).strip()
            if navn.lower().startswith(("file:", "image:", "percentage")):
                continue
            return navn
    return None


def klass(c):
    t = c.replace("'''", "").replace("''", "").strip()
    if re.search(r"\{\{(increase|decrease|steady|loss|gain|nochange)", t, re.I) or re.match(r"^[+−–±-]\s*\d", t) or t.lower() in ("new", "–", "—", "-", ""):
        return "chg", None
    if re.fullmatch(r"[\d,]+", t):
        return "int", int(t.replace(",", ""))
    if re.fullmatch(r"\d+\.\d+\s*%?", t):
        return "pct", float(t.rstrip("% "))
    return "txt", None


def partitabell(tekst, aar):
    """Radene i resultattabellen: [(wikinavn, felt)]."""
    blokker = []
    for m in re.finditer(r"(\{\|.*?\n\|\}|\{\{[Ee]lection table.*?\n\|\})", tekst, re.S):
        b = m.group(0)
        n = len(re.findall(r"(?i)party name with colou?r|party colou?r cell|party colou?r\|", b))
        if re.search(r"[Vv]otes", b) and re.search(r"[Ss]eats", b) and n >= 3 and "Opinion" not in b[:400] and "poll" not in b[:400].lower():
            blokker.append((n, b))
    if not blokker:
        raise SystemExit(f"{aar}: fant ingen resultattabell")
    b = max(blokker, key=lambda x: x[0])[1]
    mmp = aar >= 1996
    rader = []
    for rad in re.split(r"\n\|-", b):
        if re.search(r"^\s*!", rad, re.M) and not re.search(r"^\s*\|", rad, re.M):
            continue
        navn = radparti(rad)
        if not navn:
            continue
        cs = [klass(c) for c in celler(rad)]
        seq = [(k, v) for k, v in cs if k in ("int", "pct")]
        f = {}
        if not mmp:
            pi = next((i for i, (k, _) in enumerate(seq) if k == "pct"), None)
            ints_før = [v for k, v in seq[:pi] if k == "int"] if pi is not None else [v for k, v in seq if k == "int"]
            ints_etter = [v for k, v in (seq[pi + 1:] if pi is not None else []) if k == "int"]
            if pi is None:
                # Rad med bare seter (rowspan for stemmene, United i 1935).
                f["seats"] = ints_før[-1] if ints_før else 0
            else:
                f["votes"] = ints_før[-1] if ints_før else None
                f["cand"] = ints_før[-2] if len(ints_før) >= 2 else None
                f["seats"] = ints_etter[0] if ints_etter else 0
        else:
            pis = [i for i, (k, _) in enumerate(seq) if k == "pct"]
            if len(pis) < 2:
                continue
            p1, p2 = pis[0], pis[1]
            f["votes"] = next((v for k, v in reversed(seq[:p1]) if k == "int"), None)
            mellom = [v for k, v in seq[p1 + 1:p2] if k == "int"]
            f["evotes"] = mellom[-1] if mellom else None
            etter = [v for k, v in seq[p2 + 1:] if k == "int"]
            if len(mellom) == 2:  # 2023: listeseter står etter partistemmene
                f["list"] = mellom[0]
                f["elect"], f["seats"] = (etter + [0, 0])[:2]
            else:
                f["list"], f["elect"], f["seats"] = (etter + [0, 0, 0])[:3]
        rader.append((navn, f))
    return rader


def infoboks_deltakelse(tekst):
    """Valgdeltakelse i prosent av registrerte velgere: først fra løpeteksten, ellers fra infoboksen.
    Løpeteksten går foran fordi infoboksen for 1972 er kopiert fra 1969."""
    for mønster in (r"turnout(?:\|[^\]]*\]\])?\s+(?:of|was)\s+(?:only\s+)?(\d\d(?:\.\d+)?)%",
                    r"(\d\d(?:\.\d+)?)%\s+(?:of these people\s+)?turned out"):
        m = re.search(mønster, tekst, re.I)
        if m:
            return float(m.group(1))
    m = re.search(r"\|\s*turnout\s*=[^\n]*?(\d\d\.\d+)\s*%", tekst)
    return float(m.group(1)) if m else None


def lenketekst(s):
    s = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->", "", s or "", flags=re.S)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    return html.unescape(s).replace("'''", "").strip()


def balansert(tekst, start):
    """Malen som begynner ved start («{{»), med nøstede maler."""
    d, i = 0, start
    while i < len(tekst):
        if tekst.startswith("{{", i):
            d += 1
            i += 2
            continue
        if tekst.startswith("}}", i):
            d -= 1
            i += 2
            if d == 0:
                return tekst[start:i]
            continue
        i += 1
    return tekst[start:]


def toppdel(body):
    """Del på «|» utenfor [[…]] og {{…}}."""
    deler, d, cur, i = [], 0, "", 0
    while i < len(body):
        to = body[i:i + 2]
        if to in ("[[", "{{"):
            d += 1
            cur += to
            i += 2
            continue
        if to in ("]]", "}}"):
            d -= 1
            cur += to
            i += 2
            continue
        if body[i] == "|" and d == 0:
            deler.append(cur)
            cur = ""
        else:
            cur += body[i]
        i += 1
    deler.append(cur)
    return deler


def kretsnavn(s):
    navn = lenketekst(s)
    return re.sub(r"\s*\((?:New Zealand|NZ)?[^)]*electorate\)", "", navn).strip()


def er_maori(navn, maori):
    return bool(maori or "maori" in norm(navn) or navn in MAORI_NAVN)


def krets_fra_mal(mal, aar, maori):
    type_ = re.match(r"\{\{NZ electorate result (\w+)", mal).group(1)
    felt = {}
    for d in toppdel(mal[2:-2])[1:]:
        if "=" in d:
            k, v = d.split("=", 1)
            felt[k.strip()] = v.strip()
    navn = kretsnavn(felt.get("electorate", ""))
    vinner = lenketekst(felt.get("winner")) or lenketekst(felt.get("incumbent"))
    vparti = felt.get("winner-party") or felt.get("incumbent-party") or ""
    if type_ == "hold" and not lenketekst(felt.get("winner")) and felt.get("incumbent-party"):
        vparti = felt["incumbent-party"]  # sittende beholdt setet (Te Atatū 2023 har feil «winner-party»)
    if (aar, navn) in KRETS_PARTI:
        vparti = KRETS_PARTI[(aar, navn)]
    maj = re.sub(r"[^\d]", "", lenketekst(felt.get("majority", "")).split("(")[0]) or None
    return {
        "n": navn, "maori": er_maori(navn, maori),
        "w": vinner, "wp": gruppe(vparti, aar), "wpn": lenketekst(vparti),
        "maj": int(maj) if maj else None, "uc": type_ == "uncontested",
        "s": lenketekst(felt.get("second")) or None,
        "sp": gruppe(felt.get("second-party", ""), aar) if felt.get("second-party") else None,
        "inc": gruppe(felt.get("incumbent-party", ""), aar) if felt.get("incumbent-party") else None,
        "chg": type_ == "change",
    }


FARGE = r"\{\{\s*[Pp]arty colou?r\s*\|\s*([^}|]+?)\s*\}\}"
FET = "'" * 3


def krets_fra_rad(rad, aar, maori):
    """Vanlig tabellrad: krets, partifarge, vinner i fet skrift, flertall, partifarge, nummer to."""
    linjer = [l.strip() for l in rad.split("\n") if l.strip().startswith("|") and not l.strip().startswith(("|-", "|}"))]
    if not linjer:
        return None
    navn = kretsnavn(rens(linjer[0][1:]))
    if not navn or not re.search(r"\[\[", linjer[0]):
        return None
    fi = next((i for i, l in enumerate(linjer) if FET in l), None)
    if fi is None:
        return None
    vinner = lenketekst(rens(linjer[fi][1:]))
    før = [m.group(1) for l in linjer[:fi] for m in re.finditer(FARGE, l)]
    etter_l = linjer[fi + 1:]
    etter = [m.group(1) for l in etter_l for m in re.finditer(FARGE, l)]
    if not før:
        return None
    maj = None
    andre = None
    for l in etter_l:
        t = rens(l[1:])
        if maj is None and re.fullmatch(r"[\d,]+", t.replace(FET, "")):
            maj = int(t.replace(",", "").replace(FET, ""))
        elif t and not re.search(FARGE, l) and not re.fullmatch(r"[\d,.%\s]+", t):
            andre = lenketekst(t)
    return {"n": navn, "maori": er_maori(navn, maori), "w": vinner, "wp": gruppe(før[-1], aar), "wpn": før[-1],
            "maj": maj, "uc": False, "s": andre, "sp": gruppe(etter[-1], aar) if etter else None,
            "inc": gruppe(før[0], aar) if len(før) > 1 else None, "chg": None}


def kretser(tekst, aar):
    """Valgkretsresultatene: malene «NZ electorate result …» og vanlige tabellrader."""
    ut = []
    start = tekst.find("{{NZ electorate result start")
    if start < 0:
        return ut
    del_ = tekst[start:]
    del_ = del_[len(balansert(del_, 0)):]
    slutt = re.search(r"\n\|\}", del_)
    del_ = del_[:slutt.start() if slutt else None]
    maori = False
    for rad in re.split(r"\n\|-", del_):
        if re.search(r"M[āa]ori electorates", rad) and "{{NZ electorate result" not in rad:
            maori = True
            continue
        maler = [balansert(rad, m.start()) for m in re.finditer(r"\{\{NZ electorate result (?:hold|change|new|uncontested|gain)\b", rad)]
        if maler:
            ut += [krets_fra_mal(m, aar, maori) for m in maler]
        elif rad.strip():
            k = krets_fra_rad(rad, aar, maori)
            if k:
                ut.append(k)
    return ut


# Rettelser der Wikipedia-malen oppgir feil parti for vinneren.
# Clifton Webb vant Kaipara for National i 1943 (partitabellen teller ham hos National).
KRETS_PARTI = {(1943, "Kaipara"): "New Zealand National Party"}

# Māori-kretser med navn uten «Maori» (fra 1996).
MAORI_NAVN = {"Te Tai Tokerau", "Te Tai Hauāuru", "Te Tai Tonga", "Tāmaki Makaurau", "Ikaroa-Rāwhiti", "Waiariki",
              "Hauraki-Waikato", "Te Puku O Te Whenua", "Te Tai Rawhiti", "Te Tai Hauauru", "Ikaroa-Rawhiti",
              "Tamaki Makaurau", "Te Tai Hauāuru", "Hauraki–Waikato", "Ikaroa-Rāwhiti", "Waikato-Hauraki"}


def partistemmer_per_krets(tekst):
    """«Party vote by electorate»: {kretsnavn: {gruppe: prosent}}."""
    m = re.search(r"==+\s*(Party vote by electorate|By electorate)\s*==+(.*?)\n\|\}", tekst, re.S)
    if not m:
        return {}
    b = m.group(2)
    første = b[b.index("{|"):].split("\n|-")[0]
    grupper = []
    for h in re.findall(r"^!\s*(.*)$", første, re.M):
        if re.search(r"(?i)total", h):
            break
        navn = radparti(h)
        if navn:
            grupper.append(gruppe(navn))
    ut = {}
    for rad in re.split(r"\n\|-", b):
        cs = celler(rad)
        if not cs:
            continue
        navn = lenketekst(re.sub(r"\{\{NZ electorate link\|([^}|]+)[^}]*\}\}", r"\1", cs[0]))
        navn = re.sub(r"\s*\(New Zealand electorate\)", "", navn)
        verdier = [klass(c) for c in cs[1:]]
        pct = [v for k, v in verdier if k in ("pct", "int")]
        if not navn or len(pct) < len(grupper):
            continue
        ut[navn] = {g: p for g, p in zip(grupper, pct)}
    return ut


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    valg, kretsdata, andel_krets = [], {}, {}
    for aar in AAR:
        tekst = (RAW / "wiki_valg" / f"{aar}.txt").read_text()
        res = RAW / "wiki_res" / f"{aar}.txt"
        rtekst = res.read_text() if res.exists() else ""
        kilde = rtekst if "{{#section:Results of" in tekst and rtekst else tekst
        rader = partitabell(kilde, aar)
        votes, seats, evotes, eseats, lseats, kand = Counter(), Counter(), Counter(), Counter(), Counter(), Counter()
        navn_per_gruppe = defaultdict(list)
        for navn, f in rader:
            if re.search(r"(?i)total|valid|informal|turnout|^registered", navn):
                continue
            g = gruppe(navn, aar)
            navn_per_gruppe[g].append(navn)
            votes[g] += f.get("votes") or 0
            seats[g] += f.get("seats") or 0
            if aar >= 1996:
                evotes[g] += f.get("evotes") or 0
                eseats[g] += f.get("elect") or 0
                lseats[g] += f.get("list") or 0
            if f.get("cand"):
                kand[g] += f["cand"]
        kk = kretser(tekst if "NZ electorate result start" in tekst else rtekst, aar)
        kretsdata[str(aar)] = kk
        if aar >= 2017 and rtekst:
            andel_krets[str(aar)] = partistemmer_per_krets(rtekst)
        e = {
            "id": str(aar), "year": aar, "system": "MMP" if aar >= 1996 else "FPP",
            "seatsTotal": sum(seats.values()), "votes": {k: v for k, v in votes.most_common() if v},
            "seats": {k: v for k, v in seats.most_common() if v}, "turnout": infoboks_deltakelse(tekst),
            "electorates": len(kk), "maoriElectorates": sum(1 for k in kk if k["maori"]),
        }
        if aar >= 1996:
            e["evotes"] = {k: v for k, v in evotes.most_common() if v}
            e["eseats"] = {k: v for k, v in eseats.most_common() if v}
            e["lseats"] = {k: v for k, v in lseats.most_common() if v}
        valg.append(e)
        fra_krets = Counter(k["wp"] for k in kk)
        print(f"{aar}: {e['seatsTotal']} seter, {len(kk)} kretser ({e['maoriElectorates']} Māori) · " + ", ".join(f"{g} {n}" for g, n in seats.most_common()) +
              (f" · kretsvinnere {dict(fra_krets.most_common())}" if aar < 1996 else f" · kretsseter {dict(eseats.most_common())}"))
        andre = {g: n for g, n in navn_per_gruppe.items() if g == "OTH"}
        if andre:
            print("   andre:", andre["OTH"][:12])
    brukt = set()
    for e in valg:
        brukt |= set(e["votes"]) | set(e["seats"])
    order = [k for k in PARTIER if k in brukt]
    data = {
        "parties": {k: {"name": PARTIER[k][0], "short": PARTIER[k][1], "color": PARTIER[k][2]} for k in order},
        "order": order, "elections": valg, "electorates": kretsdata, "partyVoteByElectorate": andel_krets,
    }
    (OUT / "new-zealand.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev land/new-zealand/data/new-zealand.json ({(OUT / 'new-zealand.json').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
