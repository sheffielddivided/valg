"""Henter rådata for Hellas-studien til data/hellas/raw/.

Den offisielle resultatsiden (ekloges.ypes.gr) avviser automatiske forespørsler, så kildene er Wikipedia (CC BY-SA):
  wiki/en/<id>.txt         engelske Wikipedias artikkel om valget (landsresultatene for alle partier)
  wiki/valg/<id>.txt       greske Wikipedias artikkel om valget (kontroll)
  wiki/krets/<navn>.txt    greske Wikipedias artikkel om hver valgkrets: de fem største partiene og setene deres i hvert valg
Kjør: python3 scripts/hellas/hent_data.py  (henter bare filer som mangler, med Special:Export i noen få forespørsler)
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

RAW = Path(__file__).resolve().parents[2] / "data/hellas/raw"
UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}

VALG = {
    "1974": ("1974", "1974"), "1977": ("1977", "1977"), "1981": ("1981", "1981"), "1985": ("1985", "1985"),
    "1989a": ("Ιουνίου 1989", "June 1989"), "1989b": ("Νοεμβρίου 1989", "November 1989"), "1990": ("1990", "1990"),
    "1993": ("1993", "1993"), "1996": ("1996", "1996"), "2000": ("2000", "2000"), "2004": ("2004", "2004"),
    "2007": ("2007", "2007"), "2009": ("2009", "2009"), "2012a": ("Μαΐου 2012", "May 2012"), "2012b": ("Ιουνίου 2012", "June 2012"),
    "2015a": ("Ιανουαρίου 2015", "January 2015"), "2015b": ("Σεπτεμβρίου 2015", "September 2015"), "2019": ("2019", "2019"),
    "2023a": ("Μαΐου 2023", "May 2023"), "2023b": ("Ιουνίου 2023", "June 2023"),
}
KRETSER = ("Άρτας;Έβρου;Α΄ Θεσσαλονίκης;Α΄ Πειραιώς;Αιτωλοακαρνανίας;Ανατολικής Αττικής;Αργολίδας;Αρκαδίας;Αχαΐας;Β΄ Θεσσαλονίκης;"
           "Β΄ Πειραιώς;Βοιωτίας;Βόρειου Τομέα Αθηνών;Γρεβενών;Δήμου Αθηναίων;Δράμας;Δυτικής Αττικής;Δυτικού Τομέα Αθηνών;Δωδεκανήσου;"
           "Ευβοίας;Ευρυτανίας;Ζακύνθου;Ηλείας;Ημαθίας;Ηρακλείου;Θεσπρωτίας;Ιωαννίνων;Κέρκυρας;Καβάλας;Καρδίτσας;Καστοριάς;Κεφαλληνίας;"
           "Κιλκίς;Κοζάνης;Κορινθίας;Κυκλάδων;Λάρισας;Λέσβου;Λακωνίας;Λασιθίου;Λευκάδας;Μαγνησίας;Μεσσηνίας;Νότιου Τομέα Αθηνών;Ξάνθης;"
           "Πέλλας;Πιερίας;Πρέβεζας;Ρεθύμνου;Ροδόπης;Σάμου;Σερρών;Τρικάλων;Φθιώτιδας;Φλώρινας;Φωκίδας;Χίου;Χαλκιδικής;Χανίων;"
           "Επικρατείας").split(";")
kilder = {}


def eksport(wiki, titler, mappe):
    """Henter mange sider i én forespørsel med Special:Export (gir færre forespørsler enn én per side)."""
    import re
    import xml.etree.ElementTree as ET
    mangler = [(t, f) for t, f in titler if not (RAW / mappe / f"{f}.txt").exists()]
    if not mangler:
        return
    data = urllib.parse.urlencode({"pages": "\n".join(t for t, _ in mangler), "curonly": "1", "templates": "", "action": "submit"}).encode()
    url = f"https://{wiki}.wikipedia.org/w/index.php?title=Special:Export"
    for forsok in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA), timeout=120) as r:
                xml = r.read().decode("utf-8")
            break
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(60 * (forsok + 1))
    root = ET.fromstring(xml)
    ns = {"m": root.tag.split("}")[0][1:]}
    sider = {}
    for page in root.findall("m:page", ns):
        tittel = page.find("m:title", ns).text
        tekst = page.find("m:revision/m:text", ns).text or ""
        sider[tittel] = tekst
    omdir = []
    for t, f in mangler:
        tekst = sider.get(t)
        if tekst is None:
            print("mangler", wiki, t)
            continue
        m = re.match(r"\s*#(?:REDIRECT|ΑΝΑΚΑΤΕΥΘΥΝΣΗ)\s*\[\[([^\]#|]+)", tekst, re.I)
        if m:
            omdir.append((m.group(1).strip(), f))
            continue
        fil = RAW / mappe / f"{f}.txt"
        fil.parent.mkdir(parents=True, exist_ok=True)
        fil.write_text(tekst)
        kilder[f"{mappe}/{f}.txt"] = f"https://{wiki}.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"))
        print("hentet", mappe, f, len(tekst))
    if omdir:
        time.sleep(5)
        eksport(wiki, omdir, mappe)


def main():
    kf = RAW / "kilder.json"
    if kf.exists():
        kilder.update(json.loads(kf.read_text()))
    try:
        eksport("en", [(f"{en} Greek legislative election", vid) for vid, (el, en) in VALG.items()], "wiki/en")
        eksport("el", [(f"Εκλογική περιφέρεια {k}", k) for k in KRETSER], "wiki/krets")
        eksport("el", [(f"Ελληνικές βουλευτικές εκλογές {el}", vid) for vid, (el, en) in VALG.items()], "wiki/valg")
    finally:
        kf.write_text(json.dumps(dict(sorted(kilder.items())), ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()
