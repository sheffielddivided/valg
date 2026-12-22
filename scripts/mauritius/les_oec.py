"""Leser valgmyndighetens kretsprotokoller (pdf) til kandidater: navn, parti, samfunnsgruppe, stemmer og prosent.

Hver rad er bestemt av prosenttallet til høyre. Ordene i de andre kolonnene legges til raden som er nærmest i høyden.
"""
import re
import subprocess
import unicodedata
from html import unescape

SAMFUNN = {"hindu": "H", "muslim": "M", "sino": "S", "general": "G"}


def plain(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()


def ord_(pdf):
    x = subprocess.run(["pdftotext", "-bbox", str(pdf), "-"], capture_output=True, text=True, timeout=60).stdout
    for i, side in enumerate(x.split("<page ")[1:]):
        for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', side):
            x0, y0, x1, y1 = map(float, m.groups()[:4])
            yield i, x0, x1, (y0 + y1) / 2, y1 - y0, unescape(m[5]).replace("\u200b", "").strip()


def les(pdf):
    """→ {nr, navn, gyldige, kand: [{navn, parti, gruppe, stemmer, pst}]}"""
    W = [w for w in ord_(pdf) if w[5]]
    sider = sorted({w[0] for w in W})
    tekst = " ".join(w[5] for w in W[:90])
    nr = re.search(r"Constituency\s+No\.?\s*(\d+)", tekst)
    # Tallet kan ha mellomrom som skilletegn.
    gyldige = re.search(r"Total\s+(?:Number|No\.?)\s+of\s+(?:Valid|valid)[^:]*?:\s*([\d ,]+)", " ".join(w[5] for w in W[:140]))
    ut = {"nr": int(nr[1]) if nr else None, "gyldige": int(re.sub(r"\D", "", gyldige[1])) if gyldige else None, "kand": [], "topp": tekst}
    for s in sider:
        P = [w for w in W if w[0] == s]
        hode = next((w for w in P if plain(w[5]).startswith("communit") and any(abs(q[3] - w[3]) < 25 and plain(q[5]).startswith("part") for q in P)), None)
        if hode:
            parti = next(q for q in P if abs(q[3] - hode[3]) < 25 and plain(q[5]).startswith("part"))
            ut.setdefault("hode", (parti[1], hode[1]))
            topp = max(q[3] for q in P if abs(q[3] - hode[3]) < 12)
        else:
            topp = 0
        kropp = [w for w in P if w[3] > topp + 2]
        # Radene: et prosenttall helt til høyre med et stemmetall til venstre for seg på samme linje.
        pst = sorted((w for w in kropp if re.fullmatch(r"\d{1,2}[.,]\d+%?|\d{1,2}%?", w[5]) and w[1] > (ut.get("hode") or (0, 350))[1] + 40), key=lambda w: w[3])
        rader = []
        for p in pst:
            st = [w for w in kropp if abs(w[3] - p[3]) < 5 and w[2] < p[1] + 1 and w[1] > (ut.get("hode") or (0, 350))[1] + 10 and re.fullmatch(r"[\d,]+", w[5])]
            if st:
                rader.append({"y": p[3], "stemmer": int("".join(re.sub(r"\D", "", w[5]) for w in sorted(st, key=lambda w: w[1]))), "pst": float(p[5].strip("%").replace(",", ".")), "x": min(w[1] for w in st), "ord": []})
        if not rader:
            continue
        for w in kropp:
            if any(abs(w[3] - r["y"]) < 5 and w[1] >= r["x"] - 1 for r in rader):
                continue
            r = min(rader, key=lambda r: abs(r["y"] - w[3]))
            if abs(r["y"] - w[3]) < 45:
                r["ord"].append(w)
        ut["kand"] += rader
    grense(ut)
    for r in ut["kand"]:
        linje = lambda O: " ".join(w[5] for w in sorted(O, key=lambda w: (w[0], round(w[3] / 4), w[1])))
        O = r.pop("ord")
        sam = max((w for w in O if plain(w[5]).split("-")[0] in SAMFUNN), key=lambda w: w[1], default=None)
        r["gruppe"] = SAMFUNN[plain(sam[5]).split("-")[0]] if sam and sam[1] > ut["x"][1] else None
        r["parti"] = linje([w for w in O if ut["x"][0] <= w[1] + 1 and w[1] < ut["x"][1]])
        r["navn"] = re.sub(r"\s+,", ",", linje([w for w in O if w[1] + 1 < ut["x"][0]]))
        if not r["parti"] and (m := re.search(r" (OPR|MR|Nil)$", r["navn"])):  # smale kolonner, Rodrigues i 1995
            r["parti"], r["navn"] = m[1], r["navn"][:m.start()]
        r["navn"] = re.split(r",?\s*(?:also\b|alias\b)", r["navn"])[0].strip(" ,")
    return ut


def grense(ut):
    """Skillet mellom kolonnene: det bredeste feltet uten ord til venstre for overskriften «Party», og venstre kant av samfunnsgruppene."""
    px, cx = ut.get("hode") or (230, 320)
    O = [w for r in ut["kand"] for w in r["ord"]]
    venstre = min((w[1] for w in O if w[1] > px and plain(w[5]).split("-")[0] in ("hindu", "muslim", "sino", "general", "population", "not", "declared")), default=cx)
    felt, start = (0, px - 5), None
    for x in range(int(px) - 100, int(px) + 12):
        tom = not any(w[1] < x < w[2] for w in O)
        # Et felt mellom to ord i navnet er smalt og dekkes av andre rader.
        start = x if tom and start is None else start if tom else None
        if start is not None and x - start >= felt[0]:
            felt = (x - start, x)
    ut["x"] = (felt[1], venstre - 2)
