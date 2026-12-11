#!/usr/bin/env python3
"""Bygger land/irland/data/irland.json fra rådataene i data/irland/raw/.

* Valgkretser og kandidater 1923–2024 (31 valg): ElectionsIreland.org, én side per valgkrets med førstepreferanser,
  parti, status og kjønn for hver kandidat. Landstallene er summen av kretsene. Kretser der kandidatene ble valgt
  uten motkandidater (unopposed) har ingen stemmer.
* Ceann Comhairle (formannen) gjenvelges automatisk fra 1927 (juni). Setet regnes til partiet formannen kom fra.
* Overføringene 2016–2024: Wikipedia, malene «STV Election box candidate2» med stemmetallet etter hver telling.

Kjør: python3 scripts/irland/bygg_data.py
"""
import html
import json
import pathlib
import re
import unicodedata
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "irland" / "raw"
OUT = ROOT / "land" / "irland" / "data"

# ElectionsIreland-nummeret på Dáil → valgets id og etikett.
VALG = {
    4: ("1923", "1923"), 5: ("1927a", "1927 (juni)"), 6: ("1927b", "1927 (sep.)"), 7: ("1932", "1932"), 8: ("1933", "1933"),
    9: ("1937", "1937"), 10: ("1938", "1938"), 11: ("1943", "1943"), 12: ("1944", "1944"), 13: ("1948", "1948"),
    14: ("1951", "1951"), 15: ("1954", "1954"), 16: ("1957", "1957"), 17: ("1961", "1961"), 18: ("1965", "1965"),
    19: ("1969", "1969"), 20: ("1973", "1973"), 21: ("1977", "1977"), 22: ("1981", "1981"), 23: ("1982a", "1982 (feb.)"),
    24: ("1982b", "1982 (nov.)"), 25: ("1987", "1987"), 26: ("1989", "1989"), 27: ("1992", "1992"), 28: ("1997", "1997"),
    29: ("2002", "2002"), 30: ("2007", "2007"), 31: ("2011", "2011"), 32: ("2016", "2016"), 33: ("2020", "2020"),
    34: ("2024", "2024"),
}
MND = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August",
                                    "September", "October", "November", "December"], 1)}

# Partigruppene. Nøkkel → (navn, kort, farge). Rekkefølgen er rekkefølgen i figurene.
PARTIER = {
    "SF": ("Sinn Féin (anti-traktat-republikanerne 1923–27)", "SF", "#1f6b52"),
    "PBP": ("People Before Profit–Solidarity (Socialist Party, AAA)", "PBP–S", "#8e1b2c"),
    "WP": ("Workers' Party (Sinn Féin the Workers' Party)", "WP", "#e0614f"),
    "DL": ("Democratic Left", "DL", "#f0a04b"),
    "LAB": ("Labour", "Lab", "#d6302f"),
    "SD": ("Social Democrats", "SD", "#7b3294"),
    "GRN": ("De grønne (Green Party)", "Grønne", "#8cbf3f"),
    "CNP": ("Clann na Poblachta", "CnP", "#5e7fa3"),
    "FF": ("Fianna Fáil", "FF", "#58a65c"),
    "NL": ("National League", "NL", "#8d6cb5"),
    "BND": ("Bondepartiene (Farmers' Party, National Centre Party, Clann na Talmhan)", "Bønder", "#b08d57"),
    "FG": ("Fine Gael (Cumann na nGaedheal til 1933)", "FG", "#2f6fd1"),
    "PD": ("Progressive Democrats", "PD", "#3b3fb6"),
    "AON": ("Aontú", "Aontú", "#6b7d2b"),
    "II": ("Independent Ireland", "II", "#e48a1f"),
    "IND": ("Uavhengige", "Uavh.", "#8f8f8f"),
    "OTH": ("Andre partier", "Andre", "#c4c4c4"),
}
# ElectionsIreland-koder → gruppe. Koder som ikke står her, går til OTH.
KODER = {
    "FF": "FF", "FG": "FG", "CG": "FG", "LB": "LAB", "Lab": "LAB", "SF": "SF", "R": "SF", "F": "BND", "NCP": "BND", "CnT": "BND", "CT": "BND",
    "NL": "NL", "CnP": "CNP", "CP": "CNP", "PD": "PD", "GP": "GRN", "GR": "GRN", "Grn": "GRN", "WP": "WP", "SFWP": "WP", "DL": "DL",
    "IND": "IND", "NLB": "LAB", "GA": "GRN", "II2": "II", "ULA": "PBP", "SWP": "PBP",
    # «Non party/…»: lister av uavhengige uten registrert parti.
    "IA": "IND", "CPPC": "IND", "FN": "IND", "FRR": "IND", "IHA": "IND", "NV": "IND", "IL": "IND", "SKIA": "IND", "SD": "SD", "AON": "AON", "Aon": "AON", "II": "II", "SP": "PBP", "PBP": "PBP", "AAA": "PBP", "PBPS": "PBP", "SPBP": "PBP",
    "AAAPBP": "PBP", "Sol": "PBP", "Ind": "IND", "ILB": "IND", "IF": "IND", "IR": "IND", "INDR": "IND",
}
STATUS = ("Made Quota", "Not Elected", "Elected", "Eliminated", "Lost Deposit", "Unopposed", "Withdrew")
num = lambda s: int(s.replace(",", "")) if s else None


def text(s):
    s = re.sub(r"<script.*?</script>|<style.*?</style>", " ", s, flags=re.S)
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s))).strip()


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def parse_ei(raw):
    """Én resultatside: kretsens nøkkeltall og kandidatene i hovedtabellen."""
    s = raw.decode("utf-8", "replace")
    t = text(s)
    g = lambda p: (m.group(1) if (m := re.search(p, t)) else None)
    title = re.search(r"<title>[^<]*?- (.*?)(?: First Preference Votes| Count Details| Candidates)?\s*</title>", s, re.S) or \
        re.search(r"General Election\s*:\s*\d{1,2} \w+ \d{4}\s+(.*?)\s+X \(Twitter\)", text(s))
    rec = {
        "navn": html.unescape(title.group(1)).strip(),
        "dato": g(r"General Election\s*:\s*(\d{1,2} \w+ \d{4})"),
        "seter": num(g(r"(\d+) Seats?\b")),
        "tellinger": num(g(r"(\d+) Counts?\b")),
        "velgere": num(g(r"Electorate: ([\d,]+)")),
        "kvote": num(g(r"Quota: ([\d,]+)")),
        "gyldige": num(g(r"Total valid ([\d,]+)")),
        "ugyldige": num(g(r"Spoilt votes ([\d,]+)")),
        "avgitt": num(g(r"Total poll ([\d,]+)")),
        "c": [],
    }
    for row in re.findall(r"<tr>(.*?)</tr>", s, re.S):
        m = re.search(r'candidate\.cfm\?ID=\s*(\d+)\s*">\s*(.*?)\s*</a>', row, re.S)
        if not m or "party.cfm" not in row:
            continue  # suppleringsvalgene under hovedtabellen har ingen partilenke
        cells = [text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        rt = " ".join(cells)
        pm = re.search(r'party=([^"&\s]+)\s*"', row)
        parti = pm.group(1) if pm else None
        # Kolonnene: [*], navn, …, førstepreferanser, …, status, …, setenummer, kjønn.
        stemmer = next((num(c) for c in cells[2:] if re.fullmatch(r"[\d,]+", c)), None)
        auto = "Returned automatically" in rt or parti == "CC"
        status = "CC" if auto else next((x for x in STATUS if re.search(r"\b" + x + r"\b", rt)), "")
        sete = cells[-2] if len(cells) >= 2 and re.fullmatch(r"\d+", cells[-2]) else None
        rec["c"].append({
            "navn": text(m.group(2)), "parti": parti, "stemmer": None if (auto or "Unopposed" in rt) else stemmer, "status": status,
            "valgt": status in ("Made Quota", "Elected", "CC") or (bool(sete) and status not in ("Not Elected", "Eliminated", "Lost Deposit", "Withdrew")),
            "kvinne": "\u2640" in rt, "sittende": cells[0].strip() == "*",
        })
    return rec


# Ceann Comhairle: partiet formannen kom fra (gjenvalgt automatisk uten stemmer).
CC_PARTI = {"Michael Hayes": "FG", "Frank Fahy": "FF", "Patrick Hogan": "LAB", "Cormac Breslin": "FF", "Seán Treacy": "LAB",
            "Sean Treacy": "LAB", "Joseph Brennan": "FF", "Pádraig Faulkner": "FF", "John O'Connell": "IND", "Tom Fitzpatrick": "FG",
            "Séamus Pattison": "LAB", "Seamus Pattison": "LAB", "Rory O'Hanlon": "FF", "John O'Donoghue": "FF", "Seán Barrett": "FG",
            "Sean Barrett": "FG", "Seán Ó Fearghaíl": "FF", "Sean O Fearghail": "FF", "Séamus Kirk": "FF", "Seamus Kirk": "FF"}
# Seán Treacy forlot Labour i 1985 og ble gjenvalgt som uavhengig formann i 1987–1992.
# Kretser der ElectionsIreland mangler kandidater (førstepreferansene summerer til langt under de gyldige stemmene).
WIKI_KRETSER = {("2020", "Meath East"), ("2024", "Cork North Central")}
# Kjønn som er feil hos ElectionsIreland.
MENN = {("2024", "michaelmurphy")}
# Kvinner blant kandidatene i kretsene som bygges fra Wikipedia (der kjønn ikke står).
KVINNER_WIKI = {"beverleycooperflynn", "beverleyflynn"}
CC_UNNTAK = {("1987", "Seán Treacy"): "IND", ("1989", "Seán Treacy"): "IND", ("1992", "Seán Treacy"): "IND"}


def gruppe(kode, navn, vid):
    if kode == "CC":
        navn = re.sub(r"^(Dr|Prof|Professor)\s+", "", navn)
        navn = re.sub(r"\s+[A-Z]\.?(?=\s)", "", navn)  # mellomnavnsinitialer: «Tom J Fitzpatrick»
        k = next((v for (y, n), v in CC_UNNTAK.items() if y == vid and norm(n) == norm(navn)), None) or CC_PARTI.get(navn) or next((v for n, v in CC_PARTI.items() if norm(n) == norm(navn)), None)
        if not k:
            raise SystemExit(f"Ukjent Ceann Comhairle {navn} ({vid})")
        return k
    if kode == "CP" and int(vid[:4]) > 1970:
        return "OTH"  # «CP» i 2024 er et nytt småparti, ikke Clann na Poblachta
    if kode == "SF" and vid in ("1973", "1977", "1981"):
        # Provisional Sinn Féin stilte ikke til Dáil-valg 1973–1981; EI bruker «SF» om Official Sinn Féin / SFWP.
        return "WP"
    return KODER.get(kode, "OTH")


# ---------------- Wikipedia: tellingene ----------------
WIKI_PARTI = [
    ("national progressive", "OTH"), ("socialist labour", "OTH"), ("democratic socialist", "OTH"), ("workers' party", "WP"),
    ("cumann na ngaedheal", "FG"), ("farmers", "BND"), ("centre party", "BND"), ("clann na talmhan", "BND"), ("national league", "NL"),
    ("clann na poblachta", "CNP"), ("progressive democrats", "PD"), ("democratic left", "DL"),
    ("fianna", "FF"), ("fine gael", "FG"), ("sinn f", "SF"), ("labour", "LAB"), ("social democrats", "SD"), ("green", "GRN"),
    ("people before profit", "PBP"), ("solidarity", "PBP"), ("anti-austerity", "PBP"), ("socialist party", "PBP"), ("aont", "AON"),
    ("independent ireland", "II"), ("independent", "IND"), ("workers' party", "WP"),
]


def wiki_parti(p):
    p = p.lower()
    return next((g for k, g in WIKI_PARTI if k in p), "OTH")


def wiki_num(s):
    s = re.sub(r"<ref.*?(/>|</ref>)|\{\{efn.*?\}\}|'''|''", "", s or "").replace("&nbsp;", "").strip()
    m = re.match(r"([\d,]+)", s)
    return int(m.group(1).replace(",", "")) if m else None


def tpl_params(body):
    out = {}
    for m in re.finditer(r"\|\s*([a-z0-9_]+)\s*=\s*(.*?)(?=\n\s*\||\n?\}\}$|\Z)", body, re.S):
        out[m.group(1)] = m.group(2).strip()
    return out


WIKI_SEKSJON = {"1927a": "June 1927", "1927b": "September 1927", "1982a": "February 1982", "1982b": "November 1982"}


def wiki_bokser(tekst, vid):
    """Stemmeboksene for valget `vid` i én valgkretsartikkel."""
    aar = WIKI_SEKSJON.get(vid, vid)
    m = re.search(r"===\s*" + aar + r" general election\s*===(.*?)(?=\n==[^=]|\n===[^=])", tekst, re.S)
    if not m:
        return None
    sek = m.group(1)
    kand = []
    for c in re.finditer(r"\{\{STV Election box candidate2(.*?)\n\}\}", sek, re.S):
        p = tpl_params(c.group(1))
        navn = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", p.get("candidate", ""))
        navn = re.sub(r"\{\{.*?\}\}|<ref.*?(/>|</ref>)|'''", "", navn).strip()
        counts = [wiki_num(p.get(f"count{i}")) for i in range(1, 40) if f"count{i}" in p]
        valgt = "'''" in p.get("candidate", "")
        kand.append({"navn": navn, "g": wiki_parti(p.get("party", "")), "c": counts, "valgt": valgt})
    slutt = re.search(r"\{\{STV Election box end2(.*?)\}\}", sek, re.S)
    ep = tpl_params(slutt.group(1)) if slutt else {}
    return {"kand": kand, "kvote": wiki_num(ep.get("quota")), "velgere": wiki_num(ep.get("electorate")),
            "gyldige": wiki_num(ep.get("valid")), "ugyldige": wiki_num(ep.get("spoilt"))} if kand else None


def wiki_deltakelse(nr):
    """Valgdeltakelsen i infoboksen til Wikipedia-artikkelen om valget (brukes når manntallet mangler)."""
    f = RAW / "wiki_valg" / f"{nr:02d}.txt"
    m = f.exists() and re.search(r"\|\s*turnout\s*=\s*([\d.]+)\s*%", f.read_text())
    return float(m.group(1)) if m else None


def dail_tder(nr):
    """TD-ene ved valget etter artikkelen om Dáilen: {(krets, navn): gruppe} og {(krets, etternavn): [gruppe, ...]}."""
    f = RAW / "wiki_dail" / f"{nr:02d}.txt"
    hel, etter = {}, defaultdict(list)
    if not f.exists():
        return hel, etter
    for blokk in re.findall(r"\{\{Dáil constituency(.*?)\n\}\}", f.read_text(), re.S):
        felt = dict(re.findall(r"\|\s*(\w+)\s*=\s*([^\n]*)", blokk))
        krets = norm(re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", felt.get("name", "")))
        for k, v in felt.items():
            m = re.fullmatch(r"td(\d+)", k)
            if not m or not felt.get(f"party{m.group(1)}"):
                continue
            navn = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", v).strip()
            parti = felt[f"party{m.group(1)}"].strip()
            # «Independent Fianna Fáil» o.l. er ikke partiet selv.
            g = "IND" if parti.lower().startswith("independent") and "ireland" not in parti.lower() else wiki_parti(parti)
            hel[(krets, norm(navn))] = g
            etter[(krets, norm(navn.split()[-1]))].append(g)
    return hel, etter


def overforinger(boks):
    """Overføringene i én krets: [(kildegruppe, partifelle igjen?, {mottakergruppe: stemmer}, ikke overførbare)]."""
    K = boks["kand"]
    q = boks["kvote"]
    n = max(len(c["c"]) for c in K)
    steg = []
    for k in range(n - 1):
        ut = {}
        for i, c in enumerate(K):
            a = c["c"][k] if k < len(c["c"]) else None
            b = c["c"][k + 1] if k + 1 < len(c["c"]) else None
            if a is None:
                continue
            if b is None:
                # Utslått: hele bunken overføres. Valgt med overskudd: overskuddet over kvoten overføres.
                o = (a - q if q and a > q else 0) if c["valgt"] and q and a >= q else a
            else:
                o = a - b if b < a else 0
            if o > 0:
                ut[i] = o
        inn = {}
        for i, c in enumerate(K):
            a = c["c"][k] if k < len(c["c"]) else None
            b = c["c"][k + 1] if k + 1 < len(c["c"]) else None
            if a is not None and b is not None and b > a:
                inn[i] = b - a
        if not ut or not inn:
            continue
        kilder = {K[i]["g"] for i in ut}
        if len(kilder) != 1:
            continue  # flere partier slått ut samtidig: kan ikke fordeles
        S = kilder.pop()
        O, G = sum(ut.values()), sum(inn.values())
        if G > O * 1.02 + 5:
            continue  # tallene henger ikke sammen
        # Er det en partifelle igjen i tellingen (som ikke selv er kilde og fortsatt er med)?
        felle = S not in ("IND", "OTH") and any(K[i]["g"] == S and i not in ut and k + 1 < len(K[i]["c"]) and K[i]["c"][k + 1] is not None for i in range(len(K)))
        mott = defaultdict(int)
        for i, v in inn.items():
            mott[K[i]["g"]] += v
        steg.append((S, felle, dict(mott), max(0, O - G)))
    return steg


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    elections, cons_all, koder_ukjent = [], {}, Counter()
    for nr, (vid, label) in VALG.items():
        d = RAW / "ei" / f"{nr:02d}"
        kretser = {}
        dato = None
        tder, rettet = dail_tder(nr), Counter()
        indeksnavn = dict((c, html.unescape(n)) for c, n in re.findall(r'cons=(\d+)"[^>]*>([^<]+)</a>', (d / "index.html").read_text(errors="replace")))
        for f in sorted(d.glob("[0-9]*.html"), key=lambda p: int(p.stem)):
            raw = f.read_bytes()
            r = None if b"Missing Page" in raw[:2000] else parse_ei(raw)
            if r is None or (r["seter"] > sum(c["valgt"] for c in r["c"]) and len(r["c"]) <= r["seter"]) or (vid, r["navn"]) in WIKI_KRETSER:
                # Siden mangler eller er ufullstendig hos ElectionsIreland (Galway 1927–32, Mayo 1997 og 2002, se WIKI_KRETSER):
                # bruk stemmeboksen i Wikipedia-artikkelen om kretsen.
                navn = indeksnavn.get(f.stem) or r["navn"]
                fil = next(p for p in (RAW / "wiki").glob("*.txt") if norm(p.stem) == norm(navn))
                boks = wiki_bokser(fil.read_text(), vid)
                ei = {norm(c["navn"]): c for c in (r["c"] if r else [])}
                r = {"navn": navn, "dato": r and r["dato"], "seter": sum(c["valgt"] for c in boks["kand"]), "tellinger": max(len(c["c"]) for c in boks["kand"]),
                     "velgere": boks["velgere"], "kvote": boks["kvote"], "gyldige": boks["gyldige"], "ugyldige": boks["ugyldige"],
                     "c": [{"navn": c["navn"], "parti": None, "g": c["g"], "stemmer": c["c"][0], "valgt": c["valgt"],
                            "kvinne": norm(c["navn"]) in KVINNER_WIKI or ei.get(norm(c["navn"]), {}).get("kvinne", False),
                            "sittende": ei.get(norm(c["navn"]), {}).get("sittende", False)} for c in boks["kand"]]}
                print(f"  {vid} {navn}: fra Wikipedia ({r['seter']} seter, {len(r['c'])} kandidater)")
            dato = dato or r["dato"]
            cands = []
            for c in r["c"]:
                g = c.get("g") or gruppe(c["parti"], c["navn"], vid)
                # Uavhengige bønder («IF») telles ofte feilaktig med Clann na Talmhan (Manning 1972); de forblir uavhengige.
                # Thomas O'Hara (Mayo North 1951 og 1954) står som FG hos ElectionsIreland, men ble valgt for Clann na Talmhan.
                if c["valgt"] and (g in ("IND", "OTH") or (g == "FG" and int(vid[:4]) in range(1943, 1958))) and c["parti"] not in ("CC", "IF"):
                    # ElectionsIreland fører en del partifolk som uavhengige (Clann na Talmhan 1943–54, National Labour 1944–48,
                    # National League 1927); partiet i Dáil-artikkelen avgjør.
                    kn = norm(r["navn"])
                    w = tder[0].get((kn, norm(re.sub(r"^(Dr|Prof)\s+", "", c["navn"]))))
                    if w is None and len(tder[1].get((kn, norm(c["navn"].split()[-1])), [])) == 1:
                        w = tder[1][(kn, norm(c["navn"].split()[-1]))][0]
                    if w and w not in ("IND", "OTH") and w != g and (g != "FG" or w == "BND"):
                        rettet[f"{g}→{w}"] += 1
                        g = w
                if g == "OTH":
                    koder_ukjent[c["parti"]] += 1
                kvinne = c["kvinne"] and (vid, norm(c["navn"])) not in MENN
                cands.append([c["navn"], g, c["stemmer"], int(c["valgt"]), int(kvinne) + 2 * int(c["sittende"]), c["parti"] or ""])
            cands.sort(key=lambda c: (-(c[2] or 0), -c[3]))
            valgte = sum(c[3] for c in cands)
            stemmer0 = sum(c[2] or 0 for c in cands)
            if r["seter"] != valgte:
                # Dublin County i juni 1927 står med 0 seter og Wexford i 1981 med 4; antall valgte avgjør, og kvoten regnes på nytt.
                print(f"  merk: {vid} {r['navn']}: {r['seter']} seter i sidehodet, {valgte} valgt")
                r["seter"] = valgte
                r["kvote"] = None
            konkurrert = r["seter"] - sum(1 for c in cands if c[2] is None and c[3])  # formannen er gjenvalgt uten stemmer
            if stemmer0 and konkurrert and (not r["kvote"] or r["kvote"] > stemmer0 / 2):
                r["kvote"] = stemmer0 // (konkurrert + 1) + 1  # kvoten mangler eller er feil: Droop-kvoten
            # Formannen er med i kretsens seter, men stiller ikke til valg.
            if valgte != r["seter"]:
                raise SystemExit(f"{vid} {r['navn']}: {valgte} valgt, {r['seter']} seter")
            stemmer = sum(c[2] or 0 for c in cands)
            if r["gyldige"] and r["gyldige"] != stemmer:
                print(f"  merk: {vid} {r['navn']}: gyldige {r['gyldige']} ≠ sum {stemmer}")
            kretser[f.stem] = {"n": r["navn"], "m": r["seter"], "el": r["velgere"], "v": stemmer or None,
                               "sp": r["ugyldige"], "q": r["kvote"], "t": r["tellinger"], "c": cands}
        dd, mm, yy = dato.split()
        votes, seats = Counter(), Counter()
        kand = Counter()
        kv = Counter()
        bestridt_el = bestridt_v = bestridt_sp = 0
        for k in kretser.values():
            for c in k["c"]:
                if c[2]:
                    votes[c[1]] += c[2]
                seats[c[1]] += c[3]
                if c[5] != "CC":
                    kand["n"] += 1
                    kv["kand"] += c[4] & 1
                kv["valgt"] += (c[4] & 1) * c[3]
            if k["v"]:
                bestridt_el += k["el"] or 0
                bestridt_v += k["v"]
                bestridt_sp += k["sp"] or 0
        sp_kjent = all(k["sp"] is not None for k in kretser.values() if k["v"])
        # ElectionsIreland mangler manntallet for mange kretser før 1990-tallet; da oppgis ingen valgdeltakelse.
        el_kjent = all(k["el"] for k in kretser.values() if k["v"])
        elections.append({
            "id": vid, "year": int(vid[:4]), "label": label, "date": f"{yy}-{MND[mm]:02d}-{int(dd):02d}",
            "seatsTotal": sum(k["m"] for k in kretser.values()), "cons": len(kretser),
            "uncontested": sum(k["m"] for k in kretser.values() if not k["v"]),
            "electorate": bestridt_el if el_kjent else None, "valid": bestridt_v, "spoilt": bestridt_sp if sp_kjent else None,
            "turnout": round(100 * (bestridt_v + (bestridt_sp if sp_kjent else 0)) / bestridt_el, 2) if el_kjent and bestridt_el else wiki_deltakelse(nr),
            "turnoutSource": "ElectionsIreland" if el_kjent else "Wikipedia",
            "candidates": kand["n"], "womenCand": kv["kand"], "womenTD": kv["valgt"],
            "votes": dict(votes.most_common()), "seats": dict(seats.most_common()),
        })
        cons_all[vid] = kretser
        if rettet:
            print(f"  {label}: partiet rettet etter Dáil-artikkelen for {dict(rettet)}")
        print(f"{label}: {elections[-1]['seatsTotal']} seter i {len(kretser)} kretser, {kand['n']} kandidater; " + ", ".join(f"{g} {n}" for g, n in seats.most_common()))
    if koder_ukjent:
        print("Koder til «andre»:", dict(koder_ukjent.most_common()))

    # Overføringene fra Wikipedia, for valgene 2016–2024.
    transfers = {}
    wiki = {norm(p.stem): p.read_text() for p in (RAW / "wiki").glob("*.txt")}
    for vid in ("2016", "2020", "2024"):
        T = {"alle": defaultdict(Counter), "uten": defaultdict(Counter)}
        dekket, steg_n, avvik = [], 0, []
        for cid, k in cons_all[vid].items():
            tekst = wiki.get(norm(k["n"]))
            if tekst is None:
                continue
            boks = wiki_bokser(tekst, vid)
            if not boks:
                continue
            forste = sum(c["c"][0] or 0 for c in boks["kand"] if c["c"])
            if abs(forste - (k["v"] or 0)) > 3:
                avvik.append(f"{k['n']} ({forste} mot {k['v']})")
                continue
            boks["kvote"] = boks["kvote"] or k["q"]
            dekket.append(cid)
            for S, felle, mott, nt in overforinger(boks):
                steg_n += 1
                for key in ("alle",) + (() if felle else ("uten",)):
                    for g, v in mott.items():
                        T[key][S][g] += v
                    T[key][S]["NT"] += nt
        if avvik:
            print(f"  {vid}: Wikipedia avviker fra førstepreferansene i {', '.join(avvik)}")
        transfers[vid] = {"cons": dekket, "steps": steg_n,
                          **{key: {s: dict(c) for s, c in T[key].items()} for key in T}}
        print(f"Overføringer {vid}: {len(dekket)} av {len(cons_all[vid])} kretser, {steg_n} overføringer")

    brukt = set()
    for e in elections:
        brukt |= set(e["votes"]) | set(e["seats"])
    data = {
        "parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in PARTIER.items() if k in brukt},
        "order": [k for k in PARTIER if k in brukt],
        "elections": elections,
        "cons": cons_all,
        "transfers": transfers,
    }
    p = OUT / "irland.json"
    p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev {p.relative_to(ROOT)} ({p.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
