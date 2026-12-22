"""Leser deputertvalgene i Chile per krets: {år: {krets: [(kandidat, pakt, parti, stemmer, valgt)]}}.

1989–2021 kommer fra de spanske Wikipedia-annekssidene (alle kandidater per krets, etter Servel), 2025 fra Servels egne filer per valgbord.
kart_summer() gir stemmene per pakt fra kretskartene til Sebastián Riffo, som uavhengig kontroll.
"""
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROT / "scripts/argentina"))
from wikitabell import tabeller, tall, tekst

RAW = ROT / "data/chile/raw"
# Skrivefeil i stemmetallene på Wikipedia, rettet etter prosenttallene i samme tabell og summene i kretskartene.
RETT = {(1993, 54, "Jorge Augusto Esteban Fritz Weldt"): 2916, (1997, 12, "Arturo Longton Guerrero"): 27489, (2009, 31, "Denise Pascal Allende"): 52763}


def les_wiki(y):
    t = (RAW / f"wiki/es/d{y}.txt").read_text()
    ut = {}
    # 2017 og 2021 har alle tabellene under diputados til slutt; kretsnummeret står i overskriften.
    biter = re.split(r"^(=+[^=\n]*[Dd]istrito[^=\n]*=+)\s*$", t, flags=re.M)
    for hode, kropp in zip(biter[1::2], biter[2::2]):
        nr = int(re.search(r"\d+", hode)[0])
        kropp = re.split(r"^=+[^=\n]+=+\s*$", kropp, flags=re.M)[0]
        for tab in tabeller(kropp):
            h = [tekst(c[2]) for c in tab[0]["celler"]]
            h = ["Candidato" if x == "Presidente" else x for x in h]  # skrivefeil i overskriften for krets 44 i 1989
            if "Candidato" not in h or len(tab) < 3:
                continue
            ik, ip = h.index("Candidato"), next(i for i, x in enumerate(h) if x in ("Partido", "Partidos"))
            ia = next((i for i, x in enumerate(h) if x.startswith(("Pacto", "Coalici"))), ip)
            iv = max(i for i, x in enumerate(h) if x == "Votos")
            kand = []
            for r in tab[1:]:
                c = r["celler"]
                if len(c) <= iv or any(re.match(r"(V[áa]lid|Votos|Total|Nulos|Blanco|Electores|Participa)", tekst(x[2])) for x in c[:2]):
                    continue
                navn, v = tekst(c[ik][2]), tall(c[iv][2])
                if not navn or v is None:
                    continue
                blob = tekst(c[-1][2]) if len(c) > iv + 1 else ""
                valgt = bool(re.search(r"\b(Diputad[oa]|Elect[oa]|S[íi])\b", blob, re.I)) or (y == 2021 and "ddeeff" in (c[ik][1] + r["attr"]).lower())
                pakt, parti = (tekst(c[i][2]).lstrip("| ") for i in (ia, ip))
                if re.fullmatch(r"[A-Z]{2,4}|PCCh", pakt) and not re.fullmatch(r"[A-Z]{2,4}|PCCh", parti):
                    pakt, parti = parti, pakt  # kolonnene er byttet om i noen av tabellene for 2013
                kand.append((navn, pakt, parti, RETT.get((y, nr, navn), v), valgt))
            if kand:
                assert nr not in ut, (y, nr, "to tabeller")
                ut[nr] = kand
                break
    return ut


def kart_summer(y):
    s = (RAW / f"kart/{y + 1}-{y + 5}_Diputados.html").read_text()
    for m in re.finditer(r'\{[^{}]{0,200}?"features": \[', s):
        try:
            d, _ = json.JSONDecoder().raw_decode(s[m.start():])
        except ValueError:
            continue
        ut = {}
        for f in d["features"]:
            p = f["properties"]
            rad = re.findall(r"<td[^>]*>(?:<span[^>]*></span>)?\s*([^<]*)</td>\s*<td>(\d+)</td>", p["table"])
            ut[int(re.match(r"D(\d+)", p["nombre"])[1])] = (p["nombre"], {a.strip(): int(b) for a, b in rad}, f["geometry"])
        return ut


def les_servel():
    def j(n):
        with zipfile.ZipFile(RAW / f"servel/{n}.zip") as z:
            return json.loads(z.read(f"{n}.json"))
    info = {c["id_candidato"]: c for c in j("candidaturas") if c["id_eleccion"] == 6}
    v, sted, sumer, valgt = defaultdict(int), {}, defaultdict(lambda: defaultdict(int)), {}
    for m in j("nomina_completa_6"):
        d = m["id_distrito"] - 6000
        for k, f in (("b", "blancos"), ("n", "nulos"), ("vo", "total_general"), ("el", "electores"), ("g", "total_emitidos")):
            sumer[d][k] += m[f] or 0
        for c in m["candidatos"]:
            v[c["id_candidato"]] += c["votos"] or 0
            sted[c["id_candidato"]] = d
            valgt[c["id_candidato"]] = c["electo"]
    ut = defaultdict(list)
    for i, n in v.items():
        c = info[i]
        ut[sted[i]].append((c["candidato"], c["pacto"] or c["partido"], c["partido"], n, valgt[i] == 1, c["sigla_partido"], c["can_independiente"]))
    return dict(ut), {d: dict(s) for d, s in sumer.items()}


if __name__ == "__main__":
    for y in (1989, 1993, 1997, 2001, 2005, 2009, 2013, 2017, 2021):
        w, k = les_wiki(y), kart_summer(y)
        seter = defaultdict(int)
        avvik = []
        for d, kand in w.items():
            seter[sum(c[4] for c in kand)] += 1
            g, kg = sum(c[3] for c in kand), k[d][1]["Válidamente emitidos"]
            if abs(g - kg) > 0.002 * kg:
                avvik.append((d, g, kg))
        print(y, len(w), "valgte", dict(seter), sum(c[4] for q in w.values() for c in q), "sum", sum(c[3] for q in w.values() for c in q), sum(x[1]["Válidamente emitidos"] for x in k.values()), "avvik", avvik)
        pk = defaultdict(int)
        for q in w.values():
            for c in q:
                pk[c[1]] += c[3]
        print("   ", dict(sorted(pk.items(), key=lambda x: -x[1])))
    s, m = les_servel()
    print(2025, len(s), sum(c[4] for q in s.values() for c in q), {d: sum(c[4] for c in q) for d, q in sorted(s.items())}, sum(c[3] for q in s.values() for c in q), {k: sum(x[k] for x in m.values()) for k in m[1]})
