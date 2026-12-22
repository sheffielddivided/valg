"""Leser flatene i Wikimedia-kartene (svg) til polygoner. Bare stiene i laget med kretsene, med fyllfarge og flere enn tre punkter."""
import math
import re
import xml.etree.ElementTree as ET

NS = "{http://www.w3.org/2000/svg}"
TALL = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def matrise(t):
    m = (1, 0, 0, 1, 0, 0)
    for navn, a in re.findall(r"(\w+)\(([^)]*)\)", t or ""):
        a = [float(x) for x in TALL.findall(a)]
        n = {"translate": lambda: (1, 0, 0, 1, a[0], a[1] if len(a) > 1 else 0), "matrix": lambda: tuple(a), "scale": lambda: (a[0], 0, 0, a[1] if len(a) > 1 else a[0], 0, 0),
             "rotate": lambda: (math.cos(math.radians(a[0])), math.sin(math.radians(a[0])), -math.sin(math.radians(a[0])), math.cos(math.radians(a[0])), 0, 0)}[navn]()
        m = gang(m, n)
    return m


def gang(p, q):
    a, b, c, d, e, f = p
    g, h, i, j, k, l = q
    return (a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f)


def punkter(d):
    """Stien som ringer av punkter. Kurver deles i fire."""
    ringer, ring, x, y, sx, sy, px, py = [], [], 0, 0, 0, 0, 0, 0
    for k, arg in re.findall(r"([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)", d):
        a = [float(v) for v in TALL.findall(arg)]
        rel, K = k.islower(), k.upper()
        if K == "Z":
            if ring:
                ringer.append(ring)
            ring, x, y = [], sx, sy
            continue
        n = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7}[K]
        for i in range(0, len(a) - n + 1, n):
            v = a[i:i + n]
            if K == "H":
                nx, ny = (x if rel else 0) + v[0], y
            elif K == "V":
                nx, ny = x, (y if rel else 0) + v[0]
            else:
                nx, ny = (x if rel else 0) + v[-2], (y if rel else 0) + v[-1]
            if K == "M" and i == 0:
                if ring:
                    ringer.append(ring)
                ring, sx, sy = [], nx, ny
            if not ring and not (K == "M" and i == 0):
                ring.append((x, y))
            if K in "CS":
                ox, oy = (x, y) if rel else (0, 0)
                c2 = (ox + v[-4], oy + v[-3])
                c1 = (ox + v[0], oy + v[1]) if K == "C" else (2 * x - px, 2 * y - py)
                for t in (0.25, 0.5, 0.75):
                    u = 1 - t
                    ring.append(tuple(u ** 3 * p + 3 * u * u * t * q + 3 * u * t * t * r + t ** 3 * s for p, q, r, s in zip((x, y), c1, c2, (nx, ny))))
                px, py = c2
            else:
                px, py = nx, ny
            ring.append((nx, ny))
            x, y = nx, ny
    if ring:
        ringer.append(ring)
    return ringer


def areal(r):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) / 2


def midt(r):
    A = areal(r) or 1e-9
    return tuple(sum((a[i] + b[i]) * (a[0] * b[1] - b[0] * a[1]) for a, b in zip(r, r[1:] + r[:1])) / (6 * A) for i in (0, 1))


def flater(sti):
    """[{id, fyll, ringer, areal, midt}] i kartets egne enheter."""
    rot = ET.parse(sti).getroot()
    ut = []

    def gaa(e, m):
        m = gang(m, matrise(e.get("transform")))
        for c in e:
            if c.tag in (NS + "defs", NS + "clipPath"):
                continue
            if c.tag == NS + "path" and c.get("d"):
                s = dict(q.split(":", 1) for q in (c.get("style") or "").split(";") if ":" in q)
                fyll = s.get("fill", c.get("fill"))
                M = gang(m, matrise(c.get("transform")))
                R = [[(M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]) for x, y in r] for r in punkter(c.get("d"))]
                R = [r for r in R if len(r) > 3]
                if R:
                    st = max(R, key=lambda r: abs(areal(r)))
                    ut.append({"id": c.get("id"), "fyll": fyll, "strek": s.get("stroke"), "ringer": R, "areal": abs(areal(st)), "midt": midt(st)})
            else:
                gaa(c, m)
    gaa(rot, (1, 0, 0, 1, 0, 0))
    return ut
