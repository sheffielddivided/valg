"""Henter rådata for India-studien til data/india/raw/: engelsk Wikipedia (landstall per parti), India Data Portal (kandidater per krets 2004–2024), kretskart og V-Dem.

Kjør: python3 scripts/india/hent_data.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import Henter

AAR = ["1951–52", 1957, 1962, 1967, 1971, 1977, 1980, 1984, 1989, 1991, 1996, 1998, 1999, 2004, 2009, 2014, 2019, 2024]
EN = {f"g{str(y)[:4] if y != '1951–52' else 1952}": f"{y} Indian general election" for y in AAR}
# Fra valgkommisjonen (ECI) gjennom India Data Portal (Open Data Commons Attribution).
IDP = "https://ckandev.indiadataportal.com/dataset/"
KRETSER = IDP + "3271d593-7053-4672-8d1f-d24b57406e84/resource/"
FILER = {
    "kandidater.csv": IDP + "019ee7b0-ca60-47b0-b33c-ce247a6b7668/resource/55dc7377-2e91-4369-9ec3-276e4d6c728b/download/loksabha-general-elections.csv",
    "sammendrag_2019_2024.csv": KRETSER + "cb9ec231-6a20-4e0a-bf1c-59e2524ca3b8/download/constituency-wise-data-summary-2019-2024.csv",
    "detaljer_2019_2024.csv": KRETSER + "591d5833-ab06-404a-936b-daba1a4f3c6d/download/constituency-wise-detailed-results-2019-2024.csv",
    "detaljer_2004_2014.csv": KRETSER + "0f197109-f80f-461f-8ef1-aaef13ccc2de/download/constituency-wise-detailed-results-2004-2009-2014.csv",
    "sammendrag_2004_2014.csv": KRETSER + "f605e68c-aea8-4830-ab68-b5a415d4f0f8/download/constituency-wise-data-summary-2004-2009-2014.csv",
    # Kretsgrensene 2008–2023, opprinnelig fra DataMeet (CC BY 2.5 India).
    "kart.parquet": "https://huggingface.co/datasets/therajasekhar/india-public-parliamentary-constituencies/resolve/main/data/parliamentary_constituencies.parquet",
}

if __name__ == "__main__":
    h = Henter("india")
    h.wiki("en", EN)
    h.vdem("IND")
    for navn, url in FILER.items():
        h.fil(navn, url)
    h.ferdig()
