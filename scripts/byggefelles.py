"""Felles for bygg_data.py i Brasil-, Chile- og Colombia-studiene: wikimalen {{Election results}}, valgposter, V-Dem og skriving."""
import csv
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()).strip("-")


def tall(s):
    return int(re.sub(r"\D", "", re.sub(r"<ref.*", "", s or "")) or 0)


def maler(sti):
    """Alle {{Election results}} i artikkelen som {felt: verdi}."""
    t = re.sub(r"<ref[^>/]*>.*?</ref>|<ref[^>]*/>|<!--.*?-->", "", Path(sti).read_text(), flags=re.S)
    ut = []
    for m in re.finditer(r"\{\{Election results(.*?)\n\s*\}\}", t, re.S):
        ut.append(dict(re.findall(r"\|\s*([a-z_]+[\d_]*)\s*=\s*([^\n|]*(?:\[\[[^\]]*\]\][^\n|]*)*)", m[1])))
    return ut


def stemmer(f, etter=""):
    return {int(m[1]): tall(v) for k, v in f.items() if (m := re.fullmatch(rf"votes(\d+){etter}", k)) and tall(v)}


def valgpost(i, dato, cands, gyldige, ugyldige, manntall, r2=None):
    """r2: (gyldige, ugyldige, manntall) i andre runde."""
    e = {"id": i, "label": i, "date": dato, "cands": sorted(cands, key=lambda c: -c["v"]), "other": gyldige - sum(c["v"] for c in cands), "valid": gyldige, "blank": 0,
         "invalid": ugyldige, "electorate": manntall, "turnout": round((gyldige + ugyldige) / manntall * 100, 2), "prov": {}}
    if r2:
        v2, u2, m2 = r2
        e["r2"] = {"valid": v2, "blank": 0, "invalid": u2, "electorate": m2, "turnout": round((v2 + u2) / m2 * 100, 2)}
    return e


def bygg_vdem(raw, fra):
    ut = defaultdict(lambda: [None, None])
    for i, navn in enumerate(("electoral-democracy-index", "liberal-democracy-index")):
        for r in csv.reader((raw / f"{navn}.csv").open()):
            if r[2].isdigit():
                ut[int(r[2])][i] = round(float(r[3]), 3)
    return [[y, *v] for y, v in sorted(ut.items()) if y >= fra]


def skriv(ut, navn, data):
    ut.mkdir(parents=True, exist_ok=True)
    (ut / navn).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(navn, round((ut / navn).stat().st_size / 1024), "KB")
