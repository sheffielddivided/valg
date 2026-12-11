#!/usr/bin/env python3
"""Henter data for valgene til Representantenes hus i New Zealand 1935–2023.

  * wiki_valg/<år>.txt     Wikipedia (CC BY-SA): wikiteksten til artikkelen «<år> New Zealand general election».
                           Tabellen over partiene (stemmer og seter, fra 1996 delt på valgkrets- og listeseter) og
                           malene «NZ electorate result …» med vinner, parti, flertall og nummer to i hver valgkrets.
  * wiki_res/<år>.txt      Wikipedia: «Results of the <år> New Zealand general election» der artikkelen finnes
                           (partistemmene i prosent per valgkrets).
  * kart/<type>_<år>.geojson
                           Stats NZ (CC BY 4.0), ArcGIS-tjenesten til StatsNZGeospatial: de alminnelige valgkretsene
                           (General Electorates) og Māori-kretsene (Māori Electorates) fra grensegjennomgangene i 2007
                           (brukt 2008 og 2011), 2014 (2014 og 2017) og 2020 (2020 og 2023). Forenklet på serveren
                           (maxAllowableOffset) og i lengde- og breddegrad. Kretsgrensene omfatter sjøterritoriet.
  * kart/land.geojson      Stats NZ (CC BY 4.0): kommunene og Aucklands lokalstyreområder (TALB 2023), klippet langs
                           kysten. Brukes bare til å klippe valgkretsene mot land.

Lagres i data/new-zealand/raw/ med SHA-256 i kilder.json. Electoral Commission (electionresults.govt.nz, elections.nz)
stenger for automatiske klienter, så valgresultatene tas fra Wikipedia, som gjengir de offisielle tallene.
"""
import hashlib
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "new-zealand" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
AAR = [1935, 1938, 1943, 1946, 1949, 1951, 1954, 1957, 1960, 1963, 1966, 1969, 1972, 1975, 1978, 1981, 1984, 1987, 1990,
       1993, 1996, 1999, 2002, 2005, 2008, 2011, 2014, 2017, 2020, 2023]
ARCGIS = "https://services2.arcgis.com/vKb0s8tBIA3bdocZ/arcgis/rest/services"
GRENSER = {(t, a): f"{ARCGIS}/{urllib.parse.quote(t)}_Electorates_{a}/FeatureServer/0/query"
           for t in ("General", "Māori") for a in (2007, 2014, 2020)}


def fetch(url, wiki=False):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                data = r.read()
            if wiki and data.lstrip().startswith(b"<!DOCTYPE html"):
                raise RuntimeError("Wikimedia-feilside (struping)")
            return data
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            print("  feil", url, e, "- prøver igjen", flush=True)
            time.sleep((60 if e.code == 429 else 5) * (attempt + 1))
        except Exception as e:  # noqa: BLE001
            print("  feil", url, e, "- prøver igjen", flush=True)
            time.sleep(30 * (attempt + 1))
    raise RuntimeError(url)


def main():
    only = set(sys.argv[1:])  # f.eks. «wiki», «kart»
    files = {}
    kilder = OUT / "kilder.json"

    def skriv_kilder():
        alle = json.loads(kilder.read_text()) if kilder.exists() else {}
        alle.update(files)
        alle = {k: v for k, v in alle.items() if (OUT / k).exists()}
        kilder.write_text(json.dumps(dict(sorted(alle.items())), indent=1, ensure_ascii=False))

    def save(name, data, url):
        p = OUT / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}

    def wiki(tittel):
        url = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": tittel, "action": "raw"})
        data = fetch(url, wiki=True)
        time.sleep(3)
        if data and data.lstrip().upper().startswith(b"#REDIRECT"):
            ny = data.decode().split("[[", 1)[1].split("]]", 1)[0]
            return wiki(ny)
        return data, url

    if not only or "wiki" in only:
        for a in AAR:
            for mappe, tittel in (("wiki_valg", f"{a} New Zealand general election"),
                                  ("wiki_res", f"Results of the {a} New Zealand general election")):
                if (OUT / f"{mappe}/{a}.txt").exists():
                    continue
                data, url = wiki(tittel)
                if data:
                    save(f"{mappe}/{a}.txt", data, url)
                    print(mappe, a, len(data), flush=True)
            skriv_kilder()

    if not only or "kart" in only:
        for (t, a), url in GRENSER.items():
            navn = f"kart/{'maori' if t != 'General' else 'general'}_{a}.geojson"
            if (OUT / navn).exists():
                continue
            q = url + "?" + urllib.parse.urlencode({"where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson",
                                                    "maxAllowableOffset": 0.0005, "geometryPrecision": 5})
            save(navn, fetch(q), q)
            print(navn, flush=True)
        if not (OUT / "kart/land.geojson").exists():
            q = f"{ARCGIS}/TALB_2023Census_DwellingDensity_FINAL_Clipped/FeatureServer/0/query?" + urllib.parse.urlencode(
                {"where": "1=1", "outFields": "TALB2023_V1_00_NAME", "outSR": 4326, "f": "geojson",
                 "maxAllowableOffset": 0.0005, "geometryPrecision": 5})
            save("kart/land.geojson", fetch(q), q)
            print("kart/land.geojson", flush=True)
        skriv_kilder()


if __name__ == "__main__":
    main()
