"""Leser tabellene per departement for Representantenes hus i 2018, 2022 og 2026 fra spansk Wikipedia (etter Registradurías E-26-protokoller)."""
import re
import sys
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROT / "scripts/argentina"))
from wikitabell import tabeller, tekst

RAW = ROT / "data/colombia/raw"
START = {2018: "=== Votos por Departamento (Cámara) ===\n====", 2022: "==== [[Amazonas", 2026: "=== [[Amazonas"}
SMAA = [(r"^votos? en blanco", "blank"), (r"^votos? nulos?", "ugyldig"), (r"^votos? no marcados?", "umerket")]


def heltall(s):
    return int(re.sub(r"\D", "", re.sub(r"&\w+;", "", s)) or 0)


def les(y):
    """{departement: {lister: [(navn, stemmer, seter)], blank, ugyldig, umerket, avgitt, el?}}"""
    t = (RAW / f"wiki/es/l{y}.txt").read_text()
    deler = re.split(r"^={3,4} ?(?=\[\[)", t[t.index(START[y]):], flags=re.M)[1:]
    if y == 2026:
        i = t.index("==== Circunscripción internacional ====")
        deler.append("[[Consulados]] ===\n" + t[i:t.index("\n=== ", i)])
    ut = {}
    for b in deler:
        navn, T = tekst(b.split("==")[0]), tabeller(b)
        if not T:
            continue
        q = ut[navn] = {"lister": [], "blank": 0, "ugyldig": 0, "umerket": 0}
        for r in T[0]:
            c = [tekst(x[2]) for x in r["celler"]]
            if y == 2026:
                c = c[1:]  # første kolonne er fargen
            if len(c) < 2:
                continue
            s = next((k for m, k in SMAA if re.match(m, c[0], re.I)), None)
            if s:
                q[s] = heltall(next(x for x in c[1:] if re.search(r"\d", x)))
            elif c[0].startswith("Votantes registrados"):
                q["avgitt"], q["andel"] = heltall(c[1]), float(c[2].replace(",", "."))
            elif c[0].startswith("Total de votos"):
                q["avgitt"] = heltall(next(x for x in c[1:] if re.search(r"\d", x)))
            elif not (c[0].startswith(("Partido o mov", "Partido/", "Fuente")) or c[0] == "Partido" or c[0] == c[1]) and not re.match(r"Votos (a partidos|válidos)", c[0]):
                q["lister"].append((c[0], heltall(c[1]), heltall(c[3].split("/")[0]) if len(c) > 3 else 0))
    return ut


if __name__ == "__main__":
    for y in START:
        D = les(y)
        print(y, len(D), "gyldige", sum(v for q in D.values() for _, v, _ in q["lister"]), "blanke", sum(q["blank"] for q in D.values()), "seter", sum(s for q in D.values() for _, _, s in q["lister"]))
        print("  ", {d: sum(s for _, _, s in q["lister"]) for d, q in D.items()})
