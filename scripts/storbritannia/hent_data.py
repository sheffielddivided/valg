#!/usr/bin/env python3
"""Henter valgkretsresultater for britiske parlamentsvalg og sekskantkart.

House of Commons Library publiserer datasettene, men nettstedet deres blokkerer automatiske
nedlastinger. Vi henter derfor identiske kopier fra offentlige GitHub-repoer og lagrer
SHA-256 for hver fil. Riktigheten kontrolleres mot offisielle landstall i
tests/storbritannia.test.mjs.

  * 1918–2019: Commons Library CBP-8647, «General election results from 1918 to 2019»
    (partigrupper: Con, Lab, Lib/LD, SNP/PC, andre)
  * 2010–2024: Commons Library, «HoC-GE<år>-results-by-constituency» (alle store partier)
  * Sekskantkart: Open Innovations (tidl. ODI Leeds), valgkretser 2010–2023 og fra 2024

Lagres i data/storbritannia/raw/.
"""
import hashlib
import json
import pathlib
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "storbritannia" / "raw"
FILES = {
    "1918-2019election_results.csv":
        "https://media.githubusercontent.com/media/kaleyburg/MSc_ASDS_Dissertation_Burg/main/CSVandSHPfiles/1918-2019election_results.csv",
    **{f"HoC-GE{y}-results-by-constituency.csv":
       f"https://raw.githubusercontent.com/IsaacKneen/UK_Election_Map/main/data/HoC-GE{y}-results-by-constituency.csv"
       for y in (2010, 2015, 2017, 2019, 2024)},
    "hex-2010.hexjson": "https://raw.githubusercontent.com/odileeds/hexmaps/gh-pages/maps/constituencies.hexjson",
    "hex-2024.hexjson":
        "https://raw.githubusercontent.com/open-innovations/constituencies/main/src/_data/hexjson/uk-constituencies-2024.hexjson",
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, url in FILES.items():
        with urllib.request.urlopen(url, timeout=120) as r:
            body = r.read()
        if body.startswith(b"version https://git-lfs"):
            raise SystemExit(f"{name}: fikk en Git LFS-peker, ikke selve filen")
        (OUT / name).write_bytes(body)
        manifest[name] = {"url": url, "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}
        print(f"{name}: {len(body) // 1024} kB")
    (OUT / "kilder.json").write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    main()
