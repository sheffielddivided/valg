#!/usr/bin/env python3
"""Henter data for valg til Nationalrat 1919–2024.

  * bmi/<år>.*            Bundesministerium für Inneres (BMI): endelige resultater per delstat, regionalvalgkrets,
                          distrikt og kommune 1999–2024 (csv for 1999 og 2002, xls for 2006 og 2008, xlsx fra 2013)
  * bmi/mandatsspiegel_2024.pdf  BMI: setene per parti og nivå (regionalkrets, delstat, forbund) 2024
  * bmi/wahlkreiseinteilung.html BMI: setekvotene per delstat og regionalkrets (folketellingen 2021)
  * parlgov_aut.csv       ParlGov (CC BY-SA), view_election filtrert på Østerrike (stemmeandel og seter per parti)
  * parlgov_aut_valg.csv  ParlGov, election-tabellen for Østerrike (stemmeberettigede, avgitte og gyldige stemmer)
  * kart/lau_<år>.json    Eurostat GISCO LAU 2013, 2017, 2019 og 2024 (© EuroGeographics), kommuner, filtrert på Østerrike

Lagres i data/osterrike/raw/ med SHA-256 i kilder.json.
"""
import csv
import hashlib
import io
import json
import pathlib
import time
import urllib.request
import zipfile

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "osterrike" / "raw"
B = "https://www.bmi.gv.at/412/Nationalratswahlen"
BMI = {
    "1999.zip": f"{B}/Nationalratswahl_1999/files/nrw1999multi.zip",
    "2002.zip": f"{B}/Nationalratswahl_2002/files/nrw02_multi.zip",
    "2006.xls": f"{B}/Nationalratswahl_2006/files/nrw_06_endergebnise.xls",
    "2008.zip": f"{B}/Nationalratswahl_2008/files/ergebnis_end.zip",
    "2013.xlsx": f"{B}/Nationalratswahl_2013/files/nrw13_endgueltiges_gesamtergebnis.xlsx",
    "2017.xlsx": f"{B}/Nationalratswahl_2017/files/nrw17_endgueltiges_gesamtergebnis.xlsx",
    "2019.xlsx": f"{B}/Nationalratswahl_2019/files/endgultiges_gesamtergebnis_nrw19_16102019.xlsx",
    "2024.xlsx": f"{B}/Nationalratswahl_2024/files/endgueltiges_ergebnis_beschluss_bundeswahlbehoerde_16102024.xlsx",
    "mandatsspiegel_2024.pdf": f"{B}/Nationalratswahl_2024/files/endgueltiger_mandatsspiegel_bf_24102024.pdf",
    "wahlkreiseinteilung.html": f"{B}/wahlkreiseinteilung.html",
}
PG = "https://parlgov.org/data/parlgov-development_csv-utf-8/"
LAU = "https://gisco-services.ec.europa.eu/distribution/v2/lau/topojson/LAU_RG_01M_{}_4326.json"


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=600) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", e, "- prøver igjen")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def main():
    for d in ("bmi", "kart"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    files = {}

    def save(name, data, url):
        (OUT / name).write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        print(name, len(data))

    for name, url in BMI.items():
        data = fetch(url)
        if name.endswith(".zip"):  # bare tabellen vi bruker
            z = zipfile.ZipFile(io.BytesIO(data))
            inner = next(n for n in z.namelist() if n.lower().endswith((".csv", ".xls")) and "excel95" not in n.lower() and "apple" not in n.lower())
            save(f"bmi/{name[:4]}{pathlib.Path(inner).suffix.lower()}", z.read(inner), url)
        else:
            save(f"bmi/{name}", data, url)

    for table, out, key in (("view_election.csv", "parlgov_aut.csv", "country_name_short"), ("election.csv", "parlgov_aut_valg.csv", "country_id")):
        rows = list(csv.DictReader(io.StringIO(fetch(PG + table).decode("utf-8"))))
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        if key == "country_name_short":
            w.writerows(r for r in rows if r[key] == "AUT" and r["election_type"] == "parliament")
        else:
            w.writerows(r for r in rows if r[key] == "59" and r["type_id"] == "13")
        save(out, buf.getvalue().encode("utf-8"), PG + table)

    for y in (2013, 2017, 2019, 2024):
        topo = json.loads(fetch(LAU.format(y)))
        obj = next(iter(topo["objects"].values()))
        obj["geometries"] = [g for g in obj["geometries"] if (g.get("properties") or {}).get("CNTR_CODE") == "AT"]
        save(f"kart/lau_{y}.json", json.dumps(topo, separators=(",", ":")).encode(), LAU.format(y))
    (OUT / "kilder.json").write_text(json.dumps(files, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
