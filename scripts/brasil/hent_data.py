"""Henter rådata for Brasil-studien til data/brasil/raw/: valgfilene til valgdomstolen TSE, engelske Wikipedia og V-Dems indekser.

TSE-filene er på om lag 3 GB. trekk_ut.py lager de små utdragene i data/brasil/raw/uttrekk/, som ligger i repoet.
Kjør: python3 scripts/brasil/hent_data.py [--tse]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import Henter

TSE = "https://cdn.tse.jus.br/estatistica/sead/odsele"
KATALOG = {"consulta_cand": "consulta_cand", "consulta_vagas": "consulta_vagas", "votacao_partido_munzona": "votacao_partido_munzona",
           "votacao_candidato_munzona": "votacao_candidato_munzona", "detalhe_votacao_munzona": "detalhe_votacao_munzona"}
EN = {f"p{y}": f"{y} Brazilian presidential election" for y in (1945, 1950, 1955, 1960, 1989)} | {
    f"g{y}": f"{y} Brazilian general election" for y in (1945, 1950, 1994, 1998)} | {
    f"l{y}": f"{y} Brazilian parliamentary election" for y in (1954, 1958, 1962)} | {
    f"l{y}": f"{y} Brazilian legislative election" for y in (1966, 1970, 1974, 1978, 1982, 1986, 1990)}

if __name__ == "__main__":
    h = Henter("brasil")
    h.wiki("en", EN)
    h.vdem("BRA")
    if "--tse" in sys.argv:
        for y in range(1994, 2027, 4):
            for navn, mappe in KATALOG.items():
                h.fil(f"tse/{navn}_{y}.zip", f"{TSE}/{mappe}/{navn}_{y}.zip")
        h.fil("tse/votacao_secao_1998_DF.zip", f"{TSE}/votacao_secao/votacao_secao_1998_DF.zip")
    h.ferdig()
