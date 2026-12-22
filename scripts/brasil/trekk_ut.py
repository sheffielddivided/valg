"""Trekker ut tallene studien trenger av de store TSE-filene, til data/brasil/raw/uttrekk/{år}.json.

For hver delstat: gyldige stemmer per parti med koalisjon og føderasjon, valgte per parti, manntall, deltakelse, blanke og ugyldige
(Deputertkammeret), og presidentvalget per delstat og runde. Også personstemmene til de sterkeste kandidatene per
parti fra 1998: setene til en koalisjon gikk til kandidatene med flest stemmer, uansett parti, og fra 2018 må kandidaten selv nå en andel av kvoten.
Kjør: python3 scripts/brasil/trekk_ut.py [år ...]
"""
import csv
import io
import json
import re
import subprocess
import sys
import zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

RAW = Path(__file__).resolve().parents[2] / "data/brasil/raw"
AAR = [1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026]


def rader(navn, y):
    """Alle radene i zip-filen, fra delstatsfilene og BR (BRASIL-filen gjentar de samme radene)."""
    with zipfile.ZipFile(RAW / f"tse/{navn}_{y}.zip") as z:
        for n in z.namelist():
            if n.endswith((".csv", ".txt")) and "BRASIL" not in n:
                with z.open(n) as h:
                    yield from csv.DictReader(io.TextIOWrapper(h, "latin1"), delimiter=";")


def ordinaer(r):
    return "ORDIN" in (r.get("NM_TIPO_ELEICAO") or "ORDIN").upper()


def liste(p, nr):
    """Listen partiet sto på: føderasjon, koalisjon (partiene i vilkårlig rekkefølge) eller partiet alene."""
    if p["fed"] and not p["fed"].startswith("#"):
        return p["fed"]
    komp = sorted(x.strip() for x in (p["komp"] or "").split("/") if x.strip())
    return " / ".join(komp) if len(komp) > 1 else nr


AWK = (r"""NR==1{for(i=1;i<=NF;i++){gsub(/["\r]/,"",$i);h[$i]=i};s=("QT_VOTOS_NOMINAIS_VALIDOS" in h)?h["QT_VOTOS_NOMINAIS_VALIDOS"]:h["QT_VOTOS_NOMINAIS"];next} {gsub(/"/,"",$(h["CD_CARGO"]))} """
       r"""$(h["CD_CARGO"])=="6"||$(h["CD_CARGO"])=="1"{for(i=1;i<=NF;i++)gsub(/["\r]/,"",$i);"""
       r"""v[$(h["CD_CARGO"])";"$(h["SG_UF"])";"$(h["NR_CANDIDATO"])]+=$s}END{for(k in v)print k";"v[k]}""")


def kandidater(y):
    """Personstemmer {stilling: {delstat: {nummer: stemmer}}}. awk brukes for farten, filene er på flere GB."""
    fil = RAW / f"tse/votacao_candidato_munzona_{y}.zip"
    with zipfile.ZipFile(fil) as z:
        navn = [n for n in z.namelist() if n.endswith(".csv") and "BRASIL" not in n and (y == 1994 or not re.search(r"_(BR|ZZ)\.", n))]
    ut = {"1": defaultdict(lambda: defaultdict(int)), "6": defaultdict(lambda: defaultdict(int))}
    for n in navn:
        p1 = subprocess.Popen(["unzip", "-p", str(fil), n], stdout=subprocess.PIPE)
        for l in subprocess.run(["awk", "-F;", AWK], stdin=p1.stdout, capture_output=True, check=True, env={"LC_ALL": "C", "PATH": "/usr/bin:/bin"}).stdout.decode("latin1").splitlines():
            c, uf, nr, v = l.split(";")
            ut[c][uf][nr] += int(v)
    return ut


def rett_koalisjoner(kammer):
    """Noen partier står som alene i partifilen, men er med i sammensetningen av en koalisjon i samme delstat (mest i 2002)."""
    for uf, d in kammer.items():
        komp = {p["komp"] for p in d["partier"].values() if "/" in (p["komp"] or "")}
        for nr, p in d["partier"].items():
            treff = [k for k in komp if p["sg"] in [x.strip() for x in k.split("/")]]
            if "/" not in (p["komp"] or "") and len(treff) == 1:
                p["komp"] = treff[0]


def sterkeste(kammer, pers):
    """Beholder de sterkeste kandidatene på hver liste: setene listen fikk, og noen til for simulatoren."""
    for uf, d in kammer.items():
        lister = defaultdict(list)
        for nr, p in d["partier"].items():
            lister[liste(p, nr)].append(nr)
        for partier in lister.values():
            s = sum(d["partier"][nr]["s"] for nr in partier)
            alle = sorted(((v, k) for k, v in pers[uf].items() if k[:2] in partier and v), reverse=True)[: s + s // 3 + 3]
            for nr in partier:
                d["partier"][nr]["pers"] = [v for v, k in alle if k[:2] == nr]


def seksjoner_1998_df(p, pers):
    """1998: Distrito Federal er tomt i partifilen, og regnes sammen fra stemmestedene (seksjonene)."""
    for r in rader("consulta_cand", 1998):
        if r["SG_UF"] == "DF" and r["CD_CARGO"] == "6":
            q = p.setdefault(r["NR_PARTIDO"], {"sg": r["SG_PARTIDO"], "ko": "", "fed": "", "nom": 0, "leg": 0, "s": 0})
            q["komp"] = r["DS_COMPOSICAO_COLIGACAO"]
    for r in rader("votacao_secao", "1998_DF"):
        nr = r["NR_VOTAVEL"]
        # 95–99 er blanke og ugyldige; stemmer på nummer uten parti i delstaten er også ugyldige.
        if r["DS_CARGO"].upper() == "DEPUTADO FEDERAL" and nr[:2] in p:
            p[nr[:2]]["leg" if len(nr) == 2 else "nom"] += int(r["QT_VOTOS"])
            if len(nr) > 2:
                pers[nr] += int(r["QT_VOTOS"])


def trekk(y):
    kammer = defaultdict(lambda: {"vagas": 0, "partier": {}, "el": 0, "vo": 0, "blanke": 0, "ugyldige": 0, "gyldige": 0})
    pres = {"1": defaultdict(lambda: defaultdict(int)), "2": defaultdict(lambda: defaultdict(int))}
    ptot = {"1": defaultdict(lambda: defaultdict(int)), "2": defaultdict(lambda: defaultdict(int))}
    sigla = {}
    for r in rader("votacao_partido_munzona", y):
        if not ordinaer(r) or r["CD_CARGO"] not in ("1", "6"):
            continue
        i = lambda k: int(r.get(k) or 0)
        nom = i("QT_VOTOS_NOMINAIS_VALIDOS") if "QT_VOTOS_NOMINAIS_VALIDOS" in r else i("QT_VOTOS_NOMINAIS")
        leg = i("QT_TOTAL_VOTOS_LEG_VALIDOS") if "QT_TOTAL_VOTOS_LEG_VALIDOS" in r else i("QT_VOTOS_LEGENDA")
        nr, uf, t = r["NR_PARTIDO"], r["SG_UF"], str(r["NR_TURNO"])
        if r["CD_CARGO"] == "1":
            pres[t][uf][nr] += nom + leg
            sigla[nr] = r["SG_PARTIDO"]
            continue
        p = kammer[uf]["partier"].setdefault(nr, {"sg": r["SG_PARTIDO"], "ko": r["SQ_COLIGACAO"], "komp": r["DS_COMPOSICAO_COLIGACAO"],
                                                  "fed": r.get("SG_FEDERACAO") or "", "nom": 0, "leg": 0, "s": 0})
        p["nom"] += nom
        p["leg"] += leg
    for r in rader("consulta_vagas", y):
        if ordinaer(r) and r["CD_CARGO"] == "6":
            kammer[r["SG_UF"]]["vagas"] = int(r.get("QT_VAGA") or r.get("QT_VAGAS"))
    # Nummeret er entydig i delstaten; en erstatter overtar nummeret, så to navn med samme nummer er ett sete.
    sett = set()
    for r in rader("consulta_cand", y):
        if not ordinaer(r) or r["CD_CARGO"] != "6" or (r["SG_UF"], r["NR_CANDIDATO"]) in sett:
            continue
        if re.match(r"(ELEITO|M[ÉE]DIA)", r["DS_SIT_TOT_TURNO"].upper()):
            sett.add((r["SG_UF"], r["NR_CANDIDATO"]))
            kammer[r["SG_UF"]]["partier"].setdefault(r["NR_PARTIDO"], {"sg": r["SG_PARTIDO"], "ko": "", "komp": "", "fed": "", "nom": 0, "leg": 0, "s": 0})["s"] += 1
    for r in rader("detalhe_votacao_munzona", y):
        if not ordinaer(r) or r["CD_CARGO"] not in ("1", "6"):
            continue
        k = kammer[r["SG_UF"]] if r["CD_CARGO"] == "6" else ptot[str(r["NR_TURNO"])][r["SG_UF"]]
        for a, b in (("el", "QT_APTOS"), ("vo", "QT_COMPARECIMENTO"), ("blanke", "QT_VOTOS_BRANCOS"), ("ugyldige", "QT_TOTAL_VOTOS_NULOS"), ("gyldige", "QT_TOTAL_VOTOS_VALIDOS")):
            k[a] += int(r[b] or 0)
    pers = kandidater(y)
    if y == 1998:
        seksjoner_1998_df(kammer["DF"]["partier"], pers["6"]["DF"])
    if y == 1994:
        for uf, v in pers["1"].items():
            for nr, n in v.items():
                pres["1"][uf][nr] += n
    if 1998 <= y <= 2018:
        rett_koalisjoner(kammer)
    sterkeste(kammer, pers["6"])
    ut = {"kammer": kammer, "president": pres, "presidentsum": ptot, "sigla": sigla}
    fil = RAW / f"uttrekk/{y}.json"
    fil.parent.mkdir(parents=True, exist_ok=True)
    fil.write_text(json.dumps(ut, ensure_ascii=False, sort_keys=True, indent=0) + "\n")
    s = lambda k: sum(d[k] for d in kammer.values())
    return (y, len(kammer), "vagas", s("vagas"), "valgte", sum(p["s"] for d in kammer.values() for p in d["partier"].values()), "stemmer",
            sum(p["nom"] + p["leg"] for d in kammer.values() for p in d["partier"].values()), "gyldige", s("gyldige"), "deltakelse", round(s("vo") / max(1, s("el")) * 100, 2),
            {t: [sum(sum(v.values()) for v in pres[t].values()), sum(q["gyldige"] for q in ptot[t].values()), len(pres[t])] for t in "12"})


if __name__ == "__main__":
    with ProcessPoolExecutor(4) as ex:
        for u in ex.map(trekk, sorted([int(a) for a in sys.argv[1:]] or AAR, reverse=True)):
            print(*u, flush=True)
