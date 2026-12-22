"""Henter råfilene til Mauritius-studien: kretsprotokollene fra valgmyndigheten (OEC), wikitekst og V-Dem.

  python3 scripts/mauritius/hent_data.py

Valgmyndighetens tjener svarer ofte 502. Bare filer som mangler, hentes, så skriptet kan kjøres på nytt til alt er på plass.
"""
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hentefelles import UA, Henter  # noqa: E402

OEC = "https://electoral.govmu.org/oec/wp-admin/admin-ajax.php?juwpfisadmin=false&action=wpfd"
# valg: kategorien med protokollene for hver krets. 228 er vedtaket om beste tapere i 2024.
KATEGORIER = {1967: 55, 1976: 71, 1982: 79, 1983: 87, 1987: 94, 1991: 85, 1995: 78, 2000: 76, 2005: 61, 2010: 28, 2014: 27, 2019: 23, 2024: 232, "beste": 228}
AAR = (1948, 1953, 1959, 1963, 1967, 1976, 1982, 1983, 1987, 1991, 1995, 2000, 2005, 2010, 2014, 2019, 2024)


def hent(url):
    for n in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError) as e:
            feil = e
            time.sleep(3 + 4 * n)
    raise feil


h = Henter("mauritius")
ut = h.raw / "oec"
ut.mkdir(exist_ok=True)
for kat in KATEGORIER.values():
    filer = json.loads(hent(f"{OEC}&task=files.display&view=files&id={kat}&rootcat={kat}&page=1").decode("utf-8-sig"))["files"]
    for f in filer:
        maal = ut / f"{kat}-{f['ID']}.pdf"
        url = f"{OEC}&task=file.download&wpfd_category_id={kat}&wpfd_file_id={f['ID']}"
        h.kilder[f"oec/{maal.name}"] = url
        if maal.exists():
            continue
        try:
            d = hent(url)
        except (urllib.error.URLError, TimeoutError) as e:
            print("mangler", maal.name, e)
            continue
        if d[:4] == b"%PDF":
            maal.write_bytes(d)
        time.sleep(0.3)
h.wiki("en", {f"{y}_Mauritian_general_election": f"{y} Mauritian general election" for y in AAR} | {"Constituencies_of_Mauritius": "Constituencies of Mauritius", "Best_Loser_System": "Best Loser System",
              "Politics_of_Mauritius": "Politics of Mauritius", "Elections_in_Mauritius": "Elections in Mauritius", "1968_Mauritian_riots": "1968 Mauritian riots", "1999_Mauritian_riots": "1999 Mauritian riots"})
h.vdem("MUS")
h.ferdig()
