"""Bygger land/hellas/data/{hellas.json, omrader.json} og kartkoblingen fra rådataene i data/hellas/raw/.

Kilder (se hent_data.py): engelske Wikipedias valgartikler (landsresultatene for alle partier, {{Election results}})
og greske Wikipedias artikler om valgkretsene (de fem største partiene og setene deres i hvert valg).
Kjør: python3 scripts/hellas/bygg_data.py  og deretter  (cd scripts/kart && npm run hellas)
"""
import json
import re
from collections import Counter
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
RAW = ROT / "data/hellas/raw"
UT = ROT / "land/hellas/data"

VALG = ["1974", "1977", "1981", "1985", "1989a", "1989b", "1990", "1993", "1996", "2000", "2004", "2007", "2009",
        "2012a", "2012b", "2015a", "2015b", "2019", "2023a", "2023b"]
DATO = {"1974": "1974-11-17", "1977": "1977-11-20", "1981": "1981-10-18", "1985": "1985-06-02", "1989a": "1989-06-18",
        "1989b": "1989-11-05", "1990": "1990-04-08", "1993": "1993-10-10", "1996": "1996-09-22", "2000": "2000-04-09",
        "2004": "2004-03-07", "2007": "2007-09-16", "2009": "2009-10-04", "2012a": "2012-05-06", "2012b": "2012-06-17",
        "2015a": "2015-01-25", "2015b": "2015-09-20", "2019": "2019-07-07", "2023a": "2023-05-21", "2023b": "2023-06-25"}
MND = {"a": {"1989": "jun.", "2012": "mai", "2015": "jan.", "2023": "mai"}, "b": {"1989": "nov.", "2012": "jun.", "2015": "sep.", "2023": "jun."}}

PARTIER = {
    "ND": ("Nea Dimokratia (Nytt demokrati)", "ND", "#1f5fb4"),
    "PASOK": ("PASOK (fra 2015 Demokratisk samling, 2017–2022 KINAL)", "PASOK", "#2f9e44"),
    "SYN": ("SYRIZA og forløperne (KKE-esoterikou, Synaspismos)", "SYRIZA", "#d6336c"),
    "KKE": ("Kommunistpartiet (KKE; Forent venstre 1974)", "KKE", "#c92a2a"),
    "EK": ("Sentrumsunionen (EK-ND, EDIK)", "EDIK", "#e8a33d"),
    "EP": ("Nasjonal samling (1977) / EPEN (1985)", "EP/EPEN", "#5c4d7d"),
    "DIANA": ("Demokratisk fornyelse (DIANA)", "DIANA", "#7ba7d9"),
    "POLAN": ("Politisk vår (POLAN)", "POLAN", "#36a3c9"),
    "DIKKI": ("Demokratisk sosial bevegelse (DIKKI)", "DIKKI", "#a0522d"),
    "LAOS": ("Folkets ortodokse samling (LAOS)", "LAOS", "#2b4c7e"),
    "XA": ("Det gylne daggry (Chrysi Avgi)", "XA", "#343a40"),
    "ANEL": ("Uavhengige grekere (ANEL)", "ANEL", "#748ab8"),
    "DIMAR": ("Demokratisk venstre (DIMAR)", "DIMAR", "#f08c3a"),
    "POTAMI": ("Elven (To Potami)", "Potami", "#3bc9db"),
    "EKE": ("Union av sentrister (EK)", "EK", "#c2b03a"),
    "LAE": ("Folkelig enhet (LAE)", "LAE", "#a61e4d"),
    "EL": ("Gresk løsning (Elliniki Lysi)", "EL", "#4dabf7"),
    "MERA": ("MeRA25", "MeRA25", "#f76707"),
    "NIKI": ("Seier (Niki)", "Niki", "#a68a4b"),
    "PE": ("Frihetens kurs (Plefsi Eleftherias)", "PE", "#9c36b5"),
    "SPART": ("Spartanerne (Spartiates)", "Spartiates", "#5f7d4e"),
    "OTH": ("Andre", "Andre", "#b5b5b5"),
}
ORDER = ["KKE", "SYN", "LAE", "MERA", "PE", "DIMAR", "PASOK", "DIKKI", "EK", "POTAMI", "EKE", "POLAN", "DIANA", "ND",
         "ANEL", "NIKI", "EL", "LAOS", "EP", "SPART", "XA", "OTH"]


def gruppe_en(navn):
    n = navn.lower()
    regler = [
        (r"^new democracy", "ND"),
        (r"^pasok|panhellenic socialist|^democratic alignment|movement for change", "PASOK"),
        (r"^syriza|^synaspismos|coalition of the left|communist party of greece \(interior\)$", "SYN"),
        (r"^communist party of greece$|^united left$", "KKE"),
        (r"centre union|union of the democratic cent", "EK"),
        (r"^national alignment|^national political union", "EP"),
        (r"^democratic renewal", "DIANA"),
        (r"^political spring", "POLAN"),
        (r"^democratic social movement", "DIKKI"),
        (r"^popular orthodox rally", "LAOS"),
        (r"golden dawn", "XA"),
        (r"^independent greeks", "ANEL"),
        (r"^democratic left", "DIMAR"),
        (r"^the river", "POTAMI"),
        (r"^union of centrists", "EKE"),
        (r"^popular unity", "LAE"),
        (r"^greek solution", "EL"),
        (r"^mera25", "MERA"),
        (r"^victory", "NIKI"),
        (r"^course of freedom", "PE"),
        (r"^spartans", "SPART"),
    ]
    for rx, g in regler:
        if re.search(rx, n):
            return g
    return "OTH"


def gruppe_el(navn):
    n = navn.replace("_", " ")
    regler = [
        (r"^Νέα Δημοκρατία", "ND"),
        (r"^(ΚΚΕ$|Κομμουνιστικό Κόμμα Ελλάδας$|Ενωμένη Αριστερά)", "KKE"),
        (r"Πανελλήνιο Σοσιαλιστικό|^Κίνημα Αλλαγής|^Δημοκρατική Συμπαράταξη|^ΠΑΣΟΚ", "PASOK"),
        (r"^Συνασπισμός|^ΣΥΡΙΖΑ|Ελλάδας Εσωτερικού", "SYN"),
        (r"^Χρυσή Αυγή|Χρυσή Αυγή$", "XA"),
        (r"^Λαϊκός Ορθόδοξος", "LAOS"),
        (r"^Δημοκρατικό Κοινωνικό Κίνημα", "DIKKI"),
        (r"^Ανεξάρτητοι Έλληνες", "ANEL"),
        (r"^Ελληνική Λύση", "EL"),
        (r"^Το Ποτάμι", "POTAMI"),
        (r"^Πολιτική Άνοιξη", "POLAN"),
        (r"^Δημοκρατική Ανανέωση", "DIANA"),
        (r"^Εθνική Πολιτική Ένωσις|^Εθνική Παράταξις", "EP"),
        (r"^Σπαρτιάτες", "SPART"),
        (r"^Δημοκρατική Αριστερά", "DIMAR"),
        (r"^Ένωση Δημοκρατικού Κέντρου|^Ένωσις Κέντρου", "EK"),
        (r"^Ένωση Κεντρώων", "EKE"),
        (r"^ΜέΡΑ ?25|^Μέτωπο Ευρωπαϊκής Ρεαλιστικής", "MERA"),
        (r"^Πλεύση Ελευθερίας", "PE"),
        (r"^Νίκη", "NIKI"),
        (r"^Λαϊκή Ενότητα", "LAE"),
    ]
    for rx, g in regler:
        if re.search(rx, n):
            return g
    return "OTH"


# ---------- landsresultater (engelsk Wikipedia) ----------
def fjern_maler(t, navn):
    """Fjerner {{navn|...}} med nøstede klammer."""
    while True:
        m = re.search(r"\{\{\s*(?:" + navn + r")\b", t, re.I)
        if not m:
            return t
        i, dybde = m.start(), 0
        j = i
        while j < len(t):
            if t.startswith("{{", j):
                dybde += 1
                j += 2
            elif t.startswith("}}", j):
                dybde -= 1
                j += 2
                if dybde == 0:
                    break
            else:
                j += 1
        t = t[:i] + t[j:]


def landsresultat(vid):
    t = (RAW / f"wiki/en/{vid}.txt").read_text()
    t = re.sub(r"<!--.*?-->", "", t, flags=re.S)
    t = re.sub(r"<ref[^>]*/>", "", t)
    t = re.sub(r"<ref[^>]*>.*?</ref>", "", t, flags=re.S)
    m = re.search(r"\{\{Election results(.*?)\n\}\}", t, re.S)
    b = fjern_maler(m.group(1), "efn|refn|sfn|small")
    b = re.sub(r"\{\{(?:ill|nowrap|lang\|[a-z]+|lang-el)\|([^|}]*)[^}]*\}\}", r"\1", b)
    b = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", b)
    felt = {}
    for del_ in re.split(r"\|", b):
        if "=" in del_:
            k, v = del_.split("=", 1)
            felt[k.strip()] = v.strip()
    lister = []
    i = 1
    while f"party{i}" in felt:
        navn = re.sub(r"<[^>]+>|'''?", "", felt[f"party{i}"]).strip()
        stemmer = int(re.sub(r"[^\d]", "", felt.get(f"votes{i}", "0")) or 0)
        seter = int(re.sub(r"[^\d]", "", felt.get(f"seats{i}", "0")) or 0)
        if stemmer:
            lister.append((navn, stemmer, seter))
        i += 1
    tall = lambda k: int(re.sub(r"[^\d]", "", felt[k])) if re.sub(r"[^\d]", "", felt.get(k, "")) else 0
    return lister, tall("invalid"), tall("blank"), tall("electorate")


# ---------- valgkretser (gresk Wikipedia) ----------
# Fil (artikkelnavn) → (kode, navn). Grensene er de fra 2019: Athen B er delt i tre, Attika i øst og vest.
KRETS = {
    "Έβρου": ("evros", "Evros"), "Ροδόπης": ("rodopi", "Rodopi"), "Ξάνθης": ("xanthi", "Xanthi"), "Καβάλας": ("kavala", "Kavala"),
    "Δράμας": ("drama", "Drama"), "Σερρών": ("serres", "Serres"), "Α΄ Θεσσαλονίκης": ("thess-a", "Thessaloniki A"),
    "Β΄ Θεσσαλονίκης": ("thess-b", "Thessaloniki B"), "Χαλκιδικής": ("khalkidiki", "Khalkidiki"), "Κιλκίς": ("kilkis", "Kilkis"),
    "Πέλλας": ("pella", "Pella"), "Ημαθίας": ("imathia", "Imathia"), "Πιερίας": ("pieria", "Pieria"), "Κοζάνης": ("kozani", "Kozani"),
    "Γρεβενών": ("grevena", "Grevena"), "Καστοριάς": ("kastoria", "Kastoria"), "Φλώρινας": ("florina", "Florina"),
    "Ιωαννίνων": ("ioannina", "Ioannina"), "Άρτας": ("arta", "Arta"), "Θεσπρωτίας": ("thesprotia", "Thesprotia"),
    "Πρέβεζας": ("preveza", "Preveza"), "Λάρισας": ("larisa", "Larisa"), "Καρδίτσας": ("karditsa", "Karditsa"),
    "Μαγνησίας": ("magnesia", "Magnesia"), "Τρικάλων": ("trikala", "Trikala"), "Φθιώτιδας": ("fthiotida", "Fthiotida"),
    "Βοιωτίας": ("boiotia", "Boiotia"), "Ευβοίας": ("evia", "Evia"), "Ευρυτανίας": ("evrytania", "Evrytania"), "Φωκίδας": ("fokida", "Fokida"),
    "Κέρκυρας": ("korfu", "Korfu"), "Ζακύνθου": ("zakynthos", "Zakynthos"), "Κεφαλληνίας": ("kefalonia", "Kefalonia"),
    "Λευκάδας": ("lefkada", "Lefkada"), "Αχαΐας": ("akhaia", "Akhaia"), "Αιτωλοακαρνανίας": ("aitolia", "Aitolia-Akarnania"),
    "Ηλείας": ("ilia", "Elis"), "Αρκαδίας": ("arkadia", "Arkadia"), "Αργολίδας": ("argolis", "Argolis"), "Κορινθίας": ("korinthia", "Korinthia"),
    "Λακωνίας": ("lakonia", "Lakonia"), "Μεσσηνίας": ("messinia", "Messinia"), "Δήμου Αθηναίων": ("athen-a", "Athen A (byen)"),
    "Βόρειου Τομέα Αθηνών": ("athen-b1", "Athen B1 (nord)"), "Δυτικού Τομέα Αθηνών": ("athen-b2", "Athen B2 (vest)"),
    "Νότιου Τομέα Αθηνών": ("athen-b3", "Athen B3 (sør)"), "Ανατολικής Αττικής": ("attika-ost", "Øst-Attika"),
    "Δυτικής Αττικής": ("attika-vest", "Vest-Attika"), "Α΄ Πειραιώς": ("pireus-a", "Pireus A"), "Β΄ Πειραιώς": ("pireus-b", "Pireus B"),
    "Λέσβου": ("lesvos", "Lesvos"), "Σάμου": ("samos", "Samos"), "Χίου": ("khios", "Khios"), "Κυκλάδων": ("kykladene", "Kykladene"),
    "Δωδεκανήσου": ("dodekanesos", "Dodekanesos"), "Ηρακλείου": ("iraklio", "Iraklio"), "Λασιθίου": ("lasithi", "Lasithi"),
    "Ρεθύμνου": ("rethymno", "Rethymno"), "Χανίων": ("khania", "Khania"),
}
# GISCO LAU-kode (EL_RRKKxxxx, RR = regional enhet) → kode for valgkretsen.
RR = {"01": "rodopi", "02": "drama", "03": "evros", "04": "kavala", "05": "kavala", "06": "xanthi", "08": "imathia",
      "09": "kilkis", "10": "pella", "11": "pieria", "12": "serres", "13": "khalkidiki", "14": "kozani", "15": "grevena",
      "16": "kastoria", "17": "florina", "18": "ioannina", "19": "arta", "20": "thesprotia", "21": "preveza", "22": "larisa",
      "23": "karditsa", "24": "magnesia", "25": "magnesia", "26": "trikala", "27": "fthiotida", "28": "boiotia", "29": "evia",
      "30": "evrytania", "31": "fokida", "32": "korfu", "33": "zakynthos", "34": "kefalonia", "35": "kefalonia", "36": "lefkada",
      "37": "akhaia", "38": "aitolia", "39": "ilia", "40": "arkadia", "41": "argolis", "42": "korinthia", "43": "lakonia",
      "44": "messinia", "46": "athen-b1", "47": "athen-b2", "48": "athen-b3", "49": "attika-ost", "50": "attika-vest",
      "53": "lesvos", "55": "lesvos", "54": "samos", "56": "samos", "57": "khios", "61": "dodekanesos", "62": "dodekanesos",
      "64": "dodekanesos", "69": "dodekanesos", "71": "iraklio", "72": "lasithi", "73": "rethymno", "74": "khania",
      "99": "khalkidiki"}
for rr in ("58", "59", "60", "63", "65", "66", "67", "68", "70"):
    RR[rr] = "kykladene"


def lau_krets(gid, navn):
    s = gid[3:]
    rr, dd = s[:2], s[2:4]
    if rr == "07":  # Thessaloniki A er byområdet, med Pylaia (del av Pylaia-Chortiatis)
        return "thess-a" if dd in ("01", "02", "07", "08", "10", "11") or (dd == "12" and "Πυλαίας" in navn) else "thess-b"
    if rr == "45":  # Sentrale Athen: byen er A, Galatsi og Filadelfeia-Chalkidona hører til nord, resten til sør
        return "athen-a" if dd == "01" else "athen-b1" if dd in ("03", "08") else "athen-b3"
    if rr == "51":
        return "pireus-a" if dd == "01" else "pireus-b"
    if rr == "52":  # Øyene: Salamis i Pireus B, resten i Pireus A
        return "pireus-b" if dd == "01" else "pireus-a"
    return RR.get(rr)


MND_EL = {"Ιουνίου 1989": "1989a", "Νοεμβρίου 1989": "1989b", "Μαΐου 2012": "2012a", "Ιουνίου 2012": "2012b",
          "Ιανουαρίου 2015": "2015a", "Σεπτεμβρίου 2015": "2015b", "Μαΐου 2023": "2023a", "Ιουνίου 2023": "2023b"}


def valgid(rad):
    m = re.search(r"Ελληνικές βουλευτικές εκλογές ([^|\]]+)", rad)
    if not m:
        return None
    t = m.group(1).strip()
    return MND_EL.get(t, t if t in VALG else None)


def celle(c):
    lenker = [x for x in re.findall(r"\[\[([^\]]+)\]\]", c) if not re.match(r"(Αρχείο|File|Εικόνα|Image):", x)]
    if lenker:
        navn = lenker[0].split("|")[0].strip()
    else:
        navn = re.sub(r"'''|''|align=\"\w+\"\|", "", re.split(r"<br", c)[0]).strip(" |")
    m = re.search(r"([\d.]+)\s*[–-]\s*'*\s*([\d,]+)\s*%", c)
    if not m:
        return None
    s = re.search(r"%'*\s*\((\d+)\)", c)
    return navn, int(m.group(1).replace(".", "")), float(m.group(2).replace(",", ".")), int(s.group(1)) if s else 0


def krets_resultater(fil):
    tekst = re.split(r"\n=+\s*Ευρωεκλογ", fil.read_text())[0]
    ut = {}
    for rad in re.split(r"\n\|-", tekst):
        vid = valgid(rad[:400])
        if not vid:
            continue
        partier = [p for p in (celle(c) for c in re.split(r"\n\s*\|", rad)) if p]
        if partier:
            ut.setdefault(vid, partier)
    return ut


# ---------- andeler per valgkrets (engelsk Wikipedia, alle kretser, de største partiene) ----------
EN_SEKSJON = {"1974": "By constituency", "1977": "By constituency", "1981": "By constituency", "1985": "Results by constituency",
              "2007": "By region", "2009": "By constituency", "2012a": "By constituency", "2012b": "By region",
              "2015a": "By constituency", "2015b": "By region", "2019": "By region", "2023a": "Results by region",
              "2023b": "By constituency"}
EN_KRETS = {
    "achaea": "akhaia", "aetolia-akarnania": "aitolia", "aetolia-acarnania": "aitolia", "argolis": "argolis", "argolida": "argolis",
    "arkadia": "arkadia", "arcadia": "arkadia", "arta": "arta", "athens a": "athen-a", "athens b": "athen-b",
    "athens b1": "athen-b1", "athens b2": "athen-b2", "athens b3": "athen-b3", "athens b1 north": "athen-b1",
    "athens b2 west": "athen-b2", "athens b3 south": "athen-b3", "north athens": "athen-b1", "west athens": "athen-b2",
    "south athens": "athen-b3", "athens b1 – north athens": "athen-b1", "athens b2 – west athens": "athen-b2", "athens b3 – south athens": "athen-b3", "kyklades": "kykladene", "attica": "attika", "rest of attica": "attika", "east attica": "attika-ost",
    "west attica": "attika-vest", "boeotia": "boiotia", "cephalonia": "kefalonia", "kefalonia": "kefalonia", "kephalonia": "kefalonia",
    "chalkidiki": "khalkidiki", "chania": "khania", "chios": "khios", "corfu": "korfu", "corinthia": "korinthia",
    "cyclades": "kykladene", "naxos": "kykladene", "dodecanese": "dodekanesos", "drama": "drama", "elis": "ilia", "ilia": "ilia",
    "euboea": "evia", "evros": "evros", "evrytania": "evrytania", "florina": "florina", "grevena": "grevena",
    "heraklion": "iraklio", "imathia": "imathia", "ioannina": "ioannina", "karditsa": "karditsa", "kastoria": "kastoria",
    "kavala": "kavala", "kilkis": "kilkis", "kozani": "kozani", "laconia": "lakonia", "larissa": "larisa", "lasithi": "lasithi",
    "lefkada": "lefkada", "lesbos": "lesvos", "lesvos": "lesvos", "lemnos": "lesvos", "magnesia": "magnesia",
    "messenia": "messinia", "pella": "pella", "phocis": "fokida", "phthiotis": "fthiotida", "pieria": "pieria",
    "piraeus a": "pireus-a", "piraeus b": "pireus-b", "preveza": "preveza", "rethymno": "rethymno", "rhodope": "rodopi",
    "samos": "samos", "serres": "serres", "thesprotia": "thesprotia", "thessaloniki a": "thess-a", "thessaloniki b": "thess-b",
    "trikala": "trikala", "xanthi": "xanthi", "zakynthos": "zakynthos",
}
# Kretser som var slått sammen før 2019 (Athen B, Resten av Attika): kode → (navn, delområdene i kartet)
SAMMENSLATT = {"athen-b": ("Athen B", ["athen-b1", "athen-b2", "athen-b3"]), "attika": ("Resten av Attika", ["attika-ost", "attika-vest"])}
EN_PARTI = {"ND": "ND", "EK-ND": "EK", "EDIK": "EK", "PASOK": "PASOK", "KINAL": "PASOK", "EA": "KKE", "KKE": "KKE",
            "EP": "EP", "KKE-ES": "SYN", "KKE-IN": "SYN", "SYRIZA": "SYN", "LAOS": "LAOS", "ANEL": "ANEL", "XA": "XA",
            "DIMAR": "DIMAR", "RIVER": "POTAMI", "LAE": "LAE", "EL": "EL", "MERA25": "MERA", "PE": "PE", "VICTORY": "NIKI",
            "SPARTANS": "SPART"}
FET = "'" * 3
KURSIV = "'" * 2


def _rens(c):
    c = fjern_maler(c, "efn")
    c = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", c)
    if re.search(r"(style|align|bgcolor|colspan|rowspan)\s*=", c) and "|" in c:
        c = c.split("|")[-1]
    c = c.replace(FET, "").replace(KURSIV, "")
    return re.sub(r"<[^>]+>|\(%\)", "", c).strip()


def kretsandeler(vid):
    """{kode: {gruppe: prosent}} fra tabellen over resultatene per valgkrets."""
    t = (RAW / f"wiki/en/{vid}.txt").read_text()
    m = re.search(r"\n=+\s*" + EN_SEKSJON[vid] + r"\s*=+", t)
    seg = t[m.end():].split("\n|}")[0]
    hode = "\n".join(x for x in seg.split("\n") if x.startswith("!"))
    hode = hode.split("\n")[0] if "rowspan" in hode else hode
    partier = [_rens(x) for x in re.split(r"!!|\|\||^!", hode, flags=re.M)]
    partier = [x for x in partier if x and x not in ("%", "±", "Constituency", "Region")]
    par = 'colspan="2"' in hode or "colspan=2" in hode
    if vid == "2012a":  # DISY er Demokratisk allianse (Bakogianni) i mai 2012
        partier = ["OTH" if x == "DISY" else x for x in partier]
    if vid == "2015b":  # DISY er Demokratisk samling (PASOK og DIMAR)
        partier = ["PASOK" if x == "DISY" else x for x in partier]
    grupper = [EN_PARTI.get(x.upper(), "OTH") for x in partier]
    ut = {}
    # Noen rader mangler skillelinjen |-, så hver linje med et navn i første celle starter en ny rad
    linjer = [x for x in seg.split("\n") if x.startswith("|") and not x.startswith(("|+", "|}", "|-"))]
    rader, rad = [], []
    for x in linjer:
        forste = _rens(re.split(r"\|\|", x[1:])[0])
        if re.match(r"[A-Z][a-z]", forste) and rad:
            rader.append(rad)
            rad = []
        rad.append(x)
    if rad:
        rader.append(rad)
    for r in rader:
        celler = [_rens(c) for c in re.split(r"\|\||\n\|", "\n".join(r)[1:])]
        if len(celler) < 3 or not re.match(r"[A-Z]", celler[0]):
            continue
        verdier = celler[1:][0::2] if par else celler[1:]
        kode = EN_KRETS.get(re.sub(r"\s+\(constituency\)$", "", celler[0]).lower())
        if not kode:
            raise ValueError(f"{vid}: ukjent valgkrets {celler[0]!r}")
        v = Counter()
        for g, x in zip(grupper, verdier[: len(grupper)]):
            x = x.replace(",", ".")
            if re.fullmatch(r"\d+(\.\d+)?", x):
                v[g] += float(x)
        assert 50 < sum(v.values()) <= 100.5, (vid, celler[0], dict(v), partier)
        v["OTH"] += max(0.0, 100 - sum(v.values()))
        ut[kode] = {k: round(x, 2) for k, x in v.items()}
    return ut


def kretsstorrelser():
    """Setene i hver valgkrets etter folketellingene 1991–2021 (tabellen «Μεταβολές εδρών» i kretsartiklene)."""
    t = (RAW / "wiki/krets/Καρδίτσας.txt").read_text()
    seg = t[t.index("Μεταβολές εδρών"):]
    seg = seg[seg.index("{|"):seg.index("\n|}")]
    ut = {}
    for r in seg.split("\n|-")[1:]:
        m = re.search(r"\[\[Εκλογική περιφέρεια ([^|\]]+)", r)
        if m and re.sub(r"\s+", " ", m.group(1)).strip() in KRETS:
            tall = [int(x) for x in re.findall(r"(?:\|\||\n\|)\s*(\d+)\s*(?=\|\||\n|$)", r)]
            ut[KRETS[re.sub(r"\s+", " ", m.group(1)).strip()][0]] = set(tall[-5:])
    return ut


def main():
    UT.mkdir(parents=True, exist_ok=True)
    elections = []
    for vid in VALG:
        lister, ugyldige, blanke, manntall = landsresultat(vid)
        brukt = Counter()
        rader = []
        for navn, v, s in lister:
            g = gruppe_en(navn)
            brukt[g] += 1
            nokkel = g if brukt[g] == 1 and g != "OTH" else f"{g}_{brukt[g]}"
            rader.append([nokkel, navn, g, v, s])
        rader.sort(key=lambda r: (-r[4], -r[3]))
        gyldige = sum(r[3] for r in rader)
        velgere = gyldige + ugyldige + blanke
        votes, seats = Counter(), Counter()
        for r in rader:
            votes[r[2]] += r[3]
            seats[r[2]] += r[4]
        assert sum(seats.values()) == 300, (vid, sum(seats.values()))
        aar = int(vid[:4])
        e = {"year": aar, "id": vid, "date": DATO[vid], "seatsTotal": 300, "electorate": manntall, "voters": velgere,
             "valid": gyldige, "turnout": round(velgere / manntall * 100, 2), "votes": dict(votes),
             "seats": {k: v for k, v in seats.items() if v}, "lists": rader}
        if vid[-1] in "ab":
            e["label"] = f"{aar} {MND[vid[-1]][str(aar)]}"
        elections.append(e)

    # Valgkretsene
    by_district, circles, omrader, dekning = {}, {}, {}, {}
    navn_ut = {kode: navn for kode, navn in KRETS.values()}
    storrelse = kretsstorrelser()
    for fil in sorted((RAW / "wiki/krets").glob("*.txt")):
        nokkel = re.sub(r"\s+", " ", fil.stem)
        if nokkel not in KRETS:
            continue
        kode, navn = KRETS[nokkel]
        for vid, partier in krets_resultater(fil).items():
            if vid not in VALG:
                continue
            # Summen av gyldige stemmer: medianen av stemmer/andel. Stemmetall som ikke passer med andelen
            # (skrivefeil i artikkelen), regnes om fra andelen.
            anslag = sorted(p[1] / p[2] * 100 for p in partier if p[2] > 0)
            total = round(anslag[len(anslag) // 2])
            v, s = Counter(), Counter()
            for pnavn, stemmer, andel, seter in partier:
                if abs(stemmer / total * 100 - andel) > 0.3:
                    stemmer = round(andel * total / 100)
                g = gruppe_el(pnavn)
                v[g] += stemmer
                s[g] += seter
            v["OTH"] += max(0, total - sum(v.values()))
            # Bare kretser der de fem største partiene fikk alle setene (ellers mangler seter, eller tallene er feil)
            if sum(s.values()) not in storrelse.get(kode, ()):
                continue
            by_district.setdefault(vid, {})[kode] = {"v": dict(v), "s": {k: n for k, n in s.items() if n}}
    # Bare valg der minst 30 av de 56–59 valgkretsene har fullstendige tall (1996–2019)
    for vid in list(by_district):
        if len(by_district[vid]) < 30:
            del by_district[vid]
    # Kartet: andelene per valgkrets fra engelsk Wikipedia. Områdene er kretsene fra 2019; de som var slått sammen, får d = den gamle kretsen.
    for vid in EN_SEKSJON:
        andeler = kretsandeler(vid)
        assert len(andeler) in (56, 59), (vid, len(andeler))
        omr = {}
        for kode, v in andeler.items():
            gnavn, deler = SAMMENSLATT.get(kode, (navn_ut.get(kode), [kode]))
            circles.setdefault(vid, {})[kode] = gnavn
            for d in deler:
                omr[d] = {"n": navn_ut[d], "d": kode, "v": v}
        assert len(omr) == 59, (vid, len(omr), sorted(set(navn_ut) - set(omr)))
        omrader[vid] = omr
    # Rader i de greske kretsartiklene som ikke stemmer med andelene i den engelske tabellen (mer enn 1 prosentpoeng),
    # er kopiert fra feil krets eller feil valg (f.eks. Ilia 2009), og tas ut.
    for vid, bd in by_district.items():
        for kode in list(bd):
            eng = omrader.get(vid, {}).get(kode)
            if not eng or eng["d"] != kode:
                continue
            T = sum(bd[kode]["v"].values())
            if any(abs(bd[kode]["v"].get(g, 0) / T * 100 - eng["v"][g]) > 1 for g in ("ND", "PASOK", "SYN", "KKE") if g in eng["v"] and g in bd[kode]["v"]):
                print("tar ut", vid, kode)
                del bd[kode]
        for k in bd:
            circles.setdefault(vid, {})[k] = navn_ut[k]
        dekning[vid] = {"kretser": len(bd), "seter": sum(sum(d["s"].values()) for d in bd.values())}
        assert dekning[vid]["seter"] <= 288, (vid, dekning[vid])

    data = {
        "parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in PARTIER.items()},
        "order": ORDER,
        "circles": circles,
        "coverage": dekning,
        "allCircles": {kode: navn for kode, navn in KRETS.values()},
        "elections": elections,
        "byDistrict": by_district,
    }
    (UT / "hellas.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (UT / "omrader.json").write_text(json.dumps(omrader, ensure_ascii=False, separators=(",", ":")))

    # Kartkoblingen: LAU-kode → valgkrets (leses av scripts/kart/bygg_lau_omrader_kart.mjs hellas)
    lau = json.loads((RAW / "kart/lau_2024.json").read_text())
    kobling = {}
    for g in next(iter(lau["objects"].values()))["geometries"]:
        p = g["properties"]
        kobling[p["GISCO_ID"][3:]] = lau_krets(p["GISCO_ID"], p["LAU_NAME"])
    assert all(kobling.values()), [k for k, v in kobling.items() if not v][:5]
    assert set(kobling.values()) == {k for k, _ in KRETS.values()}, set(k for k, _ in KRETS.values()) ^ set(kobling.values())
    (RAW / "kart/lau_krets.json").write_text(json.dumps(kobling, separators=(",", ":")))

    for e in elections:
        d = dekning.get(e["id"])
        print(e["id"], e.get("label", ""), f"{e['turnout']:.1f} %", len(e["lists"]), "lister",
              " ".join(f"{k}:{v}" for k, v in sorted(e["seats"].items(), key=lambda x: -x[1])),
              f"| kretser {d['kretser']}, {d['seter']} seter" if d else "")


if __name__ == "__main__":
    main()
