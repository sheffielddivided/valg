#!/usr/bin/env python3
"""Bygger land/italia/data/*.json fra rådataene i data/italia/raw (se hent_data.py).

Stemmer: innenriksdepartementets historiske arkiv (Eligendo), listestemmer per kommune for alle valg
til Deputertkammeret 1948–2022 (for 1994–2001 forholdstallsdelen). Valle d'Aosta (eget enmannsdistrikt)
og utenlandskretsen (fra 2006) er ikke med i stemmetallene.
Mandater: ParlGov (parlgov.org, CC BY-SA), per parti og valg, hele kammeret.

Partiene samles i familier både i Eligendo (listenavn) og ParlGov (partikode). Koalisjonene 1994–2022
er satt opp for hånd fra listenavn og partikoder.

Utdata:
  land/italia/data/italia.json     nasjonale tall, regioner, koalisjoner og lister per valg
  land/italia/data/provinser.json  stemmer per provins 2013, 2018 og 2022
"""
import collections
import csv
import io
import json
import pathlib
import re
import unicodedata
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "italia" / "raw"
OUT = ROOT / "land" / "italia" / "data"

DATES = ["19480418", "19530607", "19580525", "19630428", "19680519", "19720507", "19760620", "19790603", "19830626", "19870614",
         "19920405", "19940327", "19960421", "20010513", "20060409", "20080413", "20130224", "20180304", "20220925"]

PARTIES = {
    "COM": {"name": "Kommunister og radikal venstre (PCI, PSIUP, Rifondazione, SEL, AVS)", "short": "Venstre", "color": "#b5121b"},
    "SOC": {"name": "Sosialister og sosialdemokrater (PSI, PSDI)", "short": "PSI/PSDI", "color": "#e8505b"},
    "PD": {"name": "Sentrum-venstre (PDS/DS, Ulivo, Margherita, PD, IdV)", "short": "PDS/PD", "color": "#f08a24"},
    "GRN": {"name": "De grønne (Verdi)", "short": "Verdi", "color": "#4caf50"},
    "LIB": {"name": "Liberale, republikanere og radikale (PLI, PRI, Radicali, +Europa, Azione–IV)", "short": "Liberale", "color": "#2fb5c8"},
    "CEN": {"name": "Kristeligdemokrater og sentrum (DC, PPI, UDC, Scelta civica)", "short": "DC/sentrum", "color": "#9bbbe0"},
    "M5S": {"name": "Femstjernersbevegelsen (M5S)", "short": "M5S", "color": "#f2c200"},
    "FI": {"name": "Forza Italia / Popolo della Libertà", "short": "FI/PdL", "color": "#1f61b8"},
    "LEGA": {"name": "Lega (Nord)", "short": "Lega", "color": "#1e8a3a"},
    "DX": {"name": "Ytre høyre og nasjonalkonservative (MSI, AN, FdI, monarkister)", "short": "MSI/AN/FdI", "color": "#14244a"},
    "REG": {"name": "Regionale partier (SVP, Union Valdôtaine, PSd'Az, MpA)", "short": "Regionale", "color": "#8e6bb0"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#a6a6a6"},
}
ORDER = ["COM", "SOC", "GRN", "PD", "LIB", "CEN", "M5S", "REG", "OTH", "FI", "LEGA", "DX"]

# ---------------------------------------------------------------- partifamilier

LIST_RULES = [
    (r"FR\.?DEMOCR|^PCI$|PSIUP|DEM\.?PROL|^DP$|MANIFESTO|PDUP|NUOVA SIN|RIFONDAZIONE|COMUNISTI ITALIANI|ARCOBALENO|SINISTRA ECOLOGIA|"
     r"RIVOLUZIONE CIVILE|LIBERI E UGUALI|POTERE AL POPOLO|ALLEANZA VERDI E SINISTRA|UNIONE POPOLARE|PARTITO COMUNISTA|"
     r"SINISTRA CRITICA|PC\(MARX|LOTTA CONTINUA|COMUNISTA", "COM"),
    (r"^PSI$|^PSDI$|^PSU$|UNITA' SOCIALISTA|SOCIALDEMOCRAZIA|UN\.SOCIAL|^SOCIALISTA$|I SOCIALISTI|PARTITO SOCIALISTA|ROSA NEL PUGNO|NUOVO PSI", "SOC"),
    (r"^PDS$|DEMOCRATICI SINISTRA|L'ULIVO|LA MARGHERITA|PARTITO DEMOCRATICO|ITALIA DEI VALORI|LISTA DI PIETRO|RINNOVAMENTO|ALLEANZA DEMOCRATICA|"
     r"LA RETE|POP-SVP-PRI-UD-PRODI|CENTRO DEMOCRATICO|IMPEGNO CIVICO|CIVICA POPOLARE|IL GIRASOLE|ITALIA EUROPA INSIEME|UNITA'POPOLARE", "PD"),
    (r"VERDI|LISTA VERDE|SOLE CHE RIDE", "GRN"),
    (r"^PLI$|P\.LIBERALE|^PRI$|PRI-P\.RAD|P\.RAD|PANNELLA|LISTA REFERENDUM|\+EUROPA|AZIONE - ITALIA VIVA|FARE PER FERMARE|COMUNITA'|"
     r"FUTURO E LIBERTA'|ALL\.DEMOC\.NAZ|BLOCCO NAZIONALE", "LIB"),
    (r"^DC$|P\.POPOLARE ITALIANO|PATTO SEGNI|CCD|CDU|UNIONE DI CENTRO|U\.D\.EUR|DEMOCRAZIA EUROPEA|SCELTA CIVICA|NOI CON L'ITALIA|"
     r"NOI MODERATI|PER IL BENE COMUNE|DEM\.CRIST|CRISTIANO SOCIALE|POPOLO DELLA FAMIGLIA", "CEN"),
    (r"MOVIMENTO 5 STELLE", "M5S"),
    (r"FORZA ITALIA|POPOLO DELLA LIBERTA", "FI"),
    (r"LEGA|LIGA", "LEGA"),
    (r"^MSI|ALLEANZA NAZIONALE|FRATELLI D'ITALIA|MONARCH|PDIUM|P\.NAZ\.MON|BLOCCO NAZIONALE|FIAMMA|LA DESTRA|MOV\.SOC|FORZA NUOVA|CASAPOUND|"
     r"ALTERNATIVA SOCIALE|ITALIA AGLI ITALIANI|DN-CD|MOV\.NAZ\.DEM", "DX"),
    (r"SVP|PPST|PS D'AZ|UNION VALD|MOVIMENTO PER L'AUTONOMIA|GRANDE SUD|LISTA PER TRIESTE|FEDERALISMO|SUD CHIAMA NORD|MOVIM\.AUT\.REG|PROGETTO NORDEST|"
     r"AUTONOMIE|VALLEE D'AOSTE", "REG"),
]


def fam_list(name):
    n = name.strip().upper()
    if "LEGA AZIONE MERIDIONALE" in n:
        return "REG"
    for pat, f in LIST_RULES:
        if re.search(pat, n):
            return f
    return "OTH"


PG_FAM = {
    "PCI": "COM", "PSIUP": "COM", "DP": "COM", "PdUP": "COM", "PRC": "COM", "PdCI": "COM", "S": "COM", "P|SDI": "COM",
    "PSI": "SOC", "PSDI": "SOC", "NPSI": "SOC",
    "DS": "PD", "PD": "PD", "DL-M": "PD", "PpP": "PD", "CeS": "PD", "LUP": "PD", "IdV": "PD", "Rete": "PD", "DINI-RI": "PD", "AD": "PD", "CD": "PD",
    "FdLV": "GRN", "FdV": "GRN",
    "PLI": "LIB", "PRI": "LIB", "R": "LIB", "PLD": "LIB", "+EU": "LIB", "IV": "LIB",
    "DC": "CEN", "PPI": "CEN", "CCD": "CEN", "CCD+CDU": "CEN", "CS": "CEN", "UC": "CEN", "UDEUR": "CEN", "UdCe": "CEN", "DCA": "CEN", "SC": "CEN",
    "M5S": "M5S", "FI-PdL": "FI", "LN": "LEGA", "LL": "LEGA", "LV": "LEGA",
    "MSI": "DX", "AN": "DX", "FdI": "DX", "PNM": "DX", "PMP": "DX", "PDIUM": "DX",
    "SVP": "REG", "UV": "REG", "PSA": "REG", "LT": "REG", "ALD": "REG", "MpA": "REG", "LAM": "REG", "Fed": "REG",
}
# 1948: Folkefronten (PCI + PSI på felles liste) – PSIs seter regnes til samme familie som stemmene.
PG_YEAR = {(1948, "PSI"): "COM"}

# ---------------------------------------------------------------- koalisjoner 1994–2022

COALITIONS = {
    1994: {"names": {"PRO": "Progressisti", "POLO": "Polo delle Libertà / del Buon Governo", "PATTO": "Patto per l'Italia"},
           "fam": {"COM": "PRO", "SOC": "PRO", "PD": "PRO", "GRN": "PRO", "FI": "POLO", "LEGA": "POLO", "DX": "POLO", "CEN": "PATTO"},
           "pg": {"CCD": "POLO", "PLD": "POLO", "UdCe": "POLO", "CS": "PRO"}, "lists": {"PATTO SEGNI": "PATTO", "P.POPOLARE ITALIANO": "PATTO"}},
    1996: {"names": {"ULIVO": "L'Ulivo", "POLO": "Polo per le Libertà", "LEGA": "Lega Nord", "RC": "Rifondazione (desistenza)"},
           "fam": {"PD": "ULIVO", "GRN": "ULIVO", "SOC": "ULIVO", "FI": "POLO", "DX": "POLO", "CEN": "POLO", "LEGA": "LEGA", "COM": "RC"},
           "pg": {"PpP": "ULIVO"}, "lists": {}},
    2001: {"names": {"CDL": "Casa delle Libertà", "ULIVO": "L'Ulivo", "RC": "Rifondazione"},
           "fam": {"FI": "CDL", "DX": "CDL", "LEGA": "CDL", "CEN": "CDL", "PD": "ULIVO", "GRN": "ULIVO", "SOC": "ULIVO", "COM": "RC"},
           "pg": {"PdCI": "ULIVO", "NPSI": "CDL"}, "lists": {"COMUNISTI ITALIANI": "ULIVO", "NUOVO PSI": "CDL"}},
    2006: {"names": {"UNIONE": "L'Unione", "CDL": "Casa delle Libertà"},
           "fam": {"PD": "UNIONE", "COM": "UNIONE", "GRN": "UNIONE", "SOC": "UNIONE", "LIB": "UNIONE", "FI": "CDL", "DX": "CDL", "LEGA": "CDL", "CEN": "CDL"},
           "pg": {"UDEUR": "UNIONE", "NPSI": "CDL", "DCA": "CDL", "ALD": "UNIONE"}, "lists": {"U.D.EUR POPOLARI": "UNIONE", "DEM.CRIST.-NUOVO PSI": "CDL", "PARTITO PENSIONATI": "UNIONE", "SVP": "UNIONE",
                     "UNIONE DEMOCRATICA PER I CONSUMATORI": "UNIONE", "MOVIMENTO PER L'AUTONOMIA": "CDL", "PARTITO LIBERALE ITALIANO": None,
                     "PROGETTO NORDEST": None, "LIGA FRONTE VENETO": None}},
    2008: {"names": {"CDX": "Popolo della Libertà, Lega, MpA", "CSX": "PD og Italia dei Valori", "UDC": "Unione di Centro"},
           "fam": {"FI": "CDX", "LEGA": "CDX", "PD": "CSX", "CEN": "UDC"}, "pg": {"MpA": "CDX"}, "lists": {"MOVIMENTO PER L'AUTONOMIA ALL.PER IL SUD": "CDX"}},
    2013: {"names": {"CSX": "Italia Bene Comune (PD, SEL)", "CDX": "Sentrum-høyre (PdL, Lega, FdI)", "M5S": "Movimento 5 Stelle", "MONTI": "Con Monti per l'Italia"},
           "fam": {"PD": "CSX", "COM": "CSX", "FI": "CDX", "LEGA": "CDX", "DX": "CDX", "M5S": "M5S", "CEN": "MONTI", "LIB": "MONTI"},
           "pg": {"SVP": "CSX", "PRC": None, "FiD": None}, "lists": {"RIVOLUZIONE CIVILE": None, "FARE PER FERMARE IL DECLINO": None, "SVP": "CSX", "GRANDE SUD - MPA": "CDX", "LA DESTRA": "CDX"}},
    2018: {"names": {"CDX": "Sentrum-høyre (Lega, FI, FdI)", "M5S": "Movimento 5 Stelle", "CSX": "Sentrum-venstre (PD m.fl.)", "LEU": "Liberi e Uguali"},
           "fam": {"LEGA": "CDX", "FI": "CDX", "DX": "CDX", "M5S": "M5S", "PD": "CSX", "LIB": "CSX", "COM": "LEU", "CEN": "CDX"},
           "pg": {"SVP": "CSX", "IdV": "CSX"}, "lists": {"POTERE AL POPOLO!": None, "CASAPOUND ITALIA": None, "IL POPOLO DELLA FAMIGLIA": None, "SVP - PATT": "CSX", "PARTITO COMUNISTA": None, "ITALIA AGLI ITALIANI": None}},
    2022: {"names": {"CDX": "Sentrum-høyre (FdI, Lega, FI)", "CSX": "Sentrum-venstre (PD, AVS, +Europa)", "M5S": "Movimento 5 Stelle", "TERZO": "Azione–Italia Viva"},
           "fam": {"DX": "CDX", "LEGA": "CDX", "FI": "CDX", "CEN": "CDX", "PD": "CSX", "COM": "CSX", "M5S": "M5S"},
           "pg": {"IV": "TERZO", "+EU": "CSX", "P|SDI": "CSX"}, "lists": {"AZIONE - ITALIA VIVA - CALENDA": "TERZO", "+EUROPA": "CSX", "UNIONE POPOLARE CON DE MAGISTRIS": None, "ITALEXIT PER L'ITALIA": None, "ITALIA SOVRANA E POPOLARE": None}},
}

SYSTEMS = {  # (fra år, beskrivelse)
    1948: "Forholdstall i 31–32 valgkretser (Imperiali-kvote), restmandater på landsbasis",
    1994: "Mattarellum: 475 enmannskretser (75 %) og 155 seter med forholdstall (25 %), 4 % sperregrense",
    2006: "Porcellum: forholdstall med flertallsbonus – den største koalisjonen får minst 340 av 630 seter",
    2018: "Rosatellum: 232 enmannskretser (37 %) og 386 seter med forholdstall (61 %), 3 % sperregrense",
    2022: "Rosatellum med 400 seter: 147 enmannskretser og 245 seter med forholdstall",
}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    s = s.replace("'", "").replace("`", "")
    s = re.sub(r"[^A-Z0-9 ]+", " ", s)
    return " ".join(s.split())


def region_of_circ(c):
    c = norm(c)
    table = {"PIEMONTE": "Piemonte", "VALLE D AOSTA": "Valle d'Aosta/Vallée d'Aoste", "AOSTA": "Valle d'Aosta/Vallée d'Aoste", "LIGURIA": "Liguria",
             "LOMBARDIA": "Lombardia", "TRENTINO": "Trentino-Alto Adige/Südtirol", "VENETO": "Veneto", "FRIULI": "Friuli-Venezia Giulia",
             "EMILIA": "Emilia-Romagna", "MARCHE": "Marche", "TOSCANA": "Toscana", "UMBRIA": "Umbria", "LAZIO": "Lazio", "CAMPANIA": "Campania",
             "ABRUZZ": "Abruzzo", "MOLISE": "Molise", "PUGLIA": "Puglia", "BASILICATA": "Basilicata", "CALABRIA": "Calabria", "SICILIA": "Sicilia",
             "SARDEGNA": "Sardegna"}
    for k, v in table.items():
        if c.startswith(k):
            return v
    return None


def load_istat():
    """Kommunenavn -> (region, provinskode i 110-inndelingen), og provinsnavn -> region."""
    txt = (RAW / "istat_comuni.csv").read_bytes().decode("latin-1")
    rows = list(csv.reader(io.StringIO(txt), delimiter=";"))
    com = collections.defaultdict(list)
    prov_reg = {}
    reg_names = {norm(r): r for r in ["Piemonte", "Valle d'Aosta/Vallée d'Aoste", "Liguria", "Lombardia", "Trentino-Alto Adige/Südtirol", "Veneto",
                                      "Friuli-Venezia Giulia", "Emilia-Romagna", "Marche", "Toscana", "Umbria", "Lazio", "Campania", "Abruzzo",
                                      "Molise", "Puglia", "Basilicata", "Calabria", "Sicilia", "Sardegna"]}
    for r in rows[1:]:
        if len(r) < 17:
            continue
        reg = reg_names.get(norm(r[10]), r[10])
        code110 = int(r[2]) if r[2].strip().isdigit() else None  # dagens provinskode, som i kartet
        for name in {r[5], r[6], r[5].split("/")[0]}:
            if name:
                com[norm(name)].append((reg, code110))
        prov_reg[norm(r[11])] = reg
    return com, prov_reg


PROV_EXTRA = {  # historiske eller annerledes skrevne provinsnavn
    "FORLI": "Emilia-Romagna", "FORLI CESENA": "Emilia-Romagna", "PESARO": "Marche", "PESARO URBINO": "Marche", "PESARO E URBINO": "Marche",
    "MASSA CARRARA": "Toscana", "MASSA": "Toscana", "REGGIO CALABRIA": "Calabria", "REGGIO DI CALABRIA": "Calabria", "REGGIO EMILIA": "Emilia-Romagna",
    "REGGIO NELL EMILIA": "Emilia-Romagna", "BOLZANO": "Trentino-Alto Adige/Südtirol", "BOLZANO BOZEN": "Trentino-Alto Adige/Südtirol",
    "AOSTA": "Valle d'Aosta/Vallée d'Aoste", "VALLE D AOSTA": "Valle d'Aosta/Vallée d'Aoste", "CARBONIA IGLESIAS": "Sardegna", "MEDIO CAMPIDANO": "Sardegna",
    "OGLIASTRA": "Sardegna", "OLBIA TEMPIO": "Sardegna", "MONZA E DELLA BRIANZA": "Lombardia", "MONZA BRIANZA": "Lombardia", "BARLETTA ANDRIA TRANI": "Puglia",
    "FERMO": "Marche", "VERBANO CUSIO OSSOLA": "Piemonte", "AQUILA": "Abruzzo", "L AQUILA": "Abruzzo", "TRIESTE": "Friuli-Venezia Giulia",
    "CALTANISETTA": "Sicilia", "SUD SARDEGNA": "Sardegna", "VIBO VALENTIA": "Calabria", "MONZA": "Lombardia", "CARBONIA IGLES": "Sardegna",
}


def read_main(zf, date):
    """Returnerer rader (circ, provins, kommune, kollegium, liste, stemmer, elettori, votanti) med unike kommuner."""
    names = zf.namelist()
    pick = [n for n in names if re.match(r"(?i)^camera[-_](italia-)?\d{8}(_Proporzionale)?\.txt$", n) or n == "Camera2018_livComune.txt" or n.endswith("Italia_LivComune.csv")]
    n = pick[0]
    raw = zf.read(n)
    txt = raw.decode("utf-8") if n.endswith(".csv") else raw.decode("latin-1")
    rd = csv.reader(io.StringIO(txt), delimiter=";")
    h = [c.strip().upper() for c in next(rd)]
    ix = lambda *opts: next((i for i, c in enumerate(h) if c in opts), None)
    i_c, i_p, i_com = ix("CIRCOSCRIZIONE", "CIRC-REG"), ix("PROVINCIA"), ix("COMUNE")
    i_coll = ix("COLLEGIO", "COLLEGIOUNINOMINALE", "COLLUNINOM")
    i_l, i_v = ix("LISTA", "DESCRLISTA"), ix("VOTI_LISTA", "VOTILISTA")
    i_el, i_vo = ix("ELETTORI", "ELETTORITOT"), ix("VOTANTI", "VOTANTITOT")
    seen = set()
    out = []
    for r in rd:
        if len(r) <= max(i_l, i_v):
            continue
        key = (r[i_c], r[i_coll] if i_coll is not None else "", r[i_com], r[i_l])
        if key in seen:
            continue  # 2018/2022: én rad per kandidat og liste
        seen.add(key)
        try:
            v = int(float((r[i_v] or "0").replace(",", ".")))
        except ValueError:
            v = 0
        num = lambda i: int(float((r[i] or "0").replace(",", "."))) if i is not None and r[i].strip() else 0
        out.append({"circ": r[i_c], "prov": r[i_p] if i_p is not None else "", "com": r[i_com], "coll": r[i_coll] if i_coll is not None else "",
                    "list": r[i_l].strip(), "v": v, "el": num(i_el), "vo": num(i_vo)})
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    com_idx, prov_reg = load_istat()
    geo = json.load(open(RAW / "limits_IT_provinces.geojson", encoding="utf-8"))
    prov_code = {norm(f["properties"]["prov_name"]): f["properties"]["prov_istat_code_num"] for f in geo["features"]}
    for f in geo["features"]:
        for part in re.split(r"[/-]", f["properties"]["prov_name"]):
            prov_code.setdefault(norm(part), f["properties"]["prov_istat_code_num"])
    # kartet har Sardinias provinser fra 2025; de gamle provinsene fra 2005 legges på de nærmeste nye
    for old_name, new_name in {"MONZA": "MONZA E DELLA BRIANZA", "REGGIO EMILIA": "REGGIO NELL EMILIA", "CARBONIA IGLESIAS": "SULCIS IGLESIENTE",
                               "OLBIA TEMPIO": "GALLURA NORD EST SARDEGNA"}.items():
        if prov_code.get(new_name) is not None:
            prov_code[old_name] = prov_code[new_name]
    pg = collections.defaultdict(list)
    for r in csv.DictReader(open(RAW / "parlgov_ita.csv", encoding="utf-8")):
        if r["election_type"] == "parliament" and r["election_date"] >= "1948":
            pg[int(r["election_date"][:4])].append(r)
    elections = []
    provinces = {}
    unknown_prov = collections.Counter()
    unknown_com = collections.Counter()
    for date in DATES:
        y = int(date[:4])
        zf = zipfile.ZipFile(RAW / f"camera-{date}.zip")
        rows = read_main(zf, date)
        votes = collections.Counter()
        lists = collections.Counter()
        regions = collections.defaultdict(lambda: {"votes": collections.Counter(), "valid": 0, "eligible": 0, "voters": 0})
        prov = collections.defaultdict(lambda: {"votes": collections.Counter(), "valid": 0, "eligible": 0, "voters": 0})
        com_seen = set()
        for r in rows:
            f = fam_list(r["list"])
            votes[f] += r["v"]
            lists[r["list"]] += r["v"]
            if r["prov"]:
                reg = prov_reg.get(norm(r["prov"])) or PROV_EXTRA.get(norm(r["prov"]))
                if not reg:
                    unknown_prov[(y, r["prov"])] += 1
            else:
                reg = region_of_circ(r["circ"])
            if not reg:
                continue
            R = regions[reg]
            R["votes"][f] += r["v"]
            R["valid"] += r["v"]
            ck = (r["circ"], r["coll"], r["com"])
            first = ck not in com_seen
            if first:
                com_seen.add(ck)
                R["eligible"] += r["el"]
                R["voters"] += r["vo"]
            if y in (2013, 2018, 2022):
                code = None
                if y == 2013 and r["prov"]:
                    code = prov_code.get(norm(r["prov"]))
                    if code is None:
                        unknown_prov[(y, r["prov"])] += 1
                else:
                    cands = com_idx.get(norm(r["com"]), [])
                    cands = [c for c in cands if c[0] == reg] or cands
                    code = cands[0][1] if cands else None
                    if code is None:
                        unknown_com[(y, r["com"])] += 1
                if code is not None:
                    P = prov[code]
                    P["votes"][f] += r["v"]
                    P["valid"] += r["v"]
                    if first:
                        P["eligible"] += r["el"]
                        P["voters"] += r["vo"]
        # mandater fra ParlGov
        seats = collections.Counter()
        pg_rows = pg[y]
        for r in pg_rows:
            s = int(r["seats"] or 0)
            if s:
                seats[PG_YEAR.get((y, r["party_name_short"]), PG_FAM.get(r["party_name_short"], "OTH"))] += s
        seats_total = int(pg_rows[0]["seats_total"])
        e = {"year": y, "date": f"{date[:4]}-{date[4:6]}-{date[6:]}", "votes": dict(votes), "seats": dict(seats), "seatsTotal": seats_total,
             "valid": sum(votes.values()), "eligible": sum(R["eligible"] for R in regions.values()), "voters": sum(R["voters"] for R in regions.values()),
             "lists": [[n, v, fam_list(n)] for n, v in lists.most_common() if v / sum(votes.values()) >= 0.004],
             "regions": {k: {"votes": dict(R["votes"]), "valid": R["valid"], "eligible": R["eligible"], "voters": R["voters"]} for k, R in sorted(regions.items())},
             "pgParties": [[r["party_name_short"], r["party_name_english"], float(r["vote_share"] or 0), int(r["seats"] or 0)] for r in pg_rows if int(r["seats"] or 0)]}
        # koalisjoner
        if y in COALITIONS:
            C = COALITIONS[y]
            cv = collections.Counter()
            cs = collections.Counter()
            for n, v in lists.items():
                c = C["lists"][n] if n in C["lists"] else C["fam"].get(fam_list(n))
                cv[c or "_"] += v
            for r in pg_rows:
                s = int(r["seats"] or 0)
                if not s:
                    continue
                code = r["party_name_short"]
                c = C["pg"][code] if code in C["pg"] else C["fam"].get(PG_YEAR.get((y, code), PG_FAM.get(code, "OTH")))
                cs[c or "_"] += s
            e["coalitions"] = {"names": C["names"], "votes": dict(cv), "seats": dict(cs)}
        sysname = [v for k, v in SYSTEMS.items() if k <= y][-1]
        e["system"] = sysname
        elections.append(e)
        if y in (2013, 2018, 2022):
            provinces[str(y)] = {str(k): {"votes": dict(P["votes"]), "valid": P["valid"], "eligible": P["eligible"], "voters": P["voters"]} for k, P in prov.items()}
        top = sorted(votes.items(), key=lambda kv: -kv[1])[:5]
        print(y, seats_total, sum(seats.values()), {k: f"{v / e['valid'] * 100:.1f}%/{seats.get(k, 0)}" for k, v in top}, "regioner", len(regions), "prov", len(prov))
    if unknown_prov:
        print("ukjente provinser:", list(unknown_prov)[:20])
    if unknown_com:
        print("ukjente kommuner:", len(unknown_com), list(unknown_com.items())[:15])
    data = {"parties": PARTIES, "order": ORDER, "elections": elections}
    (OUT / "italia.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "provinser.json").write_text(json.dumps(provinces, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT)


if __name__ == "__main__":
    main()
