"""Lager kretsflatene for 1965, 1994, 2004, 2014 og 2024 av png-utgaver av Wikimedia-kartene, fordi svg-filene ikke lot seg laste ned.

I 1965 er alle kretsene synlige i hovedkartet. I 1994 er Gaborone forstørret, og en ramme i hovedkartet viser hvor. Kartet for 2024 har fire forstørrede utsnitt (Lobatse, Gaborone, Francistown og Selebi-Phikwe) som er merket med halvgjennomsiktige ruter i hovedkartet.
Kretsene spores i hovedkartet, og innenfor rutene brukes utsnittene. I 2014 er rammene gjennomsiktige, så utsnittene tilpasses
hovedkartet direkte. I 2004 dekker merkelappene kartet, men utsnittene er de samme som i 2014 og plasseres derfor likt.
Kretsnumrene er lest av kartet for hånd. Fargene kontrolleres mot partiet som vant.

Kjør: python3 scripts/botswana/kretsbilde.py [år …] (krever numpy, scipy og pillow)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import RBFInterpolator
from scipy.optimize import minimize
from scipy.spatial import cKDTree

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
import sporing  # noqa: E402
from byggefelles import slug  # noqa: E402
from kretskart import KART, ROT, georef, omriss, ytterkant  # noqa: E402

NAVN = """Chobe|Maun North|Maun East|Maun West|Ngami|Okavango West|Okavango East|Tati East|Tati West|Francistown East|Francistown South|Francistown West|Nata-Gweta|Nkange|Shashe West|Tonota|Bobirwa|Mmadinare
Selebi-Phikwe East|Selebi-Phikwe West|Palapye|Tswapong North|Mahalapye East|Mahalapye West|Tswapong South|Shoshong|Serowe North|Serowe South|Serowe West|Boteti East|Boteti West|Kgatleng Central|Kgatleng East|Kgatleng West|Gaborone Central|Gaborone North
Gaborone South|Gaborone Bonnington North|Gaborone Bonnington South|Tlokweng|Gamalete|Mogoditshane East|Mogoditshane West|Gabane-Mmankgodi|Mmopane-Metsimotlhabe|Thamaga-Kumakwane|Molepolole South|Molepolole North|Lentsweletau-Lephephe|Letlhakeng|Takatokwane
Lobatse|Goodhope-Mmathethe|Kanye East|Kanye West|Moshupa-Manyana|Jwaneng-Mabutsane|Kgalagadi North|Kgalagadi South|Ghanzi|Charleshill""".replace("\n", "|").split("|")
HOVED = {1: (313, 63), 2: (222, 118), 3: (258, 173), 4: (123, 201), 5: (126, 136), 6: (110, 75), 7: (185, 59), 8: (489, 257), 9: (471, 212), 13: (390, 176), 14: (452, 201), 15: (445, 245), 16: (464, 269), 17: (543, 307), 18: (499, 285), 21: (461, 324),
         22: (487, 337), 23: (441, 398), 24: (436, 368), 25: (473, 367), 26: (402, 385), 27: (445, 303), 28: (399, 335), 29: (393, 296), 30: (378, 243), 31: (292, 228), 32: (399, 453), 33: (419, 450), 34: (397, 429), 41: (369, 497), 46: (347, 477), 47: (343, 467), 48: (353, 451),
         49: (372, 424), 50: (337, 426), 51: (259, 420), 53: (325, 532), 54: (350, 508), 55: (323, 508), 56: (336, 481), 57: (269, 472), 58: (105, 431), 59: (108, 539), 60: (190, 310), 61: (38, 340)}
# Utsnittene: (rammen i bildet, stedet i hovedkartet, frø). Stedet er funnet ved å tilpasse utsnittet til fargene som skinner gjennom merkelappen.
UTSNITT = {
    "A": ((402, 525, 506, 624), (357.98, 507.09, 371.96, 518.37), {41: [(443, 544), (447, 618)], 52: [(457, 581)], 53: [(404, 612)], 54: [(411, 562)], 56: [(416, 537)]}),
    "B": ((540, 388, 946, 624), (351.5, 462.2, 400.5, 488), {32: [(896, 392)], 33: [(894, 459)], 34: [(799, 409)], 35: [(764, 515)], 36: [(771, 455)], 37: [(746, 559)], 38: [(746, 501)], 39: [(733, 528)], 40: [(818, 529)], 41: [(674, 604)], 42: [(733, 488)], 43: [(687, 502)],
                                                                44: [(647, 563)], 45: [(673, 465)], 46: [(587, 491)], 47: [(597, 417)], 48: [(610, 392)], 49: [(701, 409)], 56: [(567, 608)]}),
    "C": ((687, 257, 813, 353), (466.51, 237.9, 481.16, 249.27), {8: [(804, 345), (730, 340)], 9: [(744, 268)], 10: [(787, 302)], 11: [(783, 330)], 12: [(753, 305)], 15: [(700, 326)], 16: [(707, 352)]}),
    "D": ((847, 257, 946, 353), (494.59, 292.22, 504.35, 303.0), {18: [(932, 330)], 19: [(912, 304)], 20: [(882, 301)]}),
}
# Hovedkartet er tegnet grovere enn utsnitt B. Disse kryssene finnes i begge: (x, y i hovedkartet, x, y i utsnittet).
KRYSS_B = [(384.5, 468, 800.75, 446.25), (380.5, 465.5, 768, 406.25), (386, 472.1, 817.5, 469.5), (395.25, 478.65, 911.75, 544.5), (364.6, 469, 652.5, 446), (365.25, 476.5, 644.5, 522.5), (354.75, 480.5, 575, 581.5), (366.5, 485.75, 637, 604.25),
           (374.25, 483.5, 714.5, 585.5), (351.5, 479.25, 540, 566.25), (375.25, 487.75, 722.5, 623.75), (351.5, 471.75, 540, 447.5), (401, 477.75, 945.75, 537), (373, 478.75, 715.5, 525.5)]

# Kart der alle kretsene er synlige i hovedkartet: (navn i tegnforklaringens rekkefølge, høyre kant, nederste kant, frø).
ENKLE = {1965: ("Maun/Chobe|Okavango|Ngami|Ghanzi|Kgalagadi|Tati West|Francistown/Tati East|Sebina/Gweta|Nkange|Boteti|Tonota|Mmadinare|Bobirwa|Serowe North|Serowe South|Tswapong North|Tswapong South|Shoshong|Mahalapye|Kgatleng/Tlokweng|Mochudi|"
                "Molepolole North|Molepolole East|Kweneng South|Kweneng West|Gaborone/Ramotswa|Moshupa|Kanye South|Kanye North|Ngwaketse/Kgalagadi|Lobatse/Barolong", 800, 850,
                [(382, 150), (207, 145), (189, 270), (231, 420), (165, 645), (631, 285), (653, 335), (516, 235), (595, 232), (433, 340), (587, 330), (643, 405), (717, 400), (568, 370), (588, 420), (640, 440), (630, 470), (518, 465), (588, 510), (550, 590), (528, 582),
                 (449, 583), (480, 582), (468, 608), (390, 570), (500, 622), (460, 628), (442, 643), (400, 618), (397, 690), (470, 680)])}


NAVN1994 = ("North East|Sebina Gweta|Maun/Chobe|Boteti|Serowe North|Serowe South|South East|Ghanzi|Letlhakeng|Mahalapye|Francistown East|Ngami|Ngwaketse West|Barolong|Palapye|Tswapong South|Tswapong North|Mmadinare|Gaborone West|Gaborone Central|Gaborone North|"
            "Gaborone South|Francistown West|Kgatleng East|Kgatleng West|Lobatse|Selebi/Phikwe|Nkange|Tonota|Bobirwa|Shoshong|Lentsweletau|Kgalagadi|Ngwaketse South|Molepolole|Mogoditshane|Kanye|Moshupa|Thamaga|Okavango")
FRO1994 = {1: [(640, 302)], 2: [(503, 220)], 3: [(372, 150)], 4: [(428, 355)], 5: [(568, 412)], 6: [(585, 450)], 7: [(484, 652)], 8: [(227, 417)], 9: [(370, 574)], 10: [(572, 543)], 11: [(656, 342)], 12: [(192, 238)], 13: [(387, 672)], 14: [(440, 716)], 15: [(605, 440)],
           16: [(617, 505)], 17: [(650, 458)], 18: [(655, 425)], 23: [(636, 340)], 24: [(549, 605)], 25: [(514, 600)], 26: [(473, 693)], 27: [(655, 404)], 28: [(599, 264)], 29: [(580, 354)], 30: [(718, 425)], 31: [(514, 508)], 32: [(482, 573)], 33: [(152, 650)],
           34: [(438, 704)], 35: [(460, 610)], 37: [(432, 670)], 38: [(460, 666)], 39: [(458, 622)], 40: [(214, 112)]}
GAB1994 = {32: [(950, 142)], 39: [(906, 230)], 36: [(969, 234)], 21: [(1062, 210)], 25: [(1166, 195)], 20: [(1050, 262)], 19: [(971, 306)], 22: [(1033, 328)], 7: [(1068, 372)]}
NAVN2004 = ("Chobe|Maun East|Maun West|Ngami|Okavango|Tati East|Tati West|Francistown East|Francistown South|Francistown West|Nata Gweta|Nkange|Shashe West|Tonota|Bobonong|Mmadinare|Selebi-Phikwe East|Selebi-Phikwe West|Lerala-Maunatlala|Palapye|Sefhare-Ramokgonami|"
            "Mahalapye East|Mahalapye West|Shoshong|Serowe North|Serowe West|Serowe South|Boteti East|Boteti West|Mochudi East|Mochudi West|Gaborone Central|Gaborone North|Gaborone South|Gaborone Bonnington North|Gaborone Bonnington South|Tlokweng|Ramotswa|Mogoditshane|"
            "Gabane Mmankgodi|Thamaga Kumakwane|Molepolole North|Molepolole South|Lentsweletau Mmopane|Letlhakeng Lephepe|Takatokwane|Lobatse|Goodhope Mabule|Ngwaketse North|Kanye North|Kanye South|Moshupa Manyana|Ngwaketse West|Kgalagadi North|Kgalagadi South|Ghanzi North|Ghanzi South")
FRO2004 = {1: [(434, 73)], 2: [(403, 218)], 3: [(290, 208)], 4: [(144, 197)], 5: [(270, 94)], 6: [(664, 288)], 7: [(648, 271), (659, 350)], 11: [(489, 185)], 12: [(621, 262)], 13: [(576, 331)], 14: [(608, 352)], 15: [(728, 392)], 16: [(659, 404)], 19: [(656, 459)],
           20: [(614, 453)], 21: [(666, 497)], 22: [(613, 518)], 23: [(597, 503)], 24: [(517, 497)], 25: [(625, 390)], 26: [(562, 392)], 27: [(570, 447)], 28: [(486, 302)], 29: [(479, 372)], 30: [(553, 636)], 31: [(537, 606)], 37: [(506, 668), (532, 652)], 38: [(501, 692), (494, 711)],
           40: [(498, 661)], 41: [(464, 632)], 44: [(509, 570)], 45: [(460, 550)], 46: [(394, 585)], 47: [(499, 705)], 48: [(478, 740)], 49: [(448, 726)], 50: [(473, 681)], 51: [(460, 684)], 52: [(477, 665)], 53: [(307, 635)], 54: [(73, 589)], 55: [(197, 720)], 56: [(334, 439)], 57: [(67, 465)]}
NAVN2014 = [{"Ngwaketse North": "Mmathethe Molapowabojang", "Ngwaketse West": "Jwaneng Mabutsane", "Letlhakeng Lephepe": "Letlhakeng Lephephe"}.get(n, n) for n in NAVN2004.split("|")]
# Kartet for 2004 har grensene fra 2004, men bruker navnene fra 2014 på kretser som skiftet navn.
NAVN_I_2004 = {"Shashe West": "Tonota North", "Tonota": "Tonota South", "Bobonong": "Bobirwa", "Lerala-Maunatlala": "Tswapong North", "Sefhare-Ramokgonami": "Tswapong South", "Serowe North": "Serowe North East", "Serowe West": "Serowe North West", "Boteti East": "Boteti North",
               "Boteti West": "Boteti South", "Mochudi East": "Kgatleng East", "Mochudi West": "Kgatleng West", "Gaborone Bonnington North": "Gaborone West North", "Gaborone Bonnington South": "Gaborone West South", "Tlokweng": "South East North", "Ramotswa": "South East South",
               "Gabane Mmankgodi": "Kweneng South East", "Thamaga Kumakwane": "Kweneng South", "Lentsweletau Mmopane": "Kweneng East", "Letlhakeng Lephepe": "Letlhakeng East", "Takatokwane": "Letlhakeng West", "Goodhope Mabule": "Barolong", "Ngwaketse North": "Ngwaketse South", "Moshupa Manyana": "Moshupa"}
# Fargetrinnene i tegnforklaringene: vinnerens stemmeandel fra og med (første trinn, steglengde, farger)
RODE = "ffc4c6 ff9ea1 ff787d ff545a ff2e36 e51d25 bf181f 991319 730f12 4d0a0c 260406".split()
GULE = "fee795 fedb67 fed239 fec606 dfac01 c19401 a27d01 7f6201".split()
TRINN = {1994: (35, 5, {"BDP": RODE, "BNF": GULE}), 2004: (35, 5, {"BDP": RODE, "BNF": GULE, "BCP": ["cfe6ad"]}),
         2014: (30, 10, {"BDP": "ffa4a6 ff8487 ff454c d00013 850309 420104".split(), "UDC": "f2b26e f2913b e97810".split(), "BCP": "cfe6ad a4d265".split()})}
FRO2014 = {1: [(381, 82)], 2: [(401, 206)], 3: [(269, 222)], 4: [(205, 263)], 5: [(145, 107)], 6: [(684, 345)], 7: [(655, 272)], 11: [(491, 178)], 12: [(600, 243)], 13: [(625, 307)], 14: [(633, 347)], 15: [(740, 431)], 16: [(692, 427)], 19: [(694, 468)], 20: [(633, 448)],
           21: [(667, 495)], 22: [(619, 519)], 23: [(598, 499)], 24: [(521, 496)], 25: [(614, 422)], 26: [(555, 400)], 27: [(597, 457)], 28: [(480, 372)], 29: [(413, 340)], 30: [(559, 632)], 31: [(544, 599)], 37: [(513, 658), (538, 647)], 38: [(513, 667)], 40: [(506, 655)], 41: [(474, 631)],
           44: [(519, 581)], 45: [(492, 544)], 46: [(331, 565)], 47: [(506, 695)], 48: [(482, 733)], 49: [(409, 694)], 50: [(483, 676)], 51: [(436, 667)], 52: [(452, 652)], 53: [(312, 634)], 54: [(114, 588)], 55: [(154, 796)], 56: [(338, 441)], 57: [(73, 473)]}
# utsnitt: (ramme i 2004, ramme i 2014, omtrentlig rute i hovedkartet for 2014, frø i 2014)
UTSNITT14 = {
    "Francistown": ((827, 70, 991, 194), (845.5, 47, 1025.5, 182), (645.5, 313.7, 666.5, 330.1), {6: [(1014, 175), (910, 170)], 7: [(935, 62)], 8: [(1000, 100)], 9: [(985, 160)], 10: [(935, 125)], 13: [(850, 70)], 14: [(870, 172)]}),
    "Selebi-Phikwe": ((1103, 118, 1226, 222), (1083.5, 129, 1228, 251), (682.5, 388.5, 699.5, 403.4), {16: [(1090, 140), (1210, 235)], 17: [(1190, 175)], 18: [(1125, 170)]}),
    "Molepolole": ((845.5, 287, 987, 406.5), (832, 280, 988, 410), (480.8, 612.2, 516.2, 645.4), {40: [(980, 404)], 41: [(850, 380)], 42: [(890, 315)], 43: [(870, 350)], 44: [(960, 300)], 45: [(837, 300)]}),
    "Gaborone": ((1052.5, 322.5, 1247.5, 566), (1054, 318, 1271, 588), (516.5, 633.2, 534.7, 658.3), {30: [(1260, 350)], 32: [(1170, 450)], 33: [(1210, 370)], 34: [(1148, 505)], 35: [(1130, 440)], 36: [(1115, 490)], 37: [(1250, 470), (1075, 540)], 39: [(1110, 415)], 40: [(1062, 480)], 44: [(1100, 340)]}),
}


def bilde(y):
    a = Image.open(KART / f"{y}.png").convert("RGBA")
    h = Image.new("RGBA", a.size, "white")
    h.alpha_composite(a)
    return np.asarray(h.convert("RGB"))


def enkelt(y, skala=4):
    navn, W, H, fro = ENKLE[y]
    b = bilde(y)[:H, :W].copy()
    b[600:, 515:] = 255  # tegnforklaringen
    M, los = sporing.navngitte(b, {i: [p] for i, p in enumerate(fro, 1)})
    print("biter uten tall", [q for q in los if q[3] and q[2] > 11])
    yy, xx = np.mgrid[0:H * skala, 0:W * skala].astype(np.float32)
    G = np.array([0, *M])[sporing.forstorr(list(M.values()), [(yy + 0.5) / skala - 0.5, (xx + 0.5) / skala - 0.5], yy.shape)]
    land = nd.binary_fill_holes(nd.binary_closing(G > 0, iterations=2 * skala))
    naer = nd.distance_transform_edt(G == 0, return_distances=False, return_indices=True)
    navn = [slug(n) for n in navn.split("|")]
    return sporing.spor(np.where(land, G[tuple(naer)], 0), [None, *navn], tynn=1.5), {n: "#%02x%02x%02x" % tuple(b[M[i]][0]) for i, n in enumerate(navn, 1)}


def sy(b, hoved, fro, utsnitt, skala):
    """Kretsnummer for hvert punkt i et rutenett skala ganger så fint som bildet. utsnitt: (navn, ramme, rute i hovedkartet, frø, funksjon fra hovedkartet til bildet)."""
    M, los = sporing.navngitte(hoved, fro)
    print("biter uten tall", [q for q in los if q[3] and q[2] > 11])
    H, W = hoved.shape[0] * skala, hoved.shape[1] * skala
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    px, py = (xx + 0.5) / skala, (yy + 0.5) / skala
    G = np.array([0, *M])[sporing.forstorr(list(M.values()), [py - 0.5, px - 0.5], (H, W))]
    farge = {k: tuple(hoved[m][0]) for k, m in M.items()}
    for navn, (u0, v0, u1, v1), (x0, y0, x1, y1), f2, til in utsnitt:
        U, los = sporing.navngitte(b[v0:v1, u0:u1], {k: [(x - u0, y - v0) for x, y in p] for k, p in f2.items()})
        farge |= {k: tuple(b[v0:v1, u0:u1][m][0]) for k, m in U.items() if k not in farge}
        print(navn, "biter uten tall", [q for q in los if q[3]])
        r = np.s_[int(y0 * skala) - 8:int(y1 * skala) + 12, int(x0 * skala) - 8:int(x1 * skala) + 12]
        u, v = til(px[r], py[r])
        u, v = u - u0, v - v0
        L = np.array([0, *U])[sporing.forstorr(list(U.values()), [v - 0.5, u - 0.5], u.shape, 1.2)]
        inne = (u > 1) & (u < u1 - u0 - 1) & (v > 1) & (v < v1 - v0 - 1)
        G[r] = np.where(inne, L, G[r])
    # Glipper langs skjøtene fylles fra nærmeste krets, men ikke utenfor landet.
    land = nd.binary_fill_holes(nd.binary_closing(np.pad(G > 0, 40), iterations=int(skala * 1.25)))[40:-40, 40:-40]
    naer = nd.distance_transform_edt(G == 0, return_distances=False, return_indices=True)
    G = np.where(land, G[tuple(naer)], 0)
    for i, r in enumerate(nd.find_objects(G), 1):  # løse fliser langs skjøtene
        if r is None:
            continue
        m, n = nd.label(G[r] == i)
        for j, a in enumerate(np.bincount(m.ravel())):
            if j and a < 4 * skala * skala and n > 1:
                G[r][m == j] = 0
    naer = nd.distance_transform_edt(G == 0, return_distances=False, return_indices=True)
    return np.where(land, G[tuple(naer)], 0), {k: "#%02x%02x%02x" % f for k, f in farge.items()}


def lineaer(ramme, rute):
    (u0, v0, u1, v1), (x0, y0, x1, y1) = ramme, rute
    return lambda x, y: (u0 + (x - x0) / (x1 - x0) * (u1 - u0), v0 + (y - y0) / (y1 - y0) * (v1 - v0))


def strekk_b(fra, til):
    k = np.array(KRYSS_B)
    k = {"hoved": k[:, :2], "utsnitt": k[:, 2:]}
    f = RBFInterpolator(k[fra], k[til], smoothing=0.5)

    def g(x, y):
        q = f(np.c_[np.ravel(x), np.ravel(y)])
        return q[:, 0].reshape(np.shape(x)), q[:, 1].reshape(np.shape(x))
    return g


def kart2024():
    b = bilde(2024)
    hoved = b[:640, :600].copy()
    for (_, s, _) in UTSNITT.values():  # merkelappene hører ikke til kartet
        x0, y0, x1, y1 = (int(v) for v in s)
        hoved[y0 - 2:y1 + 2, x0 - 2:x1 + 3] = 255
    hoved[520:, 398:] = hoved[375:, 535:] = 255  # utsnitt A og B
    return sy(b, hoved, {k: [p] for k, p in HOVED.items()}, [(n, r, s, f, strekk_b("hoved", "utsnitt") if n == "B" else lineaer(r, s)) for n, (r, s, f) in UTSNITT.items()], 8)


def kart1994():
    b = bilde(1994)
    hoved = b[:850, :820].copy()
    hoved[600:, 545:] = 255  # tegnforklaringen
    hoved[610:643, 475:513] = 255
    ramme, rute = (881, 104, 1212, 379), (476.3, 611.3, 511.6, 641.5)
    return sy(b, hoved, FRO1994, [("Gaborone", ramme, rute, GAB1994, lineaer(ramme, rute))], 5)


def kontroll(D, y, farge):
    """Sammenlikner parti og stemmeandel i dataene med fargen kretsen har i kartet."""
    fra, steg, skala = TRINN[y]
    avvik = []
    for k, c in farge.items():
        q = D["byDistrict"][str(y)][k]
        p, v = next(iter(q["s"])), q.get("v") or {}
        andel = 100 * v.get(p, 0) / sum(v.values()) if v else None
        L = skala.get(p, [])
        i = L.index(c[1:]) if c[1:] in L else None
        if i is None or andel is None or not fra + i * steg - 0.05 <= andel < fra + (i + 1) * steg + 0.05:
            avvik.append((k, p, andel and round(andel, 1), "fargen sier", None if i is None else fra + i * steg, c))
    print("  farge og stemmeandel stemmer for", len(farge) - len(avvik), "av", len(farge), *avvik, sep="\n    ")


def bue(K, f, O):
    """Kartene for 1994 og 2014 er tegnet i en annen projeksjon. En jevn andregradsstrekk legger ytterkanten på omrisset."""
    Y, O = np.array(ytterkant(K), float), np.array(O, float)
    tre = cKDTree(O * (0.92, 1))
    m, s = Y.mean(0), Y.std(0)

    def ledd(p):
        x, y = ((np.atleast_2d(p) - m) / s).T
        return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], 1)
    q = np.array([f(p) for p in Y])
    for _ in range(40):
        d, i = tre.query(q * (0.92, 1))
        g = d <= np.quantile(d, 0.92)
        c = np.linalg.lstsq(ledd(Y[g]), O[i[g]], rcond=None)[0]
        q = ledd(Y) @ c
    d = np.sort(tre.query(q * (0.92, 1))[0]) * 111
    print(f"  etter strekk: median {d[len(d) // 2]:.1f} km, 90 % under {d[int(len(d) * 0.9)]:.1f} km")
    return lambda p: tuple((ledd(p) @ c)[0])


def demning(b, x, y, bunn, farge):
    """Gaborone-demningen er hvit i kartet, men regnes til kretsen rundt (Gaborone South)."""
    m, _ = nd.label((b[y - 60:bunn, x - 70:x + 40] > 250).all(2))
    b[y - 60:bunn, x - 70:x + 40][m == m[60, 70]] = farge


def tilpass(b, ramme, rute):
    """Finner ruten i hovedkartet der utsnittet passer best, ved å sammenlikne fargene punkt for punkt."""
    u0, v0, u1, v1 = ramme
    s = (u1 - u0) / (rute[2] - rute[0])
    ut = [nd.gaussian_filter(b[..., c].astype(float), s / 2.5) for c in range(3)]
    ys, xs = np.mgrid[round(rute[1]) + 1:round(rute[3]) - 1, round(rute[0]) + 1:round(rute[2]) - 1]
    fasit = b[ys, xs].astype(float)
    full = lambda q: (q[0], q[1], q[0] + q[2], q[1] + q[2] * (v1 - v0) / (u1 - u0))  # samme målestokk begge veier

    def feil(q):
        u, v = lineaer(ramme, full(q))(xs + 0.5, ys + 0.5)
        return np.abs(np.stack([nd.map_coordinates(k, [v - 0.5, u - 0.5], order=1, mode="nearest") for k in ut], 2) - fasit).mean()
    q0 = np.array([rute[0], rute[1], rute[2] - rute[0]])
    r = min((minimize(feil, q0 + (dx, dy, 0), method="Nelder-Mead", options={"xatol": 0.02, "fatol": 0.02, "maxiter": 400}) for dx in (-1, 0, 1) for dy in (-1, 0, 1)), key=lambda r: r.fun)
    print("  rute", np.round(full(r.x), 1), "fargeavvik", round(feil(q0), 1), "->", round(r.fun, 1))
    return full(r.x)


def kart2014():
    b = bilde(2014).copy()
    ruter = {n: tilpass(b, r14, rute) for n, (_, r14, rute, _) in UTSNITT14.items()}
    demning(b, 1144, 531, 575, b[505, 1148])
    hoved = b[:872, :825].copy()
    for x0, y0, x1, y1 in ruter.values():
        hoved[int(y0) - 1:int(y1) + 2, int(x0) - 1:int(x1) + 2] = 255
    hoved[665:, 545:] = 255
    G, farge = sy(b, hoved, FRO2014, [(n, tuple(np.round(r14).astype(int) + (2, 2, -2, -2)), ruter[n], f, lineaer(r14, ruter[n])) for n, (_, r14, _, f) in UTSNITT14.items()], 5)
    return G, farge, ruter


def kart2004(ruter, f14):
    b = bilde(2004).copy()
    demning(b, 1130, 510, 555, b[487, 1155])
    for y, x in ((500, 599), (501, 599), (502, 599), (503, 598), (504, 598), (505, 597), (506, 597)):  # Mahalapye West er nesten dekket av en prikk
        b[y, 596:x] = b[518, 613]
    hoved = b[:865, :820].copy()
    for x0, y0, x1, y1 in ((640, 318, 665, 340), (677, 389, 699, 410), (470, 608, 511, 650), (507, 632, 530, 665)):
        hoved[y0:y1, x0:x1] = 255
    hoved[665:, 545:] = hoved[780:, 530:] = 255
    grov, _ = sy(b, hoved, FRO2004, [], 2)
    f = georef([(q["fyll"], q) for q in sporing.spor(grov, [None] + NAVN2004.split("|"))], omriss())
    hjorner = np.array([(0, 0, 1), (800, 0, 1), (0, 800, 1), (800, 800, 1)], float)
    T = lambda g, s: np.linalg.lstsq(hjorner, np.array([g((x * s, y * s)) for x, y, _ in hjorner]), rcond=None)[0].T
    A = np.linalg.inv(np.vstack([T(f14, 5), (0, 0, 1)])) @ np.vstack([T(f, 2), (0, 0, 1)])  # fra kartet for 2004 til kartet for 2014
    print("  2004 -> 2014", np.round(A[:2], 3).tolist())
    B = np.linalg.inv(A)
    ut = []
    for n, (r04, r14, _, fro) in UTSNITT14.items():
        x0, y0, x1, y1 = ruter[n]
        (X0, Y0, _), (X1, Y1, _) = B @ (x0, y0, 1), B @ (x1, y1, 1)
        rute, om = (X0, Y0, X1, Y1), lineaer(r04, r14)
        print("  ", n, np.round(rute, 1))
        fro = {k: [tuple(round(v) for v in om(*q)) for q in p] for k, p in fro.items()}
        ut.append((n, tuple(np.round(r04).astype(int) + (2, 2, -2, -2)), rute, fro, lineaer(r04, rute)))
    return sy(b, hoved, FRO2004, ut, 5)


if __name__ == "__main__":
    D = json.loads((ROT / "land/botswana/data/botswana.json").read_text())
    alt14 = None
    for y in [int(a) for a in sys.argv[1:]] or [2024, *ENKLE, 1994, 2004, 2014]:
        print(y)
        if y in ENKLE:
            F, farge = enkelt(y)
        else:
            navn = [slug(n) for n in {2024: NAVN, 1994: NAVN1994.split("|"), 2004: [NAVN_I_2004.get(n, n) for n in NAVN2004.split("|")], 2014: NAVN2014}[y]]
            if y in (2004, 2014) and not alt14:
                alt14 = kart2014()
            if y == 2004:
                G, farge = kart2004(alt14[2], georef([(q["fyll"], q) for q in sporing.spor(alt14[0], [None] + NAVN2014, tynn=1.5)], omriss()))
            else:
                G, farge = alt14[:2] if y == 2014 else {2024: kart2024, 1994: kart1994}[y]()
            F, farge = sporing.spor(G, [None, *navn], tynn=2.2 if y == 2024 else 1.5), {navn[k - 1]: v for k, v in farge.items()}
        K = [(f["fyll"], f) for f in F]
        print("mangler", set(D["circles"][str(y)]) ^ {k for k, _ in K})
        f = georef(K, omriss())
        if y in (1994, 2014):
            f = bue(K, f, omriss())
        (KART / f"k{y}.json").write_text(json.dumps({k: [[[round(v, 5) for v in f(p)] for p in r + r[:1]] for r in q["ringer"] if len(r) > 3] for k, q in K}))
        if y in TRINN:
            kontroll(D, y, farge)
        else:
            farger = {}
            for k, v in farge.items():
                farger.setdefault(next(iter(D["byDistrict"][str(y)].get(k, {"s": {"?": 1}})["s"])), set()).add(v)
            print("farger", {p: sorted(v) for p, v in farger.items()})
