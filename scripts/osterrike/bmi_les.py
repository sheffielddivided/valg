"""Leser BMIs resultatfiler for Nationalrat 1999–2024 til et felles format.

Hver rad: kind (AT land, L delstat, R regionalvalgkrets, B distrikt, G kommune, WR/WB/WL forhåndsstemmer
(Wahlkarten) talt på regionalkrets-, distrikts- eller delstatsnivå), code, name, el (stemmeberettigede),
cast (avgitte), inv (ugyldige), valid (gyldige) og v (stemmer per liste, med listenavnet fra BMI).
"""
import csv
import pathlib
import re

RAW = pathlib.Path(__file__).resolve().parents[2] / "data" / "osterrike" / "raw" / "bmi"
YEARS = [1999, 2002, 2006, 2008, 2013, 2017, 2019, 2024]
SKIP = {"", "%", "LEERFELD", "GKZ", "GEBIET", "GEBIETSNAME", "STIMMEN"}


def num(x):
    if x is None:
        return 0
    if isinstance(x, (int, float)):
        return int(round(x))
    s = str(x).strip().replace(" ", "")
    if not s or s.startswith("="):
        return 0
    s = s.replace(".", "").replace(",", ".")
    try:
        return int(round(float(s)))
    except ValueError:
        return 0


def table(y):
    f = next(RAW.glob(f"{y}.*"))
    if f.suffix == ".csv":
        txt = f.read_bytes().decode("latin-1")
        return [list(r) for r in csv.reader(txt.splitlines(), delimiter=";")]
    if f.suffix == ".xls":
        import xlrd
        sh = xlrd.open_workbook(f).sheets()[0]
        return [sh.row_values(i) for i in range(sh.nrows)]
    import openpyxl
    ws = openpyxl.load_workbook(f, read_only=True).worksheets[0]
    return [list(r) for r in ws.iter_rows(values_only=True)]


def code_of(raw, name):
    """Normaliserer GKZ til (kind, code)."""
    if raw is None or raw == "":
        if re.search(r"wahlkarten", str(name), re.I):
            return "WL", None
        return None, None
    if isinstance(raw, float):
        raw = str(int(raw))
    s = str(raw).strip()
    if s.startswith("G") and len(s) == 6:
        c = s[1:]
        if c == "00000":
            return "AT", "AT"
        if c[1:] == "0000":
            return "L", c[0]
        if c.endswith("99"):
            return ("WR", c[:2]) if c[1].isalpha() else ("WB", c[:3]) if c[1:3] != "00" else ("WL", c[0])
        if c[1].isalpha() and c[2:] == "000":
            return "R", c[:2]
        if c.endswith("00"):
            return "B", c[:3]
        return "G", c
    if s == "0":
        return "AT", "AT"
    if re.fullmatch(r"\d", s):
        return "L", s
    if re.fullmatch(r"\d[A-Z]", s):
        return "R", s
    if re.fullmatch(r"\d[A-Z]\d{3}", s):
        return "WR", s[:2]
    if re.fullmatch(r"\d{3}", s):
        return "B", s
    if re.fullmatch(r"\d{5}", s):
        return ("WB", s[:3]) if s.endswith("99") and re.search(r"wahlkarten", str(name), re.I) else ("G", s)
    return None, None


def read(y):
    rows, out, cols, parties = table(y), [], None, []
    land = None
    for i, r in enumerate(rows):
        r = list(r) + [None] * 5
        head = [str(c or "").strip().upper() for c in r]
        if head[0] == "GKZ":
            sub = [str(c or "").strip().lower() for c in rows[i + 1]] + [""] * 5
            first_party = next(j for j in range(3, len(head)) if head[j] not in SKIP and not head[j].startswith(("WAHL", "STIMMEN", "ABGEG", "UNG", "GÜLT")))
            cast = inv = valid = None
            for j in range(3, first_party):
                t = re.sub(r"[^a-zäöüß]", "", head[j].lower() + sub[j])
                if "abg" in t:
                    cast = j
                elif "ung" in t:
                    inv = j
                elif "gült" in t or "gult" in t:
                    valid = j
            cols = {"el": 2, "cast": cast, "inv": inv, "valid": valid,
                    "parties": [(j, str(r[j]).strip()) for j in range(first_party, len(head)) if head[j] not in SKIP and r[j] is not None]}
            for _, p in cols["parties"]:
                if p not in parties:
                    parties.append(p)
            continue
        if cols is None:
            continue
        kind, code = code_of(r[0], r[1])
        if kind is None:
            continue
        if kind == "L":
            land = code
        if kind == "WL":
            code = land
        rec = {"kind": kind, "code": code, "name": str(r[1]).strip(), "el": num(r[cols["el"]]), "cast": num(r[cols["cast"]]),
               "inv": num(r[cols["inv"]]), "valid": num(r[cols["valid"]]), "v": {}}
        for j, p in cols["parties"]:
            n = num(r[j])
            if n:
                rec["v"][p] = rec["v"].get(p, 0) + n
        out.append(rec)
    return out, parties
