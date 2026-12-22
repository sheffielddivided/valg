"""Henter rådata for Botswana-studien til data/botswana/raw/: engelsk Wikipedia (resultater per krets), kretskart fra Wikimedia Commons og V-Dem.

Kjør: python3 scripts/botswana/hent_data.py
"""
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import Henter

AAR = [1965, 1969, 1974, 1979, 1984, 1989, 1994, 1999, 2004, 2009, 2014, 2019, 2024]
EN = {f"g{y}": f"{y} {'Bechuanaland' if y == 1965 else 'Botswana'} general election" for y in AAR} | {
    "politics": "Politics of Botswana", "kretser": "List of parliamentary constituencies of Botswana"}
# Ett kart per kretsinndeling: 1965/69, 1974/79, 1984/89, 1994/99, 2004/09, 2014/19 og 2024.
KART = {y: f"{y} Botswana National Assembly election - Results by constituency.svg" for y in (1965, 1974, 1984, 1994, 2004, 2014, 2024)}

if __name__ == "__main__":
    h = Henter("botswana")
    h.wiki("en", EN)
    h.vdem("BWA")
    for y, t in KART.items():
        h.fil(f"kart/{y}.svg", "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(t.replace(" ", "_")))
    h.ferdig()
