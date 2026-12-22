"""Henter rådata for Chile-studien til data/chile/raw/: spanske og engelske Wikipedia, valgmyndigheten Servel (2025), kretskart (Riffo), provinsgrenser (geoBoundaries, ODbL) og V-Dem.

Kjør: python3 scripts/chile/hent_data.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import Henter

KAMMER = [1989, 1993, 1997, 2001, 2005, 2009, 2013, 2017, 2021, 2025]
PRES = {**{y: str(y) for y in (1920, 1925, 1927, 1931, 1932, 1938, 1942, 1946, 1952, 1958, 1964, 1970, 1989, 1993, 2013, 2017, 2021, 2025)},
        1999: "1999-2000", 2005: "2005-2006", 2009: "2009-2010"}
ES = {f"d{y}": f"Anexo:Resultados de las elecciones parlamentarias de Chile de {y}" for y in KAMMER} | {
    f"l{y}": f"Elecciones parlamentarias de Chile de {y}" for y in KAMMER} | {
    f"p{y}": f"Elección presidencial de Chile de {t}" for y, t in PRES.items()}
EN = {f"p{y}": f"{y} Chilean presidential election" for y in (1920, 1925, 1927, 1931, 1932, 1938, 1942, 1946, 1952, 1958, 1964, 1970, 2009)} | {
    f"g{y}": f"{y} Chilean general election" for y in (1989, 1993, 2013, 2017, 2021, 2025)} | {
    f"l{y}": f"{y} Chilean parliamentary election" for y in (1997, 2001, 2005, 2009)}
KART = "https://sebastianriffo.github.io/congreso-chile/repo_mapas/output/legislaturas/1989-presente/{}_Diputados.html"
PROVINSER = "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/CHL/ADM2/geoBoundaries-CHL-ADM2.geojson"
SERVEL = ["nomina_completa_4", "nomina_completa_6", "candidaturas", "territorios", "total_votacion_4", "total_votacion_5", "total_votacion_6"]

if __name__ == "__main__":
    h = Henter("chile")
    h.wiki("es", ES)
    h.wiki("en", EN)
    h.vdem("CHL")
    for y in range(1990, 2023, 4):
        h.fil(f"kart/{y}-{y + 4}_Diputados.html", KART.format(f"{y}-{y + 4}"))
    h.fil("kart/provinser.geojson", PROVINSER)
    for n in SERVEL:
        h.fil(f"servel/{n}.zip", f"https://elecciones.servel.cl/{n}.zip")
    h.ferdig()
