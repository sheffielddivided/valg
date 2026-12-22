"""Lager geografiske kretsflater av Wikimedia-kartene (svg) i data/botswana/raw/kart/.

Kartene har et hovedkart, et forstørret utsnitt av sørøst og en nummerert tegnforklaring. Tallene er tegnet som stier. Et tall i kartet er en kopi av tallet i tegnforklaringen
og har samme id-stamme, så flatene kan få navn uten å gjette. Små flater har bare tall i utsnittet, og finnes igjen der på formen.
Til slutt strekkes tegningen til Botswanas omriss (geoBoundaries) med en affin avbildning.

Kjør: python3 scripts/botswana/kretskart.py [år …]
"""
import json
import math
import re
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
from byggefelles import slug  # noqa: E402
from les_kart import ET, NS, flater, gang, matrise  # noqa: E402

ROT = Path(__file__).resolve().parents[2]
KART = ROT / "data/botswana/raw/kart"
AAR = (1965, 1974, 1984, 1994, 2004, 2014, 2024)
SKRIVEMAATE = {}
# Flater uten lesbart tall, funnet ved å sammenligne med kartet for hånd: år: {flatens id: krets}
FOR_HAAND = {1984: {"path1052": "selebi-phikwe", "path1107": "gaborone-north", "path1249": "gaborone-south"}}
HOPP = {"Central 1-9"}  # omriss av flere kretser


def inni(p, ringer):
    c = False
    for r in ringer:
        for a, b in zip(r, r[1:] + r[:1]):
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
                c = not c
    return c


def les(sti):
    """Flatene, målestokken (1100 enheter bredt) og tekstene [(x, y, tekst)]."""
    rot = ET.parse(sti).getroot()
    s = float(rot.get("viewBox").split()[2]) / 1100
    tekster = []

    def gaa(e, m):
        m = gang(m, matrise(e.get("transform")))
        for c in e:
            if c.tag != NS + "text":
                gaa(c, m)
                continue
            q = gang(m, matrise(c.get("transform")))
            t = c if c.get("x") else next((k for k in c.iter() if k.get("x")), None)
            if t is not None:
                x, y = (float(t.get(k).split()[0]) for k in "xy")
                tekster.append(((q[0] * x + q[2] * y + q[4]) / s, (q[1] * x + q[3] * y + q[5]) / s, "".join(c.itertext()).strip()))
    gaa(rot, (1, 0, 0, 1, 0, 0))
    return flater(sti), s, tekster


def navngi(y, kretser):
    F, s, tekster = les(KART / f"{y}.svg")
    px = lambda f: (f["midt"][0] / s, f["midt"][1] / s)
    stamme = lambda i: (re.match(r"[a-zA-Z]+\d+", i) or [i])[0]
    kol = []
    for t in sorted(t for t in tekster if t[1] > 780 and t[2]):
        if kol and t[0] - kol[-1][-1][0] < 60:
            kol[-1].append(t)
        else:
            kol.append([t])
    navn = []
    b2n = {}
    glyffer = [f for f in F if f["fyll"] in ("#000000", "#ffffff") and f["strek"] in ("none", None) and 8 < f["areal"] / s / s < 80]
    for i, k in enumerate(kol):
        k.sort(key=lambda t: t[1])
        venstre = min(t[0] for t in kol[i - 1]) + 10 if i else -99
        hoyre = min(t[0] for t in k) + 10
        for f in glyffer:
            x, yy = px(f)
            if yy > 780 and venstre < x <= hoyre:
                r = min(range(len(k)), key=lambda r: abs(k[r][1] - 6 - yy))
                b2n.setdefault(stamme(f["id"]), set()).add(len(navn) + r)
        navn += [SKRIVEMAATE.get(slug(t[2]), slug(t[2])) for t in k]
    ukjent = set(navn) ^ set(kretser)
    pol = [f for f in F if f["areal"] > s * s * 20 and f["strek"] in ("#ffffff", "#000000") and f["fyll"] not in (None, "none", "#000000", "#ffffff") and f["id"] not in HOPP and px(f)[1] < 780]
    hoved, utsnitt = [f for f in pol if px(f)[0] < 664], [f for f in pol if px(f)[0] >= 664]
    treff = {}
    for g in glyffer:
        n = b2n.get(stamme(g["id"]))
        if n and len(n) == 1 and px(g)[1] < 780:
            for q in pol:
                if inni(g["midt"], q["ringer"]):
                    treff.setdefault(id(q), []).append(navn[min(n)])
    en = lambda q: (lambda t: t.pop() if len(t) == 1 else None)(set(treff.get(id(q), [])))
    # Målestokk og plass for utsnittet, fra flater som har navn i begge.
    ut = {}
    for q in hoved:
        ut[id(q)] = FOR_HAAND.get(y, {}).get(q["id"]) or (slug(q["id"]) if slug(q["id"]) in kretser else en(q))
    par = [(a, b) for a in hoved for b in utsnitt if ut[id(a)] and en(b) == ut[id(a)] and 2 < b["areal"] / a["areal"] < 9]
    k = sorted(math.sqrt(b["areal"] / a["areal"]) for a, b in par)[len(par) // 2] if par else 2
    if par:
        dx, dy = (sorted(b["midt"][i] - k * a["midt"][i] for a, b in par)[len(par) // 2] for i in (0, 1))
        for q in hoved:
            if not ut[id(q)]:
                b = min(utsnitt, key=lambda b: math.dist(b["midt"], (k * q["midt"][0] + dx, k * q["midt"][1] + dy)))
                if 0.8 < b["areal"] / q["areal"] / k / k < 1.25 and math.dist(b["midt"], (k * q["midt"][0] + dx, k * q["midt"][1] + dy)) < 12 * s:
                    ut[id(q)] = en(b)
    brukt = [v for v in ut.values() if v]
    mangler = [c for c in kretser if c not in brukt]
    uten = [q for q in hoved if not ut[id(q)]]
    if len(mangler) == len(uten) == 1:
        ut[id(uten[0])] = mangler[0]
        print("  siste igjen:", mangler[0], uten[0]["id"])
    elif mangler or uten:
        print("  uløst", y, mangler, [(q["id"], q["fyll"], [round(v) for v in px(q)], round(q["areal"] / s / s, 1), sorted(set(treff.get(id(q), [])))) for q in uten])
    if ukjent:
        print("  navn som skiller", ukjent)
    if dobbel := {v for v in brukt if brukt.count(v) > 1}:
        print("  to flater", dobbel)
    return [(ut[id(q)], q) for q in hoved if ut[id(q)]], s


def omriss():
    """Fastlandsringen som punkter i en flate der en grad er like lang begge veier (midtbredde 22,3° sør)."""
    g = json.loads((KART / "omriss.geojson").read_text())["features"][0]["geometry"]
    r = max((p[0] for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"])), key=len)
    glissen = [r[0]]
    for p in r:
        if math.dist(p, glissen[-1]) > 0.02:
            glissen.append(p)
    return tett(glissen, 0.03)


def tett(r, steg):
    ut = []
    for a, b in zip(r, r[1:] + r[:1]):
        n = max(1, math.ceil(math.dist(a, b) / steg))
        ut += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    return ut


def minste(P, Q):
    """Affin avbildning (minste kvadrater) fra P til Q."""
    A = [[0.0] * 3 for _ in range(3)]
    B = [[0.0] * 2 for _ in range(3)]
    for (x, y), q in zip(P, Q):
        v = (x, y, 1)
        for i in range(3):
            for j in range(3):
                A[i][j] += v[i] * v[j]
            for j in range(2):
                B[i][j] += v[i] * q[j]
    M = [A[i] + B[i] for i in range(3)]
    for i in range(3):
        p = max(range(i, 3), key=lambda r: abs(M[r][i]))
        M[i], M[p] = M[p], M[i]
        M[i] = [v / M[i][i] for v in M[i]]
        for r in range(3):
            if r != i:
                M[r] = [a - M[r][i] * b for a, b in zip(M[r], M[i])]
    return lambda p: tuple(M[0][3 + j] * p[0] + M[1][3 + j] * p[1] + M[2][3 + j] for j in range(2))


def ytterkant(K):
    """Punkter på ytterkanten av tegningen: de som ligger lengst ute i hver retning fra midten."""
    P = [p for _, q in K for r in q["ringer"] for p in tett(r, max(1e-9, math.sqrt(sum(f["areal"] for _, f in K)) / 200))]
    c = [sum(p[i] for p in P) / len(P) for i in (0, 1)]
    best = {}
    for p in P:
        v = round(math.atan2(p[1] - c[1], p[0] - c[0]) * 60)
        if v not in best or math.dist(p, c) > math.dist(best[v], c):
            best[v] = p
    return list(best.values())


def georef(K, O):
    Y = ytterkant(K)
    lo, hi = [min(p[i] for p in Y) for i in (0, 1)], [max(p[i] for p in Y) for i in (0, 1)]
    olo, ohi = [min(p[i] for p in O) for i in (0, 1)], [max(p[i] for p in O) for i in (0, 1)]
    f = lambda p: (olo[0] + (p[0] - lo[0]) / (hi[0] - lo[0]) * (ohi[0] - olo[0]), ohi[1] - (p[1] - lo[1]) / (hi[1] - lo[1]) * (ohi[1] - olo[1]))
    for _ in range(12):
        naer = [min(O, key=lambda o, q=f(p): (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2) for p in Y]
        d = [math.dist(f(p), n) for p, n in zip(Y, naer)]
        g = sorted(d)[int(len(d) * 0.9)]
        f = minste(*zip(*[(p, n) for p, n, e in zip(Y, naer, d) if e <= g]))
    d = sorted(math.dist(f(p), min(O, key=lambda o, q=f(p): (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2)) for p in Y)
    print(f"  avvik fra omrisset: median {d[len(d) // 2] * 111:.1f} km, 90 % under {d[int(len(d) * 0.9)] * 111:.1f} km, {len(Y)} punkter")
    return f


if __name__ == "__main__":
    D = json.loads((ROT / "land/botswana/data/botswana.json").read_text())
    O = omriss()
    for y in [int(a) for a in sys.argv[1:]] or AAR:
        if not (KART / f"{y}.svg").exists():
            print(y, "mangler")
            continue
        print(y)
        K, s = navngi(y, list(D["circles"][str(y)]))
        f = georef(K, O)
        ut = {}
        for k, q in K:
            ut.setdefault(k, []).extend([[round(v, 5) for v in f(p)] for p in r + r[:1]] for r in q["ringer"] if len(r) > 3)
        (KART / f"k{y}.json").write_text(json.dumps(ut))
        farger = {}
        for k, q in K:
            farger.setdefault(next(iter(D["byDistrict"][str(y)].get(k, {"s": {"?": 1}})["s"])), set()).add(q["fyll"])
        print("  farger", {p: sorted(v) for p, v in farger.items()})
