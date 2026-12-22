"""Lager små utdrag per departement av Registraduría-arkivene (flere GB) til data/colombia/raw/uttrekk/.

Arkivene for 2002–2014 er Windows-programmer med innebygde databaser. De må først pakkes ut til en mappe <ut>, uten å kjøres:
  2002: unzip + cabextract + mdbtools   → <ut>/2002/X/Estadistico2002.mdb
  2006: unzip + cabextract (Data1.cab)  → <ut>/2006/D/*.dbf
  2010: unzip + msiextract              → <ut>/2010/X/Data/ConvotoEs.mdb
  2014: unzip + innoextract             → <ut>/2014/app/db/*.db
  2026: unzip av MMV-filen for kongressen, summert til <ut>/2026/cam.csv (korporasjon;departement;krets;parti;stemmer) og partilisten i <ut>/2026/A/
Kjør: python3 scripts/colombia/trekk_ut.py <ut> [k2002 k2006 … p2002 p2006 …]   (krever mdbtools og dbfread)
"""
import csv
import io
import json
import re
import sqlite3
import subprocess
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
RAW = ROT / "data/colombia/raw"
SMAA = {996: "blank", 997: "ugyldig", 998: "umerket"}  # 999 er en sumrad


def mdb(fil, tabell):
    t = subprocess.run(["mdb-export", str(fil), tabell], capture_output=True, check=True).stdout.decode("utf-8", "replace")
    return csv.DictReader(io.StringIO(t))


def dbf(ut, navn):
    from dbfread import DBF
    return DBF(ut / f"2006/D/{navn}.dbf", encoding="latin1")


def tom():
    return defaultdict(lambda: {"el": 0, "blank": 0, "ugyldig": 0, "umerket": 0, "v": defaultdict(int), "s": defaultdict(int)})


# ---------- Representantenes hus ----------
def k2002(ut):
    """Hver kandidatliste for seg: nøkkelen er listenummeret i departementet."""
    f, D, navn = ut / "2002/X/Estadistico2002.mdb", tom(), {}
    for r in mdb(f, "divipol_congreso"):
        if r["cod_mpio"] == "ZZZ" and int(r["cod_dpto"]) < 88:  # summen for departementet
            D[int(r["cod_dpto"])]["el"] = int(r["potencial"])
    krets = {(int(r["cod_dpto"]), int(r["codigo"])): (r["circunscripcion"], f'{r["nombres"]} {r["apellidos"]}'.strip(), int(r["cod_partido"])) for r in mdb(f, "listas_camara") if r["renglon"] == "0"}
    for r in mdb(f, "votos_camara"):
        d, c, v = int(r["cod_dpto"]), int(r["cod_candidato"]), int(r["votos"])
        if c in SMAA:
            D[d][SMAA[c]] += v
        elif c >= 100 and c != 999 and d < 88:
            D[d]["v"][c] += v
            navn.setdefault(d, {})[c] = [r["nom_candidato"].strip(), int(r["cod_partido"]), r["movimiento"].strip()]
    for r in mdb(f, "elegidos_camara"):
        if r["elegido"] == "S" and int(r["cod_dpto"]) < 88:
            D[int(r["cod_dpto"])]["s"][int(r["codigo"])] += 1
    return D, navn, {int(r["codigo"]): r["nombre"] for r in mdb(f, "partidos_congreso")}


def k2006(ut):
    D, navn = tom(), {}
    for r in dbf(ut, "deptos"):
        D[int(r["CODI_DEP"])]["el"] = r["POTE_TOT"]
    for r in dbf(ut, "tb_vota_dep"):
        if r["CODI_COR"] != "02" or r["CODI_CIR"] != ("5" if r["CODI_DEP"] == "88" else "1"):
            continue
        d, p = int(r["CODI_DEP"]), int(r["CODI_PAR"])
        if p in SMAA:
            D[d][SMAA[p]] += r["VOTA_CAN"]
        elif p != 999:
            D[d]["v"][p] += r["VOTA_CAN"]
    for r in dbf(ut, "tb_curules"):
        if r["CODI_COR"] == "02" and r["CODI_CIR"] in ("1", "5"):
            D[int(r["CODI_DEP"])]["s"][int(r["CODI_PAR"])] = r["CURU_PAR"]
    for r in dbf(ut, "listas"):
        if r["CODI_COR"] == "02" and r["CODI_CAN"] == "000":
            navn[int(r["CODI_PAR"])] = r["MOVI_POL"].strip()
    return D, navn


def k2010(ut):
    f, D = ut / "2010/X/Data/ConvotoEs.mdb", tom()
    dep = {r["ID"]: int(r["CODIGO"]) for r in mdb(f, "DEPARTAMENTOS")}
    for r in mdb(f, "DEPARTAMENTOS"):
        if r["ELECCION"] == "1" and int(r["CODIGO"]) > 0:
            D[int(r["CODIGO"])]["el"] = int(r["POVOMUJE"]) + int(r["POVOHOMB"])
    for r in mdb(f, "RESUMEN_NACIONAL"):
        if r["CORPORACION"] == "2" and r["CIRCUNS"] == "1":
            d, c = dep[r["DEPARTAMENTO"]], int(r["CANDIDATO"])
            if c in SMAA:
                D[d][SMAA[c]] += int(r["VOTACION"])
            else:
                D[d]["v"][c // 1000] += int(r["VOTACION"])
    for r in mdb(f, "CONGRESO"):
        if r["CORPORACION"] == "2" and r["CIRCUNSC"] == "1":
            D[dep[r["DPTO"]]]["s"][int(r["COD_PARTIDO"])] += 1
    return D, {int(r["CODIGO"]): r["NOMBRE"].strip() for r in mdb(f, "PARTIDOS")}


def lite(ut, fil):
    return sqlite3.connect(f"file:{ut}/2014/app/db/{fil}.db?mode=ro", uri=True)


def k2014(ut):
    c, D = lite(ut, "EstadisticasCon"), tom()
    for d, h, m in c.execute("select dipon1dp, dipopoho, dipopomu from divipoli where dipon2dp = -1 and dipon1dp > 0"):
        D[d]["el"] = h + m
    for (t,) in c.execute("select name from sqlite_master where name like 'x_resum_dpto_%'").fetchall():
        for d, p, v in c.execute(f"select depto, partido, sum(votos) from {t} where corp = 2 and circunscripcion = 1 group by depto, partido"):
            if p in SMAA:
                D[d][SMAA[p]] += v
            elif p != 999:
                D[d]["v"][p] += v
    for d, p, n in c.execute("select departamento, partido, count(*) from elegidos where corporacion = 2 and circunscripcion = 1 group by 1, 2"):
        D[d]["s"][p] = n
    return D, {p: n.strip() for p, n in c.execute("select papocopa, paponomb from partpoli")}


def k2018(ut):
    """Bare stemmer. Setene står i Wikipedia-tabellene."""
    D, navn = tom(), {}
    for r in json.loads((RAW / "rnec/camara_2018.json").read_text()):
        if r["ncircunscripcion"] != "TERRITORIAL DEPARTAMENTAL":
            continue
        d, p = r["ndepto"], r.get("partido", "").strip()
        if not p:  # blanke, ugyldige og umerkede under ett
            D[d]["ugyldig"] += int(r["v"])
        else:
            D[d]["v"][p] += int(r["v"])
    return D, navn


def k2026(ut):
    D = tom()
    for l in (ut / "2026/cam.csv").read_text().splitlines():
        if l.startswith("#"):
            continue
        k, d, krets, p, v = l.split(";")
        if k != "2" or krets not in ("0", "1"):
            continue
        d, p, v = int(d), int(p), int(v)
        if p == 0:  # blanke, ugyldige og umerkede under ett
            D[d]["ugyldig"] += v
        else:
            D[d]["v"][p] += v
    for l in next((ut / "2026/A").glob("DIVIPOL*")).read_text("latin1").strip("\n").split("\n"):
        D[int(l[:2])]["el"] += int(l[92:100]) + int(l[100:108])
    fil = next((ut / "2026/A").glob("PARTIDOS*"))
    return D, {int(l[:5]): l[5:205].strip() for l in fil.read_text("latin1").splitlines() if l[:5].isdigit()}


# ---------- presidentvalgene: {departement: {kandidat: stemmer}} ----------
def samle(rader):
    ut = {}
    for d, navn, v in rader:
        q = ut.setdefault(str(int(d)), {})
        q[navn] = q.get(navn, 0) + int(v)
    return ut


def kode(c, navn):
    return SMAA.get(int(c), navn)


def p2002(ut):
    return [samle((r["cod_dpto"], kode(r["cod_candidato"], " ".join(r["Nom_candidato"].split())), r["votos"]) for r in mdb(ut / "2002/X/Estadistico2002.mdb", "votos_presidente") if r["cod_candidato"] != "999")]


def p2006(ut):
    navn = {r["CODI_CAN"]: f'{r["NOMB_CAN"]} {r["APEL_CAN"]}'.strip() for r in dbf(ut, "listas") if r["CODI_COR"] == "03"}
    return [samle((r["CODI_DEP"], kode(r["CODI_CAN"], navn.get(r["CODI_CAN"])), r["VOTA_CAN"]) for r in dbf(ut, "tb_vota_dep") if r["CODI_COR"] == "03" and r["CODI_CAN"] != "999")]


def p2010(ut):
    f = ut / "2010/X/Data/ConvotoEs.mdb"
    dep = {r["ID"]: r["CODIGO"] for r in mdb(f, "DEPARTAMENTOS")}
    navn = {(r["CORPORACION"], r["CODIGO"]): r["NOMBRE"].strip() for r in mdb(f, "CANDIDATOS")}
    R = list(mdb(f, "RESUMEN_NACIONAL"))
    return [samle((dep[r["DEPARTAMENTO"]], kode(r["CANDIDATO"], navn[(k, r["CANDIDATO"])]), r["VOTACION"]) for r in R if r["CORPORACION"] == k) for k in ("4", "9")]


def p2014(ut):
    res = []
    for f in ("Estadisticas1", "Estadisticas2"):
        c, R = lite(ut, f), []
        for (t,) in c.execute("select name from sqlite_master where name like 'x_resum_dpto_%'").fetchall():
            R += [(d, kode(k, n.strip()), v) for d, k, n, v in c.execute(f"select depto, candidato, desc_candidato, sum(votos) from {t} group by 1, 2") if k != 999]
        res.append(samle(R))
    return res


def xlsx(fil, ark):
    """Radene i et stort regneark, lest strømmende."""
    with zipfile.ZipFile(fil) as ytre:
        x = zipfile.ZipFile(io.BytesIO(ytre.read(ytre.namelist()[0])))
    s = [re.sub(r"<[^>]+>", "", q) for q in re.findall(r"<si>(.*?)</si>", x.read("xl/sharedStrings.xml").decode(), re.S)]
    celle = re.compile(r'<c r="([A-Z]+)\d+"([^>]*)>(?:<f>.*?</f>)?<v>([^<]*)</v>')
    rest = ""
    with x.open(f"xl/worksheets/{ark}.xml") as g:
        while bit := g.read(1 << 24):
            deler = (rest + bit.decode("utf8", "ignore")).split("</row>")
            rest = deler.pop()
            for d in deler:
                yield {k: s[int(v)] if 't="s"' in a else v for k, a, v in celle.findall(d)}


def p2018(ut):
    res = []
    for r, ark in ((1, "sheet2"), (2, "sheet1")):
        hode, S = None, defaultdict(int)
        for q in xlsx(RAW / f"rnec/MMV_NACIONAL_PRESIDENTE_2018_{r}v.zip", ark):
            if not hode:
                hode = {v: k for k, v in q.items()}
                continue
            can, navn = (q[hode["CODCAN"]], q[hode["CANDIDATO"]]) if r == 1 else (q[hode["CAN"]], q["J"])
            S[(q[hode["DEP"]], can, navn.strip())] += int(q[hode["VOTOS"]])
        res.append(samle((d, kode(c, n), v) for (d, c, n), v in S.items()))
    return res


def p2022(ut):
    res = []
    for r in (1, 2):
        S = defaultdict(int)
        with zipfile.ZipFile(RAW / f"rnec/MMV_NACIONAL_PRESIDENTE_2022_{r}v.zip") as z, z.open(z.namelist()[0]) as g:
            next(g)
            for l in g:
                q = l.decode("latin1").rstrip().split(";")
                S[(q[0], q[13], q[14].strip())] += int(q[15])
        res.append(samle((d, kode(c, n), v) for (d, c, n), v in S.items()))
    return res


def p2026(ut):
    res = []
    for r in (1, 2):
        S = defaultdict(int)
        with zipfile.ZipFile(RAW / f"rnec/MMV_Presidente{r}V_2026.zip") as z:
            with z.open(next(n for n in z.namelist() if n.endswith("ESCRUTINIO.csv") and "HASH" not in n)) as g:
                for l in g:
                    q = l.decode("latin1").split(";")
                    S[(q[1], q[9], q[10])] += int(q[11])
            indre = zipfile.ZipFile(io.BytesIO(z.read(next(n for n in z.namelist() if "ArchivosBasicos" in n or "ARCHIVOSBASICOS" in n))))
            tekst = indre.read(next(n for n in indre.namelist() if "CANDIDATOS_" in n)).decode("latin1").splitlines()
        navn = {(l[12:16], l[16:19]): " ".join(f"{l[20:70]} {l[70:120]}".split()) for l in tekst}
        res.append(samle((d, kode(c, navn.get((p, c), f"{p}-{c}")), v) for (d, p, c), v in S.items()))
    return res


if __name__ == "__main__":
    ut = Path(sys.argv[1])
    (RAW / "uttrekk").mkdir(exist_ok=True)
    for n in sys.argv[2:] or [f"k{y}" for y in (2002, 2006, 2010, 2014, 2018, 2026)] + [f"p{y}" for y in range(2002, 2027, 4)]:
        r = globals()[n](ut)
        if n[0] == "k":
            D, *navn = r
            ord = {str(d): {**{k: q[k] for k in ("el", "blank", "ugyldig", "umerket")}, "v": {str(k): v for k, v in q["v"].items() if v}, "s": {str(k): v for k, v in q["s"].items() if v}} for d, q in sorted(D.items(), key=lambda x: str(x[0])) if q["v"]}
            brukt = {k for q in ord.values() for k in q["v"]}
            navn = [{str(k): v for k, v in m.items() if i or n == "k2002" or str(k) in brukt} for i, m in enumerate(navn)]
            r = {"departementer": ord, "navn": navn[0], **({"partier": navn[1]} if len(navn) > 1 else {})}
            print(n, len(ord), "gyldige", sum(sum(q["v"].values()) for q in ord.values()), "blanke", sum(q["blank"] for q in ord.values()), "seter", sum(sum(q["s"].values()) for q in ord.values()), "manntall", sum(q["el"] for q in ord.values()))
        else:
            for t in r:
                s = defaultdict(int)
                for q in t.values():
                    for k, v in q.items():
                        s[k] += v
                print(n, len(t), dict(sorted(s.items(), key=lambda x: -x[1])))
        (RAW / f"uttrekk/{n}.json").write_text(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")
