"""Leser presidentvalgene per provins (1932–1970) og region (1989–2025) fra de spanske Wikipedia-artiklene.

les(y) gir én tabell per runde: {område: {radnavn: stemmer}}. Tabellene har enten områdene bortover i flere blokker, eller nedover.
"""
import json
import re
import sys
import zipfile
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROT / "scripts/argentina"))
from wikitabell import tabeller, tall, tekst

RAW = ROT / "data/chile/raw"


REGION = {1: "Tarapacá", 2: "Antofagasta", 3: "Atacama", 4: "Coquimbo", 5: "Valparaíso", 6: "O'Higgins", 7: "Maule", 8: "Biobío", 9: "La Araucanía", 10: "Los Lagos", 11: "Aysén", 12: "Magallanes", 13: "Metropolitana", 14: "Los Ríos", 15: "Arica y Parinacota", 16: "Ñuble"}


def les_servel_2025():
    """Første runde i 2025 per region fra Servels mesafil. Tabellen på Wikipedia har flere skrivefeil (O'Higgins, Valparaíso, Atacama)."""
    def j(n):
        with zipfile.ZipFile(RAW / f"servel/{n}.zip") as z:
            return json.loads(z.read(f"{n}.json"))
    navn = {c["id_candidato"]: c["candidato"].title() for c in j("candidaturas") if c["id_eleccion"] == 4}
    ut = {}
    for m in j("nomina_completa_4"):
        r = m["id_region"] - 3000
        if r not in REGION:
            continue
        q = ut.setdefault(REGION[r], {})
        for c in m["candidatos"]:
            n = navn[c["id_candidato"]]
            q[n] = q.get(n, 0) + (c["votos"] or 0)
    return ut


def les(y):
    ut = []
    for tab in tabeller((RAW / f"wiki/es/p{y}.txt").read_text()):
        rader = [[tekst(c[2]) for c in r["celler"]] for r in tab]
        raa = [[c[2] for c in r["celler"]] for r in tab]
        if len(rader) < 8 or not re.search(r"Atacama", " ".join(" ".join(r) for r in rader)):
            continue
        t = {}
        if rader[0][0].startswith("Region"):  # områdene nedover, hver kandidat med stemmer og prosent
            hode = rader[0]
            for r, q in zip(rader[1:], raa[1:]):
                if len(r) < len(hode) - 2 or not re.search(r"[a-zñ]", r[0]):
                    continue
                for i, h in enumerate(hode[1:], 1):
                    if i >= len(r) or (h == hode[i - 1] and i > 1) or r[i] in ("", "-"):
                        continue
                    t.setdefault(r[0], {})[h] = int(re.sub(r"\D", "", r[i]) or 0)
        else:
            hode = None
            for r in rader:
                if r[0].startswith("Candidat"):
                    hode = r
                    continue
                if not hode:
                    continue
                navn = r[1] if r[0] != r[1] and r[1] and not r[1][0].isdigit() else r[0]
                sett = set()
                for i, h in enumerate(hode):
                    if i < 2 or h in sett or h.startswith("Candidat") or not h:
                        continue
                    sett.add(h)
                    if i < len(r) and re.match(r"[\d]", r[i]) and "%" not in r[i]:
                        t.setdefault(h, {})[navn] = int(re.sub(r"\D", "", r[i]))
        if len(t) >= 10:
            ut.append(t)
    if y == 2025:
        ut[0] = les_servel_2025()
    if y == 2021:
        ut[0]["Biobío"]["Parisi"] = 112024  # 122 024 i tabellen, men summen for regionen og landet stemmer bare med 112 024
    return ut


if __name__ == "__main__":
    for y in (1920, 1932, 1938, 1942, 1946, 1952, 1958, 1964, 1970, 1989, 1993, 1999, 2005, 2009, 2013, 2017, 2021, 2025):
        for t in les(y):
            s = {}
            for o, r in t.items():
                for k, v in r.items():
                    if not re.search(r"^Total( nacional)?$|Chile|Naci|Extranj", o):
                        s[k] = s.get(k, 0) + v
            print(y, len(t), list(t), "\n    ", s)
