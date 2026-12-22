"""Bygger datafilene for Mauritius-studien av valgmyndighetens kretsprotokoller og wikipediatabellene.

  python3 scripts/mauritius/hent_data.py && python3 scripts/mauritius/bygg_data.py [-v]
"""
import json
import re
import sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parent)]
from byggefelles import bygg_vdem, maler, skriv, stemmer, tall  # noqa: E402
from les_oec import les, plain  # noqa: E402

ROT = Path(__file__).resolve().parents[2]
RAW = ROT / "data/mauritius/raw"
UT = ROT / "land/mauritius/data"

KRETSER = ["Grand River North West and Port Louis West", "Port Louis South and Port Louis Central", "Port Louis Maritime and Port Louis East", "Port Louis North and Montagne Longue",
           "Pamplemousses and Triolet", "Grand Baie and Poudre d'Or", "Piton and Rivière du Rempart", "Quartier Militaire and Moka", "Flacq and Bon Accueil", "Montagne Blanche and Grand River South East",
           "Vieux Grand Port and Rose Belle", "Mahébourg and Plaine Magnien", "Rivière des Anguilles and Souillac", "Savanne and Black River", "La Caverne and Phoenix", "Vacoas and Floréal",
           "Curepipe and Midlands", "Belle Rose and Quatre Bornes", "Stanley and Rose Hill", "Beau Bassin and Petite Rivière", "Rodrigues"]

PARTIER = {
    "PTR": ("Arbeiderpartiet (PTr) med allierte", "PTr", "#c8102e"),
    "MSM": ("Militant Socialist Movement (MSM) med allierte", "MSM", "#e08a00"),
    "MMM": ("Mouvement Militant Mauricien (MMM) med allierte", "MMM", "#7a3b9a"),
    "PMSD": ("Parti Mauricien Social Démocrate (PMSD) og Gaëtan Duvals parti", "PMSD", "#2b6cb0"),
    "FSM": ("Hizbullah / Front Solidarité Mauricienne", "FSM", "#1b7f4d"),
    "OPR": ("Organisation du Peuple de Rodrigues", "OPR", "#5b7f1b"),
    "MR": ("Mouvement Rodriguais og Alliance Libération", "MR", "#17808a"),
    "OTH": ("Andre partier og uavhengige", "Andre", "#8a8f98"),
}
ORDEN = ["MMM", "PTR", "OPR", "MR", "OTH", "FSM", "PMSD", "MSM"]

# år: (kategori hos valgmyndigheten, dato, {liste: (gruppe, kort navn, mønster for partinavnet i protokollene)})
OPR = ("OPR", "OPR", r"organisation du peuple (de |du )?rodrig|^du peuple de rodrigues|^opr$|\bo\.p\.r")
MR = ("MR", "Mouvement Rodriguais", r"mouvement rodriguais|\(m\.?r\.?\)|^mr$")
VALG = {
    1967: (55, "1967-08-07", {"IP": ("PTR", "Independence Party", r"independence"), "PMSD": ("PMSD", "Parti Mauricien (PMSD)", r"mauricien social|social democrate")}),
    1976: (71, "1976-12-20", {"MMM": ("MMM", "MMM", r"mouvement militant mauricien(?! soc)|\bm\.?m\.?m\.?$"), "IP": ("PTR", "Independence Party", r"independence"), "PMSD": ("PMSD", "PMSD", r"parti mauricien social|social democrat"), "IFB": ("OTH", "Independent Forward Bloc", r"forward"), "OPR": OPR}),
    1982: (79, "1982-06-11", {"MMM": ("MMM", "MMM–PSM", r"mmm/psm"), "PAN": ("PTR", "Alliance Nationale (PTr m.fl.)", r"alliance nationale"), "PMSD": ("PMSD", "PMSD", r"mauricien social|social democrat"), "OPR": OPR}),
    1983: (87, "1983-08-21", {"MMM": ("MMM", "MMM", r"mouvement militant mauricien|^mouvement mauricien"), "MSM": ("MSM", "MSM–PTr–PMSD", r"msm/travail|mauricien social"), "OPR": OPR}),
    1987: (94, "1987-08-30", {"MMM": ("MMM", "Union (MMM m.fl.)", r"l'union"), "MSM": ("MSM", "Alliance (MSM–PTr–PMSD)", r"^alliance|msm- |mauricien social"), "OPR": OPR, "RPR": ("MR", "Rassemblement du Peuple Rodriguais", r"regroupement du peuple")}),
    1991: (85, "1991-09-15", {"MSM": ("MSM", "MSM–MMM", r"msm/mmm"), "PTR": ("PTR", "PTr–PMSD", r"travailliste/pmsd"), "OPR": OPR, "RPR": ("MR", "Rassemblement du Peuple Rodriguais", r"regroupement du peuple"), "HIZ": ("FSM", "Hizbullah", r"hizb")}),
    1995: (78, "1995-12-20", {"PTR": ("PTR", "PTr–MMM", r"travailliste/mmm|ptr/mmm"), "MSM": ("MSM", "MSM–RMM", r"msm-rmm"), "PGD": ("PMSD", "Parti Gaëtan Duval", r"gaetan duval"), "MMP": ("FSM", "MMP–Hizbullah", r"^mmp|hizb|mauricien pour la paix"),
                          "MMSM": ("OTH", "MMSM", r"mmsm"), "OPR": OPR, "MR": MR}),
    2000: (76, "2000-09-11", {"MSM": ("MSM", "MSM–MMM", r"msm\s*/\s*mmm|msm-mmm"), "PTR": ("PTR", "PTr–PMXD", r"travaill+iste-pmxd"), "HIZ": ("FSM", "Hizbullah", r"hizb"), "MDN": ("OTH", "Mouvement Démocratique National Raj Dayal", r"raj dayal|m\.?d\.?n"), "OPR": OPR, "MR": MR}),
    2005: (61, "2005-07-03", {"PTR": ("PTR", "Alliance Sociale (PTr m.fl.)", r"alliance sociale"), "MMM": ("MMM", "MMM–MSM–PMSD", r"msm/mmm"), "FSM": ("FSM", "Front Solidarité Mauricienne", r"front solidarit"), "MDN": ("OTH", "Mouvement Démocratique National Raj Dayal", r"raj dayal"), "OPR": OPR, "MR": MR}),
    2010: (28, "2010-05-05", {"PTR": ("PTR", "Alliance de l'Avenir (PTr–PMSD–MSM)", r"ptr-pmsd"), "MMM": ("MMM", "Alliance du Cœur (MMM–UN–MMSD)", r"mmm-un"), "FSM": ("FSM", "Front Solidarité Mauricienne", r"front solidarit"), "MR": MR, "OPR": OPR}),
    2014: (27, "2014-12-10", {"LEP": ("MSM", "Alliance Lepep (MSM–PMSD–ML)", r"alliance lepep"), "PTR": ("PTR", "Alliance de l'Unité (PTr–MMM)", r"parti travailliste"), "FSM": ("FSM", "Front Solidarité Mauricienne", r"front solidarit"), "REA": ("OTH", "Rezistans ek Alternativ", r"rezistans"), "OPR": OPR, "MR": MR}),
    2019: (23, "2019-11-07", {"MOR": ("MSM", "Alliance Morisien (MSM m.fl.)", r"alliance morisien"), "NAT": ("PTR", "Alliance Nationale (PTr–PMSD m.fl.)", r"alliance nationale|social democrate \(pmsd"), "MMM": ("MMM", "MMM", r"mouvement militant mauricien"),
                         "REF": ("OTH", "Reform Party", r"reform party"), "PKM": ("OTH", "Parti Kreol Morisien", r"kreol"), "C100": ("OTH", "100% Citoyens", r"100"), "FSM": ("FSM", "Front Solidarité Mauricienne", r"front solidarit"), "OPR": OPR, "MR": MR}),
    2024: (232, "2024-11-10", {"ADC": ("PTR", "Alliance du Changement (PTr–MMM m.fl.)", r"alliance du chan"), "LEP": ("MSM", "Alliance Lepep (MSM–PMSD m.fl.)", r"alliance lepep"), "LIN": ("OTH", "Linion Reform", r"linion reform"), "MBL": ("OTH", "Mouvman Bruneau Laurette", r"laurette"),
                          "FSM": ("FSM", "Front Solidarité Mauricienne", r"front solidarit"), "OPR": OPR, "LIB": ("MR", "Alliance Libération", r"liberation"), "MR": MR}),
}
# Folketellingen i 1972, hele befolkningen, slik valgmyndigheten bruker den (for 1967: tellingen i 1962 var grunnlaget).
FOLK = {"H": 428348, "M": 137173, "S": 24374, "G": 261439}


def beste_tapere(kand, folk=None, trinn=False):
    """Grunnloven, første vedlegg, paragraf 5. kand: [{l: liste, g: gruppe, p: prosent, e: valgt}] → indeksene i rekkefølge."""
    folk = folk or FOLK
    # I 1983 og 1987 stilte PMSD i allianse med MSM, men ble regnet som eget parti da setene ble delt ut. Det gir de offisielle setene i 1983 og fordelingen 5–3 som IPU oppgir for 1987.
    kand = [{**k, "l": "PMSD"} if k["l"] == "MSM" and re.search("mauricien social", k["raa"], re.I) else k for k in kand]
    seter = Counter(k["g"] for k in kand if k["e"])
    partier = Counter(k["l"] for k in kand if k["e"] and k["l"] != "IND")
    rang = [p for p, _ in partier.most_common()]
    tatt, ut = set(), []

    # Samme person kunne stille i flere kretser.
    def ledige(p=None, g=None):
        navn = {kand[i]["n"] for i in tatt} | {k["n"] for k in kand if k["e"]}
        return [i for i, k in enumerate(kand) if not k["e"] and i not in tatt and k["n"] not in navn and k["l"] != "IND" and k["g"] and (p is None or k["l"] == p) and (g is None or k["g"] == g)]

    def gruppe(p=None):
        G = {kand[i]["g"] for i in ledige(p)}
        return max(G, key=lambda g: (folk[g] / (seter[g] + 1), max(kand[i]["p"] for i in ledige(p, g)))) if G else None

    def gi(p, g, steg):
        L = ledige(p, g)
        if not L:
            return False
        i = max(L, key=lambda i: kand[i]["p"])
        tatt.add(i)
        seter[kand[i]["g"]] += 1
        ut.append((i, steg))
        return True

    for _ in range(4):
        if (g := gruppe()):
            gi(None, g, 1)
    storst = rang[0]
    for _ in range(sum(kand[i]["l"] != storst for i, _ in ut)):
        gi(storst, gruppe(storst), 2)
    for p in [p for p in rang if p not in {kand[i]["l"] for i, _ in ut}]:
        if len(ut) < 8 and p != storst and (g := gruppe(p)):
            gi(p, g, 3)
    while len(ut) < 8 and len(rang) > 1:
        foer = len(ut)
        for p in rang[1:]:
            if len(ut) < 8 and (g := gruppe(p)):
                gi(p, g, 4)
        if len(ut) == foer:
            break
    return ut


def protokoller(aar):
    F = sorted((RAW / "oec").glob(f"{VALG[aar][0]}-*.pdf"))
    ut = {}
    with ProcessPoolExecutor(4) as ex:
        for d in ex.map(les, F):
            if not d["nr"] or d["nr"] in ut:  # nummeret mangler eller er feil i overskriften
                d["nr"] = next((i + 1 for i, k in enumerate(KRETSER) if plain(k)[:9] in plain(d["topp"])), None)
            if d["nr"]:
                ut[d["nr"]] = d
            else:
                print("   uten nummer:", d["gyldige"], len(d["kand"]))
    return ut


def liste(aar, parti):
    p = re.sub(r"^national raj dayal\) (?=\w)", "", plain(parti.replace("’", "'")))
    for k, (_, _, m) in VALG[aar][2].items():
        if re.search(m, p):
            return k
    return "IND" if re.fullmatch(r"\W*(nil?|none|independent)?\W*", p) else "ANDRE"


# Raden mangler i protokollen slik den lar seg lese (navn og parti er flyttet inn i raden over). (år, krets, stemmer): (navn, liste, gruppe)
RETTELSER = {
    (2019, 1, 9213): ("CHUKOWRY, Marie Christiane Dorine", "MOR", "G"), (2019, 1, 9199): ("ARMANCE, Patrice Kursley", "NAT", "G"),
    (2019, 16, 11418): ("ITTOO, Ashley", "MOR", "H"), (2019, 16, 11393): ("ANQUETIL, Marie Genevieve Stephanie", "NAT", "G"),
}
# Beste tapere: (krets, begynnelsen av navnet). Kilde: Wikipedias tabeller over medlemmene, 2024 også valgmyndighetens vedtak. 1987 er beregnet, for der mangler en oversikt.
BESTE = {
    1967: [(2, "BALANCY"), (3, "MOHAMED"), (4, "RIMA"), (16, "BUSSIER"), (16, "NARRAINEN"), (16, "MAINGARD"), (18, "FORGET"), (20, "FRAN")],
    1976: [(2, "RAMOLY"), (8, "MOHAMED"), (10, "ASGARALLY"), (12, "DARGA"), (12, "WALTER"), (17, "MALHERBE"), (20, "SALESSE"), (20, "BIBI")],
    1982: [(15, "ROUSSETY"), (18, "GLOVER"), (21, "DUVAL"), (21, "FRAN")],
    1983: [(2, "RAMOLY"), (3, "NAWOOR"), (4, "MICHEL"), (4, "CANDAHOO"), (16, "CANABADY"), (18, "BERENGER"), (20, "MINERVE"), (20, "HENRY")],
    1987: None,
    1991: [(16, "DUVAL"), (15, "PEEROO"), (17, "MALHERBE"), (19, "CHADY")],
    1995: [(3, "BEEHARRY"), (17, "DUVAL"), (21, "VONMALLY"), (21, "NANCY")],
    2000: [(1, "DAVID"), (2, "JEEWAH"), (3, "OOMAR"), (7, "YERRIGADOO"), (11, "RAMDASS"), (17, "DUVAL"), (21, "VON MALLY"), (21, "LEOPOLD")],
    2005: [(1, "DAVID"), (10, "SAYED"), (14, "PERRIER"), (15, "CHAUMI"), (15, "SOODHUN"), (16, "SINATAMBOU"), (21, "LEOPOLD"), (21, "VON MALLY")],
    2010: [(4, "PERRAUD"), (14, "RADEGONDE"), (15, "SOREFAN"), (16, "ANQUETIL"), (17, "YEUNG"), (19, "ISSACK"), (21, "FRAN")],
    2014: [(1, "WONG"), (1, "BARBIER"), (3, "ABBAS"), (12, "HENRY"), (15, "SOREFAN"), (20, "QUIRIN"), (20, "LEPOIGNEUR")],
    2019: [(1, "NAVARRE"), (3, "JUMAN"), (3, "HUSNOO"), (12, "DUVAL"), (12, "TOUSSAINT"), (16, "ANQUETIL"), (18, "DIOLLE"), (19, "DAUREEAWOO")],
    2024: [(21, "HENRIETTE"), (21, "EDOUARD"), (4, "DUVAL"), (4, "LESJONGARD")],
}


# Protokollen for én krets mangler hos valgmyndigheten i 2000 (krets 15 ligger der to ganger) og 2010. Stemmene er landstallet i Wikipedia minus de tjue andre kretsene.
# år: (krets, vinnende liste, de valgte, {liste: nummer i wikipediamalen})
REST = {
    2000: (16, "MSM", (("BODHA, Nandcoomar", "H"), ("SAKARAM, Sewram", "H"), ("MICHEL, Sylvio", "G")), {"MSM": 1, "PTR": 2, "HIZ": 3, "MDN": 4}),
    2010: (5, "PTR", (("RAMGOOLAM, Navinchandra", "H"), ("RITOO, Devanand", "H"), ("FAUGOO, Satish", "H")), {"PTR": 1, "MMM": 2, "FSM": 3}),
}


def kandidater(aar, P):
    ut = []
    for nr, d in sorted(P.items()):
        K = sorted(d["kand"], key=lambda k: -k["stemmer"])
        for i, k in enumerate(K):
            navn, l, g = RETTELSER.get((aar, nr, k["stemmer"]), (k["navn"], liste(aar, k["parti"]), k["gruppe"]))
            ut.append({"nr": nr, "n": navn, "l": l, "g": g, "p": k["stemmer"] / d["gyldige"], "e": i < (2 if nr == 21 else 3), "s": k["stemmer"], "raa": k["parti"]})
    return ut


def pent(navn):
    """«RAMGOOLAM, Navinchandra» → «Navinchandra Ramgoolam»"""
    etter, _, for_ = navn.partition(",")
    ord_ = " ".join(re.sub(r"\w+", lambda m: m[0][0].upper() + m[0][1:].lower(), etter).split())
    return re.sub(r"\s+", " ", f"{for_} {ord_}").replace("- ", "-").strip()


def bygg(aar, v=False):
    kat, dato, L = VALG[aar]
    P = protokoller(aar)
    mangler = [n for n in range(1, 22) if n not in P]
    if mangler != ([REST[aar][0]] if aar in REST else []):
        return print("  mangler protokoller", aar, mangler)
    kand = kandidater(aar, P)
    for l in L:
        for nr in P:
            n = sum(k["nr"] == nr and k["l"] == l for k in kand)
            if n > 3 and l != "ANDRE":
                print("   for mange", aar, nr, l, n)
    if aar in REST:
        r_nr, r_l, r_valgte, r_mal = REST[aar]
        kand += [{"nr": r_nr, "n": n, "l": r_l, "g": g, "p": 1, "e": True, "s": 0, "raa": ""} for n, g in r_valgte]
    mal = next(m for m in maler(RAW / f"wiki/en/{aar}_Mauritian_general_election.txt") if m.get("electorate"))
    gyldige, ugyldige, manntall = (tall(mal[k]) for k in ("valid", "invalid", "electorate"))
    # Beste tapere
    if BESTE[aar] is None:
        best = [i for i, _ in beste_tapere(kand)]
    else:
        best = [next(i for i, k in enumerate(kand) if k["nr"] == nr and not k["e"] and plain(k["n"]).upper().replace("-", " ").startswith(plain(b).upper())) for nr, b in BESTE[aar]]
    for i in best:
        kand[i]["b"] = 1
    if v:
        reg = beste_tapere(kand)
        fire = {i for i, s in reg if s == 1}
        print("  regelen:", len(fire & set(best)), "av de fire første og", len({i for i, _ in reg} & set(best)), "av", len(best), "stemmer")
    kr, omr, nat = {}, {}, Counter(kand[i]["l"] for i in best)
    ANDRE = {l: g[0] for l, g in L.items()}
    for nr in range(1, 22):
        K = [k for k in kand if k["nr"] == nr]
        if nr not in P:
            continue
        S, V = Counter(), Counter()
        for k in K:
            S[k["l"]] += k["s"]
            V[k["l"]] += k["e"]
        nv = 2 if nr == 21 else 3
        kr[str(nr)] = {"v": dict(S.most_common()), "s": {k: n for k, n in V.items() if n}, "b": P[nr]["gyldige"], "m": round((K[nv - 1]["p"] - K[nv]["p"]) * 100, 2)}
    hver = Counter()
    for d in kr.values():
        hver.update(d["v"])
    if aar in REST:
        T = sum(stemmer(mal).values())
        V = {l: tall(mal[f"votes{i}"]) - hver[l] for l, i in r_mal.items()}
        V["ANDRE"] = T - sum(hver.values()) - sum(V.values())
        kr[str(r_nr)] = {"v": {l: n for l, n in V.items() if n > 0}, "s": {r_l: 3}, "b": gyldige - sum(d["b"] for d in kr.values()), "m": None}
        hver.update(kr[str(r_nr)]["v"])
    for nr, d in kr.items():
        g = Counter()
        for l, n in d["v"].items():
            g[ANDRE.get(l, "OTH")] += n
        omr[nr] = {"n": KRETSER[int(nr) - 1], "d": nr, "v": {k: g[k] for k in PARTIER if g[k]}}
    sete = Counter()
    for d in kr.values():
        sete.update(d["s"])
    lister = []
    for l, n in hver.most_common():
        g, navn = (L[l][0], L[l][1]) if l in L else ("OTH", "Uavhengige" if l == "IND" else "Andre partier")
        lister.append([l, navn, g, n, sete[l] + nat[l]])
    gr_v, gr_s = Counter(), Counter()
    for _, _, g, n, s in lister:
        gr_v[g] += n
        gr_s[g] += s
    e = {"id": str(aar), "year": aar, "date": dato, "seatsTotal": sum(gr_s.values()), "electorate": manntall, "valid": gyldige, "invalid": ugyldige, "voters": gyldige + ugyldige, "turnout": round((gyldige + ugyldige) / manntall * 100, 2),
         "votes": {k: gr_v[k] for k in PARTIER if gr_v[k]}, "seats": {k: gr_s[k] for k in PARTIER if gr_s[k]}, "lists": lister, "nat": dict(nat)}
    wT = sum(stemmer(mal).values())
    print(aar, "seter", e["seats"], "beste tapere", dict(nat), "stemmer", sum(hver.values()), "Wikipedia", wT, "| sedler", sum(d["b"] for d in kr.values()), gyldige)
    K = {}
    for nr in P:
        q = [k for k in kand if k["nr"] == nr]
        K[str(nr)] = [[pent(k["n"]), k["l"], k["g"], k["s"], 1 if k["e"] else 2 if k.get("b") else 0] for i, k in enumerate(q) if i < 9 or k.get("b")]
    if aar in REST:
        K[str(r_nr)] = [[pent(k["n"]), k["l"], k["g"], None, 1] for k in kand if k["nr"] == r_nr]
    samf = {"v": Counter(k["g"] or "U" for k in kand if k["e"]), "b": Counter(k["g"] for k in kand if k.get("b")), "k": Counter(k["g"] or "U" for k in kand)}
    return e, dict(sorted(kr.items(), key=lambda q: int(q[0]))), omr, K, samf


if __name__ == "__main__":
    E, BD, O, K, S = [], {}, {}, {}, {}
    for aar in VALG:
        r = bygg(aar, "-v" in sys.argv)
        if r:
            y = str(aar)
            E.append(r[0])
            BD[y], O[y], K[y], S[y] = r[1:]
    kretser = {str(i + 1): n for i, n in enumerate(KRETSER)}
    skriv(UT, "mauritius.json", {"parties": {k: dict(zip(("name", "short", "color"), p)) for k, p in PARTIER.items()}, "order": ORDEN, "circles": {y: kretser for y in BD}, "elections": E, "byDistrict": BD})
    skriv(UT, "omrader.json", O)
    skriv(UT, "kandidater.json", {"kandidater": K, "samfunn": S, "folk": FOLK})
    skriv(UT, "historie.json", {"vdem": bygg_vdem(RAW, 1900)})
