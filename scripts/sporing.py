"""Sporer fargeflatene i et kart lagret som bilde (png) til polygoner med felles grenser. Krever numpy, scipy og pillow.

Hver sammenhengende flate med én farge blir et område. Tallene i flatene fylles igjen, og streken mellom flatene deles på midten.
Grensen mellom to områder forenkles én gang, slik at naboene får nøyaktig de samme punktene.
"""
import math

import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None


def flater(sti, ramme, farger=None, minst=150, strek=5, tynn=0.9):
    """[{nr, fyll, ringer, areal, midt}] i piksler. ramme er (venstre, øverst, høyre, nederst) som andeler av bredden."""
    b = np.asarray(Image.open(sti).convert("RGB")).astype(np.int32)
    w = b.shape[1]
    v, o, h, n = (int(r * w) for r in ramme)
    b = b[o:n, v:h]
    kode = (b[..., 0] << 16) | (b[..., 1] << 8) | b[..., 2]
    L = np.zeros(kode.shape, np.int32)
    fyll = [None]
    for k, antall in sorted(zip(*np.unique(kode, return_counts=True)), key=lambda t: -t[1]):
        if antall < minst:
            break
        if k in (0xFFFFFF, 0) or (farger and f"#{k:06x}" not in farger):
            continue
        m, ant = nd.label(kode == k)
        st = np.bincount(m.ravel())
        for i in np.flatnonzero(st >= minst):
            if i and nd.binary_erosion(m == i, iterations=3).any() if st[i] < 4000 else i:
                fyll.append(f"#{k:06x}")
                L[m == i] = len(fyll) - 1
    land = L > 0
    lukket = nd.binary_fill_holes(nd.binary_closing(np.pad(land, 2 * strek), iterations=strek))[2 * strek:-2 * strek, 2 * strek:-2 * strek]
    # Tallene er hull i flatene og skal få farge fra flaten de står i, ikke fra nærmeste piksel i en nabo. Hull fylles derfor først.
    for i in range(1, len(fyll)):
        s = nd.find_objects((L == i).astype(np.int8))[0]
        d = L[s]
        d[nd.binary_fill_holes(d == i) & (d == 0)] = i
    naer = nd.distance_transform_edt(L == 0, return_distances=False, return_indices=True)
    G = np.where(lukket, L[tuple(naer)], 0)
    return spor(G, fyll, tynn, v, o)


def navngitte(b, fro, maks=6):
    """Flatene i et lite bilde (h, w, 3) som {navn: maske}, fra frø {navn: [(x, y), …]}. Små biter uten frø går til nærmeste flate med samme farge."""
    kode = (b[..., 0].astype(int) << 16) | (b[..., 1].astype(int) << 8) | b[..., 2]
    biter, farge = np.zeros(kode.shape, np.int32), [None]
    for k, antall in zip(*np.unique(kode, return_counts=True)):
        r, g, bl = k >> 16, k >> 8 & 255, k & 255
        if antall < maks or min(r, g, bl) > 240 or max(r, g, bl) < 30:
            continue
        m, n = nd.label(kode == k)
        for i in np.flatnonzero(np.bincount(m.ravel(), minlength=n + 1) >= maks):
            if i:
                farge.append(k)
                biter[m == i] = len(farge) - 1
    eier = {}
    for navn, pp in fro.items():
        for x, y in pp:
            v = next((v for r in range(1, 9) if (v := biter[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1]).any()), biter[:1, :1])
            n = np.bincount(v.ravel(), minlength=len(farge))
            n[0] = 0
            if not n.max() or eier.get(int(n.argmax()), navn) != navn:
                raise ValueError(f"frø {navn} ({x}, {y}) treffer {eier.get(int(n.argmax()))}")
            eier[int(n.argmax())] = navn
    ut = {navn: np.isin(biter, [i for i, e in eier.items() if e == navn]) for navn in fro}
    avst = {e: nd.distance_transform_edt(~ut[e]) for e in ut}
    los = []
    for i in range(1, len(farge)):
        if i not in eier:
            kand = [(avst[e][biter == i].min(), e) for j, e in eier.items() if farge[j] == farge[i]]
            if kand:
                ut[min(kand)[1]] |= biter == i
            los.append((*[round(float(v)) for v in nd.center_of_mass(biter == i)[::-1]], int((biter == i).sum()), min(kand) if kand else None))
    return ut, los


def forstorr(masker, punkter, form, glatt=0.6):
    """Hvilken flate (nummer i masker) hvert punkt i et finere rutenett hører til. punkter er (y, x) i det lille bildet, 0 der ingen flate er nær."""
    alle = np.any(masker, 0)
    best, G = np.full(form, 0.12), np.zeros(form, np.int32)
    for i, m in enumerate(masker, 1):
        fylt = m | (nd.binary_fill_holes(m) & ~(alle & ~m))
        (ys, xs) = nd.find_objects(fylt.astype(np.int8))[0]
        naer = (punkter[0] > ys.start - 4) & (punkter[0] < ys.stop + 4) & (punkter[1] > xs.start - 4) & (punkter[1] < xs.stop + 4)
        r = nd.find_objects(naer.astype(np.int8))
        if not r:
            continue
        r = r[0]
        v = nd.map_coordinates(nd.gaussian_filter(fylt.astype(np.float32), glatt), [p[r] for p in punkter], order=1, mode="nearest")
        t = v > best[r]
        best[r][t], G[r][t] = v[t], i
    return G


def spor(G, fyll, tynn=0.9, v=0, o=0):
    G = np.pad(G, 1)
    # Et kryss er et hjørne der tre eller flere ulike områder møtes. Der starter og slutter alle grenser.
    a, b, c, d = G[:-1, :-1], G[:-1, 1:], G[1:, :-1], G[1:, 1:]
    ulike = (a != b).astype(int) + (b != d) + (d != c) + (c != a)
    kryss = ulike > 2
    ut = []
    for i, funn in enumerate(nd.find_objects(G), 1):
        if funn is None:
            continue
        ys, xs = funn
        y0, x0 = ys.start - 1, xs.start - 1
        m = G[y0:ys.stop + 1, x0:xs.stop + 1] == i
        neste = {}

        def kant(p, q):
            neste.setdefault(p, []).append(q)
        for y, x in np.argwhere(m[1:, :] & ~m[:-1, :]):
            kant((x, y + 1), (x + 1, y + 1))
        for y, x in np.argwhere(m[:-1, :] & ~m[1:, :]):
            kant((x + 1, y + 1), (x, y + 1))
        for y, x in np.argwhere(m[:, :-1] & ~m[:, 1:]):
            kant((x + 1, y), (x + 1, y + 1))
        for y, x in np.argwhere(m[:, 1:] & ~m[:, :-1]):
            kant((x + 1, y + 1), (x + 1, y))
        ringer = []
        while neste:
            p = start = next(iter(neste))
            r, forrige = [], None
            while True:
                r.append(p)
                valg = neste[p]
                q = valg[0]
                if len(valg) > 1 and forrige:  # to hjørner møtes: hold til høyre, så flaten ikke deles på skrått
                    dx, dy = p[0] - forrige[0], p[1] - forrige[1]
                    q = next((t for t in valg if (t[0] - p[0], t[1] - p[1]) == (-dy, dx)), q)
                valg.remove(q)
                if not valg:
                    del neste[p]
                forrige, p = p, q
                if p == start:
                    break
            ringer.append(forenkle([(int(x) + x0, int(y) + y0) for x, y in r], kryss, tynn))
        ringer = [[(x - 1 + v, y - 1 + o) for x, y in r] for r in ringer if len(r) > 2]
        if ringer:
            st = max(ringer, key=lambda r: abs(areal(r)))
            ut.append({"nr": i, "fyll": fyll[i], "ringer": ringer, "areal": abs(areal(st)), "midt": midt(st)})
    return ut


def forenkle(r, kryss, tynn):
    k = [i for i, (x, y) in enumerate(r) if kryss[y - 1, x - 1]]
    if not k:
        s = r.index(min(r))
        r = r[s:] + r[:s]
        k = sorted({0, max(range(len(r)), key=lambda i: (math.dist(r[i], r[0]), r[i]))})
    r = r[k[0]:] + r[:k[0]]
    k = [i - k[0] for i in k] + [len(r)]
    r = r + r[:1]
    ut = []
    for a, b in zip(k, k[1:]):
        d = r[a:b + 1]
        snu = d[0] > d[-1] or (d[0] == d[-1] and d[1] > d[-2])
        if d[0] == d[-1]:
            m = max(range(len(d)), key=lambda i: (math.dist(d[i], d[0]), d[i]))
            u = dp(d[:m + 1], tynn)[:-1] + dp(d[m:], tynn) if not snu else (dp(d[::-1][:len(d) - m], tynn)[:-1] + dp(d[::-1][len(d) - 1 - m:], tynn))[::-1]
        else:
            u = dp(d[::-1], tynn)[::-1] if snu else dp(d, tynn)
        ut += u[:-1]
    return ut


def dp(p, tol):
    """Douglas–Peucker uten rekursjon."""
    P = np.array(p, float)
    behold = np.zeros(len(p), bool)
    behold[[0, -1]] = True
    ko = [(0, len(p) - 1)]
    while ko:
        a, b = ko.pop()
        if b - a < 2:
            continue
        d = P[b] - P[a]
        n = math.hypot(*d)
        q = P[a + 1:b] - P[a]
        e = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n else np.hypot(q[:, 0], q[:, 1])
        i = int(e.argmax())
        if e[i] > tol:
            behold[a + 1 + i] = True
            ko += [(a, a + 1 + i), (a + 1 + i, b)]
    return [t for t, k in zip(p, behold) if k]


def areal(r):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) / 2


def midt(r):
    A = areal(r) or 1e-9
    return tuple(sum((a[i] + b[i]) * (a[0] * b[1] - b[0] * a[1]) for a, b in zip(r, r[1:] + r[:1])) / (6 * A) for i in (0, 1))
