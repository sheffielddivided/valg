#!/usr/bin/env python3
"""Henter data for valg til Assembleia da República 1976–2025.

  * cne/<år>.xlsx|xls     Comissão Nacional de Eleições (CNE): «Resultados – formato folha de cálculo», det offisielle
                          resultatkartet med stemmer og mandater per parti og valgkrets for hvert valg 1976–2025
  * mai/<år>.json         Secretaria-Geral do MAI (eleicoes.mai.gov.pt): stemmer per parti og kommune (concelho)
                          2009–2025. Fra hver kommunes JSON-fil beholdes bare navn, stemmeberettigede, velgere,
                          blanke og ugyldige stemmer og stemmene per liste.
  * kart/lau_2024.json    Eurostat GISCO LAU 2024 (© EuroGeographics), sognene (freguesias) i Portugal.
                          Ikke sjekket inn (stor fil); kartskriptet slår dem sammen til kommuner.

Lagres i data/portugal/raw/ med SHA-256 i kilder.json.
"""
import hashlib
import io
import json
import pathlib
import time
import urllib.request
import zipfile

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "portugal" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
CNE = "https://www.cne.pt/sites/default/files/dl/"
CNE_FILES = {
    "1976": "eleicoes/1976_ar/docs_geral/1976_ar_quadro_resultados.zip",
    "1979": "eleicoes/1979_ar/docs_geral/1979_ar_quadro_resultados.zip",
    "1980": "eleicoes/1980_ar/docs_geral/1980_ar_quadro_resultados.zip",
    "1983": "eleicoes/1983_ar/docs_geral/1983_ar_quadro_resultados.zip",
    "1985": "eleicoes/1985_ar/docs_geral/1985_ar_quadro_resultados.zip",
    "1987": "eleicoes/1987_ar/docs_geral/1987_ar_quadro_resultados.zip",
    "1991": "eleicoes/1991_ar/docs_geral/1991_ar_quadro_resultados.zip",
    "1995": "eleicoes/1995_ar/docs_geral/1995_ar_quadro_resultados.zip",
    "1999": "eleicoes/1999_ar/docs_geral/1999_ar_quadro_resultados.zip",
    "2002": "eleicoes/2002_ar/docs_geral/2002_ar_quadro_resultados.zip",
    "2005": "eleicoes/2005_ar/docs_geral/2005_ar_quadro_resultados.zip",
    "2009": "eleicoes/2009_ar/docs_geral/2009_ar_quadro_resultados.zip",
    "2011": "eleicoes/2011_ar/docs_geral/2011_ar_quadro_resultados.zip",
    "2015": "2015ar-quadro_resultados.zip",
    "2019": "ar2019-quadro-resultados.zip",
    "2022": "2022ar_quadro_resultados.zip",
    "2024": "eleicoes/2024_ar/docs_geral/2024_ar_quadro_resultados.zip",
    "2025": "eleicoes/2025_ar/docs_geral/2025_ar_mapa_resultados.zip",
}
MAI = "https://www.eleicoes.mai.gov.pt/legislativas{y}/"
MAI_PATH = {  # filnavn for én kommune; formatet ble lagt om i 2022
    "old": "static-data/territory-results/TERRITORY-RESULTS-LOCAL-{c}00-AR.json",
    "new": "assets/static/territory-results/territory-results-LOCAL-{c}00-AR.json",
}
MAI_YEARS = {"2009": "old", "2011": "old", "2015": "old", "2019": "old", "2022": "new", "2024": "new", "2025": "new"}
LAU = "https://gisco-services.ec.europa.eu/distribution/v2/lau/topojson/LAU_RG_01M_2024_4326.json"


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", url, e, "- prøver igjen")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def main():
    for d in ("cne", "mai", "kart"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data), flush=True)

    # CNE: zip med regnearket i .xlsx eller .xls (og .ods); vi beholder Excel-fila.
    for y, path in CNE_FILES.items():
        url = CNE + path
        with zipfile.ZipFile(io.BytesIO(fetch(url))) as z:
            name = next(n for n in z.namelist() if n.lower().endswith((".xlsx", ".xls")))
            save(f"cne/{y}{pathlib.Path(name).suffix.lower()}", z.read(name), url)

    # GISCO: sognene i Portugal. Kommunekoden (DICO) er de fire første sifrene i sognekoden.
    topo = json.loads(fetch(LAU))
    obj = next(iter(topo["objects"].values()))
    obj["geometries"] = [g for g in obj["geometries"] if (g.get("properties") or {}).get("CNTR_CODE") == "PT"]
    save("kart/lau_2024.json", json.dumps(topo, separators=(",", ":")).encode(), LAU)
    codes = sorted({g["properties"]["GISCO_ID"][3:7] for g in obj["geometries"]})
    print(len(codes), "kommuner")

    # MAI: én JSON-fil per kommune og valg.
    for y, kind in MAI_YEARS.items():
        out = {}
        for c in codes:
            d = json.loads(fetch(MAI.format(y=y) + MAI_PATH[kind].format(c=c)))
            r = d["currentResults"]
            out[c] = {"n": d["territoryName"], "el": r.get("subscribedVoters"), "vo": r.get("numberVoters"),
                      "b": r.get("blankVotes"), "nu": r.get("nullVotes"),
                      "v": {p["acronym"]: p["votes"] for p in r["resultsParty"] if p.get("votes")}}
            time.sleep(0.05)
        save(f"mai/{y}.json", json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode(),
             MAI.format(y=y) + MAI_PATH[kind].format(c="DDCC"))

    (OUT / "kilder.json").write_text(json.dumps(files, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
