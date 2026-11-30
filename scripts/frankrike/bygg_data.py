#!/usr/bin/env python3
"""Bygger land/frankrike/data/*.json fra rådataene i data/frankrike/raw (se hent_data.py).

Hvert valg leses per valgkrets og per valgomgang. Kandidatenes «nuance» (fra 1988) eller
CDSPs tendenser (1958–1986) samles i partifamilier. Vinneren i hver krets bestemmes etter
reglene: i første omgang trengs over halvparten av de avgitte gyldige stemmene og minst en
fjerdedel av de registrerte velgerne; i andre omgang vinner den som får flest stemmer.

1986 ble valgt med forholdstall (d'Hondt, 5 % sperregrense) i hvert departement. Datasettet har
ikke mandatene, så de beregnes med de samme reglene.

Utdata:
  land/frankrike/data/frankrike.json   nasjonale tall, departementstall og andre runde per valg
  land/frankrike/data/kretser.json     resultater per krets 2012–2024 (samme inndeling)
"""
import collections
import csv
import json
import pathlib
import re
import zipfile

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "frankrike" / "raw"
CDSP = RAW / "cdsp" / "LEGISLATIVES_1958-2012-csv"
OUT = ROOT / "land" / "frankrike" / "data"

YEARS = [1958, 1962, 1967, 1968, 1973, 1978, 1981, 1986, 1988, 1993, 1997, 2002, 2007, 2012, 2017, 2022, 2024]

PARTIES = {
    "EXG": {"name": "Ytre venstre (LO, LCR, PSU m.fl.)", "short": "Ytre v.", "color": "#9b111e", "bloc": "V"},
    "COM": {"name": "Kommunistpartiet (PCF)", "short": "PCF", "color": "#dd0000", "bloc": "V"},
    "FI": {"name": "Front de gauche / La France insoumise", "short": "FG/LFI", "color": "#cc2443", "bloc": "V"},
    "SOC": {"name": "Sosialister og venstreradikale (SFIO, FGDS, PS, PRG, diverse venstre)", "short": "PS", "color": "#f0609e", "bloc": "V"},
    "ECO": {"name": "Miljøpartier (Verts, EELV m.fl.)", "short": "Grønne", "color": "#3aa845", "bloc": "V"},
    "UNION": {"name": "Venstreunionen (NUPES 2022, Nouveau Front populaire 2024)", "short": "NUPES/NFP", "color": "#bb1866", "bloc": "V"},
    "DIV": {"name": "Andre og regionalister", "short": "Andre", "color": "#a3a3a3", "bloc": "A"},
    "CEN": {"name": "Sentrum (MRP, UDF, MoDem, Macron-leiren)", "short": "Sentrum", "color": "#f2a900", "bloc": "S"},
    "DRO": {"name": "Gaullister og republikanere (UNR, UDR, RPR, UMP, LR)", "short": "Gaull./LR", "color": "#2a5bd7", "bloc": "H"},
    "DVD": {"name": "Diverse høyre og moderate", "short": "Div. høyre", "color": "#8db3ef", "bloc": "H"},
    "FN": {"name": "Front national / Rassemblement national", "short": "FN/RN", "color": "#13234f", "bloc": "Y"},
    "UXD": {"name": "Ciottis LR-utbrytere (allierte med RN, 2024)", "short": "Ciotti", "color": "#4d5c9a", "bloc": "Y"},
    "EXD": {"name": "Annen ytre høyre (Poujade, Tixier, MNR, Reconquête)", "short": "Ytre h.", "color": "#6b4a2b", "bloc": "Y"},
}
ORDER = ["EXG", "COM", "FI", "UNION", "SOC", "ECO", "DIV", "CEN", "DVD", "DRO", "UXD", "FN", "EXD"]
BLOCS = {
    "V": {"name": "Venstre", "color": "#d6336c"},
    "S": {"name": "Sentrum", "color": "#f2a900"},
    "H": {"name": "Høyre", "color": "#2a5bd7"},
    "Y": {"name": "Ytre høyre", "color": "#13234f"},
    "A": {"name": "Andre", "color": "#a3a3a3"},
}

# Koder (CDSP-tendenser og departementets nuancer) til partifamilier.
FAM = {
    # ytre venstre
    "EXG": "EXG", "DXG": "EXG", "LO": "EXG", "LCR": "EXG", "OCI": "EXG", "PSU": "EXG",
    # kommunister og venstreradikale
    "COM": "COM", "PC": "COM", "FDG": "FI", "FI": "FI",
    # sosialister, radikale og diverse venstre
    "UFD": "SOC", "SFIO": "SOC", "RADSOC": "SOC", "RADUFD": "SOC", "UDSRMIN": "SOC", "FGDS": "SOC",
    "SOC": "SOC", "MRG": "SOC", "DVG": "SOC", "PSMRG": "SOC", "RADICAUX GAUCHE": "SOC", "RDG": "SOC",
    "PRG": "SOC", "MAJ": "SOC", "SDC": "SOC", "SCO": "SOC", "RDC": "SOC",
    # miljø
    "ECO": "ECO", "VEC": "ECO", "GEC": "ECO",
    # venstreunioner
    "NUP": "UNION", "UG": "UNION",
    # sentrum
    "RADCENT": "CEN", "CRR": "CEN", "MRP": "CEN", "MRPVREP": "CEN", "INDVREP": "CEN", "RI": "CEN",
    "RALLIE": "CEN", "CENTDEM": "CEN", "CPDM": "CEN", "RADDROIT": "CEN", "REFRAD": "CEN", "DIVREF": "CEN",
    "RIURP": "CEN", "CDPURP": "CEN", "CDP": "CEN", "UDF": "CEN", "MODEM": "CEN", "MODEM-": "CEN",
    "PSLE": "CEN", "NOUVC": "CEN", "PRV": "CEN", "REM": "CEN", "MDM": "CEN", "UDI": "CEN", "ENS": "CEN",
    "DVC": "CEN", "HOR": "CEN",
    # gaullister og republikanere
    "UNR": "DRO", "DIVGAUL": "DRO", "DIVGAULL": "DRO", "UNR-UDT": "DRO", "UD5": "DRO", "UDR": "DRO",
    "RIUDR": "DRO", "UDR-RI": "DRO", "DIVMAJ": "DRO", "UDRURP": "DRO", "DIVURP": "DRO", "GAULOPP": "DRO",
    "RPR": "DRO", "UDF-RPR": "DRO", "UOF": "DRO", "UDP": "DRO", "UMP": "DRO", "LR": "DRO",
    # diverse høyre
    "CNI": "DVD", "MOD": "DVD", "DVD": "DVD", "MPF": "DVD", "DLF": "DVD", "DSV": "DVD",
    # ytre høyre
    "FRN": "FN", "FN": "FN", "RN": "FN", "RRN": "FN", "RFN": "FN", "UXD": "UXD",
    "EXD": "EXD", "DXD": "EXD", "POUJ": "EXD", "ALLREP": "EXD", "REC": "EXD",
    # andre
    "DIV": "DIV", "REG": "DIV", "EXO": "DIV", "EXE": "DIV", "PRP": "DIV", "ECI": "DIV", "ROG": "DIV",
}
# 1968, andre runde: kolonnen «Divers gaullistes» har koden DVD.
YEAR_FAM = {(1968, "DVD"): "DRO"}

DOM = {"971": "ZA", "972": "ZB", "973": "ZC", "974": "ZD", "976": "ZM", "985": "ZM", "975": "ZS",
       "977": "ZX", "978": "ZX", "979": "ZX", "986": "ZW", "987": "ZP", "988": "ZN", "99": "ZZ"}


def fam(year, code):
    code = code.strip().upper()
    if (year, code) in YEAR_FAM:
        return YEAR_FAM[(year, code)]
    if code not in FAM:
        raise KeyError(f"{year}: ukjent kode {code!r}")
    return FAM[code]


def dep(code):
    c = str(code).strip().upper().strip('"')
    if c in DOM:
        return DOM[c]
    if c.isdigit():
        return c.zfill(2)
    return c


def num(v):
    if v is None:
        return 0
    if isinstance(v, (int, float)):
        return int(v)
    v = str(v).replace(" ", "").replace(" ", "").replace('"', "").strip()
    return int(float(v.replace(",", "."))) if v else 0


def circ_id(d, c):
    c = str(c).strip().strip('"')
    c = c[-2:] if len(c) > 2 else c
    return f"{d}{int(c):02d}"


def norm_name(s):
    return " ".join(w.capitalize() if w.isupper() and len(w) > 2 else w for w in str(s).split())


# ---------------------------------------------------------------- lesere

def read_cdsp(year, rnd):
    """Returnerer {krets: {dep, depName, ins, vot, exp, cands: [(kode, stemmer, navn, valgt)], elu1}}."""
    name = f"cdsp_legi{year}t{rnd}_circ.csv" if year != 1986 else "cdsp_legi1986_circ.csv"
    rows = list(csv.reader(open(CDSP / name, encoding="utf-8")))
    head = rows[0]
    low = [h.strip().lower() for h in head]
    out = {}
    if year <= 1986:
        has_codes = not rows[1][0].strip()  # 1958–1978: egen rad med koder
        codes = rows[1] if has_codes else head
        data = rows[2:] if has_codes else rows[1:]
        i_ins = low.index("inscrits")
        i_exp = next(i for i, h in enumerate(low) if h.startswith("exprim"))
        i_vot = low.index("votants")
        first = max(i_exp, low.index("blancs et nuls") if "blancs et nuls" in low else 0) + 1
        i_elu = low.index("élu premier tour") if "élu premier tour" in low else None
        for r in data:
            if not r or not r[0].strip():
                continue
            d = dep(r[0])
            cid = circ_id(d, r[2])
            rec = {"dep": d, "depName": r[1].strip(), "elu1": i_elu is not None and r[i_elu].strip() == "O"}
            if rec["elu1"]:
                out[cid] = rec
                continue
            rec.update(ins=num(r[i_ins]), vot=num(r[i_vot]), exp=num(r[i_exp]))
            agg = collections.Counter()
            for j in range(first, len(head)):
                if j < len(r) and num(r[j]) > 0:
                    agg[fam(year, codes[j])] += num(r[j])
            rec["cands"] = [(k, v, "", None) for k, v in agg.items()]
            out[cid] = rec
        return out
    i_ins, i_vot = low.index("inscrits"), low.index("votants")
    i_exp = next(i for i, h in enumerate(low) if h.startswith("exprim"))
    nu = [i for i, h in enumerate(low) if re.fullmatch(r"\d+ nuance", h)]
    for r in rows[1:]:
        if not r or not r[0].strip():
            continue
        d = dep(r[0])
        cid = circ_id(d, r[2])
        cands = []
        for i in nu:
            if i < len(r) and r[i].strip():
                prenom, nom = r[i - 2] if head[i - 2].endswith("Prénom candidat") else "", r[i - 3] if head[i - 3].endswith("Nom candidat") else ""
                cands.append((fam(year, r[i]), num(r[i + 1]), norm_name(f"{prenom} {nom}".strip()), None))
        out[cid] = {"dep": d, "depName": r[1].strip(), "ins": num(r[i_ins]), "vot": num(r[i_vot]), "exp": num(r[i_exp]), "cands": cands}
    return out


def read_2017(rnd):
    wb = openpyxl.load_workbook(RAW / f"leg2017t{rnd}_circ.xlsx", read_only=True)
    ws = wb[f"Circo. leg. T{rnd}"]
    out = {}
    head = None
    for r in ws.iter_rows(values_only=True):
        if head is None:
            if r[0] == "Code du département":
                head = list(r)
            continue
        if r[0] is None:
            continue
        d = dep(r[0])
        cid = circ_id(d, r[2])
        cands = []
        for i in range(18, len(r), 9):
            if r[i + 4]:
                cands.append((fam(2017, r[i + 4]), num(r[i + 5]), norm_name(f"{r[i + 3]} {r[i + 2]}"), r[i + 8] == "Elu"))
        out[cid] = {"dep": d, "depName": r[1], "name": r[3], "ins": num(r[4]), "vot": num(r[7]), "exp": num(r[15]), "cands": cands}
    return out


def read_2022(rnd):
    out = {}
    with open(RAW / f"leg2022t{rnd}_circ.txt", encoding="latin-1") as f:
        rows = list(csv.reader(f, delimiter=";"))
    for r in rows[1:]:
        if not r or not r[0]:
            continue
        d = dep(r[0])
        cid = circ_id(d, r[2])
        cands = []
        for i in range(19, len(r) - 8, 9):
            if r[i + 4]:
                cands.append((fam(2022, r[i + 4]), num(r[i + 5]), norm_name(f"{r[i + 3]} {r[i + 2]}"), r[i + 8] == "Elu"))
        out[cid] = {"dep": d, "depName": r[1], "name": r[3], "ins": num(r[5]), "vot": num(r[8]), "exp": num(r[16]), "cands": cands}
    return out


def read_2024(rnd):
    name = "leg2024t1_circ.csv" if rnd == 1 else "leg2024t2_circ.csv"
    out = {}
    with open(RAW / name, encoding="utf-8") as f:
        rows = list(csv.reader(f, delimiter=";"))
    for r in rows[1:]:
        if not r or not r[0]:
            continue
        d = dep(r[0])
        cid = circ_id(d, r[2])
        cands = []
        for i in range(18, len(r) - 8, 9):
            if r[i + 1]:
                cands.append((fam(2024, r[i + 1]), num(r[i + 5]), norm_name(f"{r[i + 3]} {r[i + 2]}"), r[i + 8].lower().startswith("élu") or r[i + 8].lower().startswith("elu")))
        out[cid] = {"dep": d, "depName": r[1], "name": r[3], "ins": num(r[4]), "vot": num(r[5]), "exp": num(r[9]), "cands": cands}
    return out


def read(year, rnd):
    if year == 2017:
        return read_2017(rnd)
    if year == 2022:
        return read_2022(rnd)
    if year == 2024:
        return read_2024(rnd)
    return read_cdsp(year, rnd)


# ---------------------------------------------------------------- analyse

def dhondt(votes, seats):
    res = collections.Counter()
    for _ in range(seats):
        k = max(votes, key=lambda p: (votes[p] / (res[p] + 1), votes[p]))
        res[k] += 1
    return res


def build_year(year):
    r1 = read(year, 1)
    r2 = {} if year == 1986 else read(year, 2)
    res = {"year": year, "system": "pr" if year == 1986 else "two-round"}
    votes = collections.Counter()
    seats = collections.Counter()
    seats_r1 = collections.Counter()
    led = collections.Counter()  # krets ledet etter første omgang (blant kretser til andre omgang)
    led_won = collections.Counter()
    contests = collections.Counter()  # antall kandidater i andre omgang
    flips = []
    deps = {}
    ins = vot = exp = 0
    circs = {}
    missing = []
    anomalies = []  # krets der datasettet og regelen for første omgang ikke stemmer overens
    for cid, c in r1.items():
        if "cands" not in c:
            continue
        if not c["cands"]:
            missing.append(cid)
            continue
        ins += c["ins"]; vot += c["vot"]; exp += c["exp"]
        fv = collections.Counter()
        for f, v, *_ in c["cands"]:
            fv[f] += v
        votes.update(fv)
        dd = deps.setdefault(c["dep"], {"name": c["depName"], "seats": 0, "votes": collections.Counter(), "won": collections.Counter(), "exp": 0, "ins": 0})
        dd["seats"] += 1
        dd["votes"].update(fv)
        dd["exp"] += c["exp"]
        dd["ins"] += c["ins"]
        if year == 1986:
            continue
        top = max(c["cands"], key=lambda x: x[1])
        t2 = r2.get(cid)
        has_t2 = bool(t2 and t2.get("cands"))
        rule = top[1] * 2 > c["exp"] and top[1] * 4 >= c["ins"]
        if not has_t2:  # avgjort i første omgang (eller andre omgang mangler i datasettet)
            winner, how = top, 1
            seats_r1[top[0]] += 1
            if not rule:
                anomalies.append(cid)
        else:

            winner = max(t2["cands"], key=lambda x: x[1])
            n = len([x for x in t2["cands"] if x[1] > 0]) or len(t2["cands"])
            contests[min(n, 4)] += 1
            how = 2
            led[top[0]] += 1
            if winner[0] == top[0]:
                led_won[top[0]] += 1
        seats[winner[0]] += 1
        dd["won"][winner[0]] += 1
        circs[cid] = {"c": c, "t2": r2.get(cid), "winner": winner, "how": how, "lead": top[0]}
    if year == 1986:
        # departementsvise forholdstall: d'Hondt, 5 % av de gyldige stemmene i departementet
        for d, dd in deps.items():
            ok = {k: v for k, v in dd["votes"].items() if k != "DIV" and v >= 0.05 * dd["exp"]}
            dd["won"] = dhondt(ok, dd["seats"])
            seats.update(dd["won"])
    res.update(
        seatsTotal=sum(seats.values()), missing=missing, anomalies=anomalies, eligible=ins, voters=vot, valid=exp,
        votes=dict(votes), seats=dict(seats), seatsR1=dict(seats_r1), led=dict(led), ledWon=dict(led_won),
        contests={str(k): v for k, v in sorted(contests.items())},
        deps={d: {"name": dd["name"], "seats": dd["seats"], "valid": dd["exp"], "eligible": dd["ins"], "votes": dict(dd["votes"]), "won": dict(dd["won"])} for d, dd in deps.items()},
    )
    return res, circs


def circ_detail(circs, names):
    out = {}
    for cid, x in circs.items():
        c = x["c"]
        t1 = collections.Counter()
        for f, v, *_ in c["cands"]:
            t1[f] += v
        d = {"ins": c["ins"], "exp": c["exp"], "vot": c["vot"], "t1": dict(t1), "w": x["winner"][0], "wn": x["winner"][2], "how": x["how"], "lead": x["lead"]}
        cs = sorted(c["cands"], key=lambda z: -z[1])
        d["c1"] = [[f, v, n] for f, v, n, _ in cs if v / max(1, c["exp"]) >= 0.05][:6]
        if x["how"] == 2:
            t2 = x["t2"]
            d["t2"] = [[f, v, n] for f, v, n, _ in sorted(t2["cands"], key=lambda z: -z[1]) if v > 0]
            d["exp2"] = t2["exp"]
        out[cid] = d
        names.setdefault(cid, {"dep": c["dep"], "depName": c["depName"]})
    return out


def main():
    if not CDSP.exists():
        with zipfile.ZipFile(RAW / "csv.zip") as z:
            z.extractall(RAW / "cdsp")
    OUT.mkdir(parents=True, exist_ok=True)
    elections = []
    kretser = {"names": {}}
    for y in YEARS:
        e, circs = build_year(y)
        elections.append(e)
        if y >= 2012:
            kretser[str(y)] = circ_detail(circs, kretser["names"])
        print(y, e["seatsTotal"], e["missing"], e["anomalies"], {k: e["seats"].get(k, 0) for k in ORDER if e["seats"].get(k)}, "R1:", sum(e["seatsR1"].values()), e["contests"])
    # departementsnavn: bruk departementets skrivemåte fra 2024 der den finnes
    names24 = {d: v["name"] for d, v in elections[-1]["deps"].items()}
    for e in elections:
        for d, v in e["deps"].items():
            v["name"] = names24.get(d, v["name"].title())
    for cid, n in kretser["names"].items():
        n["depName"] = names24.get(n["dep"], n["depName"])
    data = {"parties": PARTIES, "order": ORDER, "blocs": BLOCS, "elections": elections}
    (OUT / "frankrike.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kretser.json").write_text(json.dumps(kretser, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT)


if __name__ == "__main__":
    main()
