#!/usr/bin/env python3
"""Henter data for valg til Dáil Éireann 1923–2024.

  * ei/<NN>/index.html, ei/<NN>/<kode>.html
                          ElectionsIreland.org (Christopher Took og Seán Donnelly): oversikten over hvert valg til
                          Dáil nr. NN (4 = 1923 … 34 = 2024) og resultatsiden for hver valgkrets, med
                          førstepreferanser, parti, status (valgt, utslått, tapt depositum) og kjønn for hver kandidat.
  * wiki/<tittel>.txt     Wikipedia (CC BY-SA): wikiteksten for valgkretsartiklene som er lenket fra artiklene om
                          valgene 2016, 2020 og 2024. Malene «STV Election box candidate2» har stemmetallet for hver
                          kandidat etter hver telling, slik at overføringene kan regnes ut.
  * kart/grenser_<år>.geojson
                          Tailte Éireann (CC BY 4.0): valgkretsgrensene fra 2013 (brukt 2016), 2017 (brukt 2020) og
                          2023 (brukt 2024).

Lagres i data/irland/raw/ med SHA-256 i kilder.json. Sidene hos ElectionsIreland hentes med et halvt sekunds pause.
"""
import hashlib
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "irland" / "raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
EI = "https://electionsireland.org/"
DAILS = range(4, 35)  # 4. Dáil (1923) til 34. Dáil (2024)
# Kretser der resultatsiden hos ElectionsIreland mangler (Galway 1927 og 1932); tallene tas fra Wikipedia.
EKSTRA_WIKI = ["Galway (Dáil constituency)"]
WIKI_VALG = {"2016": "2016 Irish general election", "2020": "2020 Irish general election", "2024": "2024 Irish general election"}
GRENSER = {
    "2013": "https://data-osi.opendata.arcgis.com/api/download/v1/items/ca26d0becaa249a69e7cc05918700802/geojson?layers=0",
    "2017": "https://data-osi.opendata.arcgis.com/api/download/v1/items/cd64ef76ef3b4c04bdce1f556bc43892/geojson?layers=0",
    "2023": "https://data-osi.opendata.arcgis.com/api/download/v1/items/a37ad6a3a6ff47e4a5a0ff313b418448/geojson?layers=0",
}


def fetch(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print("  feil", url, e, "- prøver igjen", flush=True)
            time.sleep((60 if "429" in str(e) else 5) * (attempt + 1))
    raise RuntimeError(url)


def main():
    only = set(sys.argv[1:])  # f.eks. «ei», «wiki», «kart», «deltakelse», «dail»
    files = {}
    kilder = OUT / "kilder.json"

    def skriv_kilder():  # slår sammen med fila, så flere deler kan hentes hver for seg
        alle = json.loads(kilder.read_text()) if kilder.exists() else {}
        alle.update(files)
        alle = {k: v for k, v in alle.items() if (OUT / k).exists()}
        kilder.write_text(json.dumps(dict(sorted(alle.items())), indent=1, ensure_ascii=False))

    def save(name, data, url):
        p = OUT / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        files[name] = {"url": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}

    if not only or "ei" in only:
        fra = next((int(a[4:]) for a in sys.argv[1:] if a.startswith("fra=")), DAILS[0])
        lenke = re.compile(r'result\.cfm\?election=([0-9A-Za-z]+)&(?:amp;)?cons=(\d+)')
        forrige_kode, forrige_sider = None, []
        # Koder som alt er brukt; «1982feb» og «1982nov» kan ikke ordnes etter årstall alene.
        brukte = {(OUT / f"ei/{n:02d}/kode.txt").read_text().strip() for n in DAILS
                  if n < fra and (OUT / f"ei/{n:02d}/kode.txt").exists()}
        if fra > DAILS[0]:
            d = OUT / f"ei/{fra - 1:02d}"
            forrige_kode = (d / "kode.txt").read_text().strip()
            forrige_sider = [p.read_text(errors="replace") for p in d.glob("[0-9]*.html")]
        for n in DAILS:
            if n < fra:
                continue
            url = f"{EI}results/general/{n:02d}dail.cfm"
            index = fetch(url)
            save(f"ei/{n:02d}/index.html", index, url)
            links = lenke.findall(index.decode("utf-8", "replace"))
            ordinaere = [e for e, _ in links if not e.endswith("B")]
            if ordinaere:
                # Suppleringsvalg har en kode med «B» til slutt; den vanligste koden er det ordinære valget.
                kode = max(set(ordinaere), key=ordinaere.count)
                kø = sorted({int(c) for e, c in links if e == kode})
            else:
                # Oversiktssidene fra 1973 er avkortet. Resultatsidene fra forrige valg lenker til samme krets ved neste
                # valg; derfra følges lenkene til forrige og neste krets til alle kretsene er funnet.
                senere = [(e, int(c)) for t in forrige_sider for e, c in lenke.findall(t)
                          if e not in brukte and not e.endswith("B") and e[:4] >= forrige_kode[:4] and e[:4] <= "2030"]
                kode = max({e for e, _ in senere}, key=lambda e: sum(1 for x, _ in senere if x == e))
                kø = sorted({c for e, c in senere if e == kode})
                print(f"  {n:02d}. Dáil: oversikten mangler lenker, følger lenkene fra {len(kø)} kretser", flush=True)
            sett, sider = set(), []
            while kø:
                c = kø.pop(0)
                if c in sett:
                    continue
                sett.add(c)
                url = f"{EI}result.cfm?election={kode}&cons={c}"
                side = fetch(url)
                time.sleep(0.5)
                if b"candidate.cfm?ID=" not in side and b"Missing Page" not in side[:2000]:
                    print(f"  ingen kandidater for krets {c}", flush=True)
                    continue
                save(f"ei/{n:02d}/{c}.html", side, url)
                t = side.decode("utf-8", "replace")
                sider.append(t)
                kø += [int(x) for e, x in lenke.findall(t) if e == kode and int(x) not in sett]
            print(f"{n:02d}. Dáil: {kode}, {len(sider)} kretser", flush=True)
            forrige_kode, forrige_sider = kode, sider
            brukte.add(kode)
            (OUT / f"ei/{n:02d}/kode.txt").write_text(kode)
            skriv_kilder()

    if not only or "kart" in only:
        for y, url in GRENSER.items():
            save(f"kart/grenser_{y}.geojson", fetch(url), url)
            print("grenser", y, flush=True)
        skriv_kilder()
    if not only or "deltakelse" in only:
        # Manntallet mangler hos ElectionsIreland før 1992; valgdeltakelsen hentes fra infoboksen i valgartiklene.
        for n in DAILS:
            ar = {23: "February 1982", 24: "November 1982", 5: "June 1927", 6: "September 1927"}.get(n)
            kode = (OUT / f"ei/{n:02d}/kode.txt").read_text().strip()
            tittel = f"{ar or kode[:4]} Irish general election"
            if (OUT / f"wiki_valg/{n:02d}.txt").exists():
                continue
            url = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": tittel, "action": "raw"})
            save(f"wiki_valg/{n:02d}.txt", fetch(url), url)
            print("valgartikkel", tittel, flush=True)
            time.sleep(2)
        skriv_kilder()
    if not only or "dail" in only:
        # Artiklene om hver Dáil har TD-ene ved valget med parti; de brukes til å rette partikoder hos ElectionsIreland.
        for n in DAILS:
            if (OUT / f"wiki_dail/{n:02d}.txt").exists():
                continue
            nr = f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"
            url = "https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": f"{nr} Dáil", "action": "raw"})
            save(f"wiki_dail/{n:02d}.txt", fetch(url), url)
            print("Dáil-artikkel", nr, flush=True)
            time.sleep(2)
        skriv_kilder()
    if not only or "wiki" in only:
        # Wikiteksten hentes med index.php?action=raw (API-et struper ofte uregistrerte klienter).
        raw = lambda t: fetch("https://en.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": t, "action": "raw"}))
        titler = set()
        for y, side in WIKI_VALG.items():
            tekst = raw(side).decode()
            titler |= {m.strip() for m in re.findall(r"\[\[([^\]|#]+\(Dáil constituency\))", tekst)}
            time.sleep(2)
        # Kretsnavnene i grensefilene dekker kretser som valgartiklene ikke lenker til direkte.
        for f, felt in (("2013", "MAX_CON_NA"), ("2017", "CON_SEAT_"), ("2023", "ENG_NAME_VALUE")):
            for g in json.loads((OUT / f"kart/grenser_{f}.geojson").read_text())["features"]:
                titler.add(re.sub(r"-(?!Central|West|East|North|South)", "–", re.sub(r"\s*\(\d+\)\s*$", "", g["properties"][felt])).strip() + " (Dáil constituency)")
        titler |= set(EKSTRA_WIKI)
        print(len(titler), "valgkretsartikler", flush=True)
        har = {re.sub(r"[^a-z]", "", n.lower()) for n in (p.stem for p in (OUT / "wiki").glob("*.txt"))} if (OUT / "wiki").exists() else set()
        for t in sorted(titler):
            navn = t.replace(" (Dáil constituency)", "").replace("/", "_")
            if re.sub(r"[^a-z]", "", navn.lower()) in har:
                continue  # hentet før
            try:
                tekst = raw(t)
            except RuntimeError:
                print("  mangler", t, flush=True)
                continue
            m = re.match(rb"#REDIRECT\s*\[\[([^\]]+)\]\]", tekst, re.I)
            if m:  # følg én omdirigering
                t2 = m.group(1).decode().split("#")[0]
                time.sleep(2)
                tekst = raw(t2)
            save(f"wiki/{navn}.txt", tekst, "https://en.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_")))
            time.sleep(2)
        skriv_kilder()



if __name__ == "__main__":
    main()
