#!/usr/bin/env python3
"""Henter data for valgene til Representantenes hus (og Senatet) i Australia 1949–2025.

  * aec/<år>/<fil>.csv     Australian Electoral Commission (AEC), Tally Room-nedlastingene for valgene 2004–2025
                           (© Commonwealth of Australia, CC BY 4.0): førstepreferanser per kandidat, to-kandidat-
                           preferert (TCP) og topartipreferert (TPP) per valgkrets, hele preferansefordelingen
                           (distribution of preferences), valgdeltakelse og manntall, preferanseflyten per parti og
                           Senatets førstepreferanser og valgte senatorer.
  * wiki_valg/<år>.txt     Wikipedia (CC BY-SA): artikkelen «<år> Australian federal election» for alle valg
                           1949–2025 (partienes førstepreferanser og seter, topartipreferert, Senatet).
  * wiki_div/<navn>.txt    Wikipedia: «Electoral results for the Division of <navn>» for alle valgkretser, med
                           kandidatene og to-kandidat-preferert resultat ved hvert valg (malene «Election box …»).
  * kart/<versjon>.geojson Australian Bureau of Statistics (ABS, CC BY 4.0): Commonwealth Electoral Divisions
                           (CED, generalisert) i ASGC 2004 og 2007 og ASGS 2011, 2016, 2018, 2021 og 2024.

Wikipedia hentes gjennom API-et med 20 sider per forespørsel, og skriptet venter lenge når API-et struper.
Lagres i data/australia/raw/ med SHA-256 i kilder.json. Kjør med seksjonsnavn for å hente bare noe:
    python3 scripts/australia/hent_data.py aec wiki kart
"""
import hashlib
import json
import os
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "australia" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
AAR = [1949, 1951, 1954, 1955, 1958, 1961, 1963, 1966, 1969, 1972, 1974, 1975, 1977, 1980, 1983, 1984, 1987, 1990,
       1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]
AEC = {2004: (12246, "results"), 2007: (13745, "Website"), 2010: (15508, "Website"), 2013: (17496, "Website"),
       2016: (20499, "Website"), 2019: (24310, "Website"), 2022: (27966, "Website"), 2025: (31496, "Website")}
AEC_FILER = ["HouseFirstPrefsByCandidateByVoteTypeDownload", "HouseTcpByCandidateByVoteTypeDownload",
             "HouseTppByDivisionDownload", "HouseDopByDivisionDownload", "HouseTurnoutByDivisionDownload",
             "HouseMembersElectedDownload", "HouseTcpFlowByPartyDownload", "HouseTppFlowByPartyDownload",
             "GeneralEnrolmentByDivisionDownload", "HouseInformalByDivisionDownload",
             "SenateFirstPrefsByStateByGroupByVoteTypeDownload", "SenateSenatorsElectedDownload"]
ABS = "https://geo.abs.gov.au/arcgis/rest/services"
KART = ["ASGC2004", "ASGC2007", "ASGS2011", "ASGS2016", "ASGS2018", "ASGS2021", "ASGS2024"]
API = "https://en.wikipedia.org/w/api.php"
kilder = {}


def fetch(url, tries=8):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                data = r.read()
            if b"too many requests" in data[:3000].lower() or b"Wikimedia Error" in data[:3000]:
                raise RuntimeError("strupet")
            return data
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            wait = 90 * (attempt + 1) if e.code == 429 else 10 * (attempt + 1)
            print(f"  HTTP {e.code}, venter {wait} s", flush=True)
            time.sleep(wait)
        except Exception as e:  # noqa: BLE001
            wait = 90 * (attempt + 1)
            print(f"  {e}, venter {wait} s", flush=True)
            time.sleep(wait)
    raise SystemExit(f"Ga opp: {url}")


def save(navn, data, url):
    p = OUT / navn
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    kilder[navn] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}


def skriv_kilder():
    p = OUT / "kilder.json"
    gamle = json.loads(p.read_text()) if p.exists() else {}
    gamle.update(kilder)
    p.write_text(json.dumps(dict(sorted(gamle.items())), indent=1, ensure_ascii=False))


def wiki_sider(titler):
    """{tittel: wikitekst} for opptil 20 titler per forespørsel, med omdirigeringer fulgt."""
    ut = {}
    for i in range(0, len(titler), 20):
        bolk = titler[i:i + 20]
        q = API + "?" + urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                               "format": "json", "formatversion": 2, "redirects": 1, "maxlag": 5,
                                               "titles": "|".join(bolk)})
        for attempt in range(8):
            d = json.loads(fetch(q))
            if "error" not in d:
                break
            print("  API:", d["error"].get("code"), flush=True)
            time.sleep(60 * (attempt + 1))
        mål = {r["from"]: r["to"] for r in d["query"].get("redirects", [])}
        sider = {p["title"]: p["revisions"][0]["slots"]["main"]["content"] for p in d["query"]["pages"] if "revisions" in p}
        for t in bolk:
            tt = t.replace("_", " ")
            tt = mål.get(tt, tt)
            if tt in sider:
                ut[t] = (sider[tt], f"https://en.wikipedia.org/wiki/{urllib.parse.quote(tt.replace(' ', '_'))}")
        print(f"  wiki {i + len(bolk)}/{len(titler)}", flush=True)
        time.sleep(5)
    return ut


def main():
    only = set(sys.argv[1:])
    if not only or "aec" in only:
        for aar, (eid, mappe) in AEC.items():
            for f in AEC_FILER:
                navn = f"aec/{aar}/{f}.csv"
                if (OUT / navn).exists():
                    continue
                url = f"https://results.aec.gov.au/{eid}/{mappe}/Downloads/{f}-{eid}.csv"
                data = fetch(url)
                if data:
                    save(navn, data, url)
                    print(navn, len(data), flush=True)
                else:
                    print("mangler", navn, flush=True)
        skriv_kilder()

    if not only or "wiki" in only:
        titler = [f"{a} Australian federal election" for a in AAR if not (OUT / f"wiki_valg/{a}.txt").exists()]
        for t, (tekst, url) in wiki_sider(titler).items():
            save(f"wiki_valg/{t[:4]}.txt", tekst.encode(), url)
        skriv_kilder()
        # Alle sidene «Electoral results for the Division of …». Lista kan også gis som fil (ett kretsnavn per linje)
        # med miljøvariabelen KRETSLISTE, hvis Wikipedia avviser listekallet.
        prefiks = "Electoral results for the Division of "
        if os.environ.get("KRETSLISTE"):
            sider = [prefiks + n.strip() for n in pathlib.Path(os.environ["KRETSLISTE"]).read_text().splitlines() if n.strip()]
        else:
            q = API + "?" + urllib.parse.urlencode({"action": "query", "list": "allpages", "apprefix": prefiks,
                                                   "aplimit": 500, "apfilterredir": "nonredirects", "format": "json", "formatversion": 2})
            sider = [p["title"] for p in json.loads(fetch(q))["query"]["allpages"]]
        sider = [t for t in sider if "(state" not in t]  # Tasmanias delstatskretser
        print(len(sider), "kretssider", flush=True)
        mangler = [t for t in sider if not (OUT / f"wiki_div/{t.removeprefix(prefiks)}.txt").exists()]
        for i in range(0, len(mangler), 20):  # lagres etter hver bolk, så et avbrudd ikke koster det som er hentet
            for t, (tekst, url) in wiki_sider(mangler[i:i + 20]).items():
                save(f"wiki_div/{t.removeprefix(prefiks)}.txt", tekst.encode(), url)
            skriv_kilder()

    if not only or "wiki_ekstra" in only:
        # Kretsresultater som ikke har egen side «Electoral results for …»: Namadgi (ACT, 1996–1998) står i
        # kretsartikkelen, og Dickson 1993 (utsatt valg etter et dødsfall) på siden om det utsatte valget.
        ekstra = {"Namadgi": "Division of Namadgi", "Dickson 1993": "1993 Dickson supplementary election"}
        titler = [t for n, t in ekstra.items() if not (OUT / f"wiki_ekstra/{n}.txt").exists()]
        hentet = wiki_sider(titler)
        for n, t in ekstra.items():
            if t in hentet:
                save(f"wiki_ekstra/{n}.txt", hentet[t][0].encode(), hentet[t][1])
        skriv_kilder()

    if not only or "wiki_res" in only:
        # Resultatsidene for Representantenes hus (valgartiklene viser dem bare som utdrag fra 1983).
        titler = [f"Results of the {a} Australian federal election (House of Representatives)" for a in AAR
                  if a < 2004 and not (OUT / f"wiki_res/{a}.txt").exists()]
        for t, (tekst, url) in wiki_sider(titler).items():
            save(f"wiki_res/{t[15:19]}.txt", tekst.encode(), url)
        skriv_kilder()

    if not only or "kart" in only:
        for v in KART:
            navn = f"kart/{v}.geojson"
            if (OUT / navn).exists():
                continue
            q = f"{ABS}/{v}/CED/MapServer/1/query?" + urllib.parse.urlencode(
                {"where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson", "maxAllowableOffset": 0.004, "geometryPrecision": 4})
            data = fetch(q)
            if not data or not re.search(rb'"features"\s*:\s*\[\s*\{', data):
                print("ingen data for", v, flush=True)
                continue
            save(navn, data, q)
            print(navn, len(data), flush=True)
        skriv_kilder()


if __name__ == "__main__":
    main()
