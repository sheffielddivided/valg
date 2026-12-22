"""Henter rådata for Colombia-studien til data/colombia/raw/: valgmyndigheten Registraduría (RNEC), datos.gov.co, Wikipedia og V-Dem.

RNEC-arkivene er på flere GB. trekk_ut.py lager de små utdragene i data/colombia/raw/uttrekk/, som ligger i repoet.
Kjør: python3 scripts/colombia/hent_data.py [--rnec]
"""
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import Henter

ES = {f"l{y}": f"Elecciones legislativas de Colombia de {y}" for y in (1991, 1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026)} | {
    f"p{y}": f"Elecciones presidenciales de Colombia de {y}" for y in (1930, 1946, 1970, 1974, 1978, 1982, 1986, 1990, 1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026)}
EN = {f"p{y}": f"{y} Colombian presidential election" for y in (1914, 1918, 1922, 1926, 1930, 1934, 1938, 1942, 1946, 1949, 1958, 1962, 1966, 1978, 1982, 1986, 1990, 1994, 1998,
                                                               2002, 2006, 2010, 2014, 2018, 2022, 2026)} | {
    f"l{y}": f"{y} Colombian parliamentary election" for y in (1978, 1982, 1986, 1990, 1991, 1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026)}
RNEC = "https://observatorio.registraduria.gov.co/"
CAMARA18 = "https://www.datos.gov.co/resource/vkjr-c6fe.json?" + urllib.parse.urlencode(
    {"$select": "ncircunscripcion,ndepto,partido,sum(votos) as v", "$group": "ncircunscripcion,ndepto,partido", "$limit": "50000"})

if __name__ == "__main__":
    h = Henter("colombia")
    h.wiki("es", ES)
    h.wiki("en", EN)
    h.vdem("COL")
    if "--rnec" in sys.argv:
        h.fil("rnec/camara_2018.json", CAMARA18)
        for y in (2002, 2006, 2010, 2014):
            h.fil(f"rnec/{y}.zip", f"{RNEC}comprimidoThree/{y}_ELECCIONES_PRESIDENTE_DE_LA_REP%C3%9ABLICA_Y_CONGRESO_DE_LA_REP%C3%9ABLICA.zip")
        for n in ("MMV_CONGRESO_2026", "MMV_Presidente1V_2026", "MMV_Presidente2V_2026", *(f"MMV_NACIONAL_PRESIDENTE_{y}_{r}v" for y in (2018, 2022) for r in (1, 2))):
            h.fil(f"rnec/{n}.zip", f"{RNEC}anexos/{n}.zip")
    h.ferdig()
