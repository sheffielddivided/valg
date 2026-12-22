"""Bygger land/colombia/data/{colombia,omrader,president}.json.

- Representantenes hus 2002–2026 per departement: Registradurías resultatfiler (utdraget i data/colombia/raw/uttrekk, se trekk_ut.py), og
  spansk Wikipedia etter E-26-protokollene for setene i 2018 og for hele 2022 og 2026 (les_wiki.py). Bare de territoriale setene er med.
- Presidentvalgene 1914–2026: engelsk og spansk Wikipedia (landstall, og departementstall fra 1970) og Registradurías filer fra 2002.
- V-Dems indekser fra Our World in Data.
Kjør: python3 scripts/colombia/bygg_data.py
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROT / "scripts/colombia"), str(ROT / "scripts"), str(ROT / "scripts/argentina")]
from byggefelles import bygg_vdem, maler, skriv, slug, stemmer, tall, valgpost
from les_wiki import les
from wikitabell import tabeller, tekst

RAW = ROT / "data/colombia/raw"
UT = ROT / "land/colombia/data"
hent = lambda n: json.loads((RAW / f"uttrekk/{n}.json").read_text())

DEP = {1: "Antioquia", 3: "Atlántico", 5: "Bolívar", 7: "Boyacá", 9: "Caldas", 11: "Cauca", 12: "Cesar", 13: "Córdoba", 15: "Cundinamarca", 16: "Bogotá", 17: "Chocó", 19: "Huila", 21: "Magdalena", 23: "Nariño", 24: "Risaralda",
       25: "Norte de Santander", 26: "Quindío", 27: "Santander", 28: "Sucre", 29: "Tolima", 31: "Valle del Cauca", 40: "Arauca", 44: "Caquetá", 46: "Casanare", 48: "La Guajira", 50: "Guainía", 52: "Meta", 54: "Guaviare", 56: "San Andrés",
       60: "Amazonas", 64: "Putumayo", 68: "Vaupés", 72: "Vichada", 88: "Utlandet"}
KORT = {"valle": 31, "norte-de-san": 25, "consulados": 88, "bogota-d-c": 16, "bogota-dc": 16, "exterior": 88}


def dep(n):
    """Departementets nummer i Registradurías koder. Tar imot både nummer og navn."""
    if str(n).isdigit():
        return int(n)
    s = slug(n)
    if s in KORT or s.startswith("san-andres"):
        return KORT.get(s, 56)
    return next(i for i, m in DEP.items() if slug(m) == s)


# ---------- Representantenes hus ----------
GRUPPER = {
    "VEN": ("Venstre (Polo, Decencia, Pacto Histórico)", "Venstre", "#8e3b8f"),
    "VERDE": ("De grønne og sentrum (Alianza Verde m.fl.)", "Grønne", "#4f9d5d"),
    "PLC": ("Det liberale partiet", "Liberale", "#d0342c"),
    "KRI": ("MIRA og kristne partier", "MIRA m.fl.", "#4aa3b8"),
    "CR": ("Cambio Radical", "CR", "#e0679a"),
    "U": ("Partido de la U", "La U", "#e58a2b"),
    "PIN": ("Convergencia Ciudadana, PIN og Opción Ciudadana", "PIN/OC", "#8a7a3d"),
    "PC": ("Det konservative partiet", "Konservative", "#2f5fae"),
    "CD": ("Centro Democrático", "CD", "#1c2f57"),
    "OTH": ("Koalisjoner på tvers, regionale lister og andre", "Andre", "#a8a39a"),
}
# (mønster på navnet som slug, gruppe, navn). Første treff gjelder. Lister med partier fra flere grupper går til OTH.
LISTER = [
    (r"^pacto-historico-y-alianza-verde|^pacto-historico-alianza-verde|^pacto-verde", "VEN", "Pacto Histórico og Alianza Verde"), (r"pacto-por-risaralda|^esperanza-choco|^frente-amplio-unitario", "VEN", None),
    (r"pacto-historico", "VEN", "Pacto Histórico"), (r"decencia", "VEN", "Lista de la Decencia"), (r"^alternativos|alianza-verde-polo", "VEN", "Alianza Verde og Polo Democrático"), (r"polo-democratico", "VEN", "Polo Democrático Alternativo"),
    (r"colombia-humana", "VEN", "Colombia Humana"), (r"^coalicion-fuerza-ciudadana|^fuerza-ciudadana", "VEN", "Fuerza Ciudadana"), (r"fuerza-alternativa-rev|^comunes$", "VEN", "FARC/Comunes"), (r"union-patriotica", "VEN", "Unión Patriótica"),
    (r"frente-social-y-politico", "VEN", "Frente Social y Político"), (r"via-alterna", "VEN", "Vía Alterna"), (r"moir", "VEN", "MOIR"), (r"m-19", "VEN", "Alianza Democrática M-19"), (r"unidad-democratica", "VEN", "Unidad Democrática"),
    (r"^mov-alternativa-democratica", "VEN", "Alternativa Democrática"), (r"alternativa-santandereana", "OTH", "Alternativa Santandereana"),
    (r"^(partido-)?(alianza-)?verde$|^partido-alianza-verde$", "VERDE", "Alianza Verde"), (r"verde-oxigeno|^partido-oxigeno", "VERDE", "Oxígeno"), (r"opcion-centro", "VERDE", "Opción Centro"), (r"centro-esperanza", "VERDE", "Centro Esperanza"), (r"coalicion-colombia$", "VERDE", "Coalición Colombia"),
    (r"visionarios", "VERDE", "Visionarios con Antanas Mockus"), (r"alianza-verde-en-marcha|verde-en-marcha", "VERDE", "Alianza Verde og En Marcha"),
    (r"^partido-liberal(-colombiano)?$", "PLC", "Det liberale partiet"),
    (r"^(partido-politico-|movimiento-)?mira$|absoluta-mira|abs-mira", "KRI", "MIRA"), (r"^(coalicion-)?mira-colombia-justa-libres$", "KRI", "MIRA og Colombia Justa Libres"), (r"^(g-s-c-)?colombia-justa-libres$", "KRI", "Colombia Justa Libres"),
    (r"comp-civ-cristiano|^c4$", "KRI", "C4 (kristent)"), (r"nacional-cristiano", "KRI", "Partido Nacional Cristiano"), (r"union-cristiana", "KRI", "Unión Cristiana"), (r"partido-cristiano", "KRI", "PACTO (kristent)"),
    (r"^(partido-|mov-)?cambio-radical$", "CR", "Cambio Radical"),
    (r"^partido-(social-de-unidad-nacional|de-la-u$|de-la-union-por-la-gente$)", "U", "Partido de la U"),
    (r"converg?encia-ciudadana|convergencia-ciud", "PIN", "Convergencia Ciudadana"), (r"integracion-nacional", "PIN", "PIN"), (r"opcion-ciudadana", "PIN", "Opción Ciudadana"),
    (r"^partido-conservador(-colombiano)?$", "PC", "Det konservative partiet"),
    (r"^(partido-)?centro-democratico(-mano.*)?$", "CD", "Centro Democrático"),
    (r"converg-popular", "OTH", "Convergencia Popular Cívica"), (r"moral$", "OTH", "Moral"), (r"^coalicion$", "OTH", "Koalisjonslister"), (r"alas-equipo|^partido-alas|equipo-colombia", "OTH", "Alas Equipo Colombia"), (r"apertura-liberal", "OTH", "Apertura Liberal"), (r"popular-unido", "OTH", "Popular Unido"),
    (r"colombia-democratica", "OTH", "Colombia Democrática"), (r"salvacion-nacional$", "OTH", "Salvación Nacional"), (r"^(movimiento|mov)-nacional$", "OTH", "Movimiento Nacional"), (r"alianza-social-ind|alianza-soc-ind|^asi$", "OTH", "Alianza Social Indígena/Independiente (ASI)"), (r"indigena-y-social", "OTH", "MAIS"),
    (r"autor.*ind", "OTH", "AICO"), (r"^\d+$", "OTH", "Liste uten navn i kilden"),
]
STORE = {"Asi": "ASI", "Mais": "MAIS", "Opl": "OPL", "Ii": "II", "De": "de", "La": "la", "Y": "y", "Por": "por", "Con": "con", "El": "el", "Al": "al", "Los": "los", "Del": "del"}


def liste(navn):
    """(nøkkel, visningsnavn, gruppe) for et listenavn slik det står i kilden."""
    navn = re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f]", "", navn)).strip().replace("Átl", "Atl")
    s = slug(navn.replace("&thinsp;", " "))
    # Et stort parti sammen med bare småpartier regnes til det store. To av de store sammen er en koalisjon på tvers.
    m = [k for mm, k in (("centro-democratico", "CD"), ("cambio-radical", "CR"), ("partido-de-la-u", "U"), ("partido-conservador", "PC"), ("partido-liberal|coalicion-liberal", "PLC")) if re.search(mm, s)]
    if len(m) == 1 and re.search(r"(mira|libres|asi|nacional|renaciente|liberalismo|marcha|ecologista-colombiano|gobernantes|ada|oxigeno)$", s) and re.match(r"(coalicion-)?(partido|cambio|centro|liberal)", s):
        return slug(navn)[:60], navn, m[0]
    for m, g, n in LISTER:
        if re.search(m, s):
            if n:
                return slug(n), n, g
            break
    else:
        g = "OTH"
    if (navn.isupper() or navn.startswith(("MOV", "PAR"))) and not re.search(r"\(|^\w+(-\w+)+$", navn):
        navn = re.sub(r"^(MOV\.? ?|PAR\. ?|MOVIMIENTO |PARTIDO )(POLITICO |POL\. ?|DE (?=[A-Z]))?", "", navn).replace('"', "").title()
        navn = " ".join(STORE.get(o, o) if i else o for i, o in enumerate(navn.split()))
    return slug(navn)[:40], navn, g


# Dato, registrerte velgere og stemmeseddel avgitt i kongressvalget i hele landet, også i de særskilte kretsene (Registraduría).
LAND = {2002: ("2002-03-10", 23998685, 10297405), 2006: ("2006-03-12", 26595171, 10955853), 2010: ("2010-03-14", 29861699, 13209389), 2014: ("2014-03-09", 32803324, 14310367), 2018: ("2018-03-11", 36493318, 17872988),
        2022: ("2022-03-13", 38819901, 18636732), 2026: ("2026-03-08", 41287084, 20900614)}


def krets_uttrekk(y):
    """{dep: {v, s, p?, blank, ugyldig, el}}. I 2002 er v summert til parti, og p har stemmene til hver enkelt liste."""
    k = hent(f"k{y}")
    for d, q in k["departementer"].items():
        ut = {"v": defaultdict(int), "s": defaultdict(int), "p": defaultdict(list), "blank": q["blank"], "ugyldig": q["ugyldig"] + q["umerket"], "el": q["el"]}
        for nr, v in q["v"].items():
            l = liste(k["partier"].get(str(k["navn"][d][nr][1]), "0") if y == 2002 else k["navn"].get(nr, nr))
            ut["v"][l] += v
            if q["s"].get(nr):
                ut["s"][l] += q["s"][nr]
            if y == 2002:
                ut["p"][l].append(v)
        yield dep(d), ut


def krets(y):
    if y >= 2022:
        el = {int(d): q["el"] for d, q in hent("k2026")["departementer"].items()} if y == 2026 else {}
        for d, q in les(y).items():
            ut = {"v": defaultdict(int), "s": defaultdict(int), "blank": q["blank"], "ugyldig": q["ugyldig"] + q["umerket"], "el": el.get(dep(d))}
            for n, v, s in q["lister"]:
                if y == 2022 and slug(n) == "comunes":
                    s = 0  # det faste setet partiet hadde etter fredsavtalen, utenom fordelingen i departementet
                ut["v"][liste(n)] += v
                if s:
                    ut["s"][liste(n)] += s
            yield dep(d), ut
        return
    wiki = {dep(d): q for d, q in les(2018).items()} if y == 2018 else {}
    for d, ut in krets_uttrekk(y):
        if y == 2018:  # setene og de blanke fra Wikipedia; Registradurías fil slår blanke, ugyldige og umerkede sammen
            w = wiki[d]
            for n, _, s in w["lister"]:
                if s:
                    l = liste(n)
                    assert l in ut["v"], (d, l, list(ut["v"]))
                    ut["s"][l] += s
            ut["ugyldig"] = max(0, ut["ugyldig"] - w["blank"])
            ut["blank"] = w["blank"]
            ut["el"] = None
        yield d, ut


# Feil i Registradurías databaser: 2014-filen mangler setene til MIRA (18 seter i Bogotá, 13 i Valle, 2 for utlandet), og 2006-filen har
# et åttende sete i Santander, som valgte sju. Setene er satt til det mandatregelen gir av stemmene.
RETT = {(2014, 16): {"mira": 1}, (2014, 31): {"mira": 1}, (2014, 88): {"mira": 1}, (2006, 27): {"opcion-centro": 0}}


def bygg_kammer():
    valg, bd, omr, navn = [], {}, {}, {}
    for y, (dato, manntall, avgitte) in LAND.items():
        st, se, info, kr, om, blank = defaultdict(int), defaultdict(int), {}, {}, {}, 0
        for d, q in sorted(krets(y)):
            for l, s in RETT.get((y, d), {}).items():
                q["s"][next(k for k in q["v"] if k[0] == l)] = s
            i, g = str(d), defaultdict(int)
            for l, v in q["v"].items():
                info[l[0]] = l[1:]
                st[l[0]] += v
                se[l[0]] += q["s"].get(l, 0)
                g[l[2]] += v
            avg = sum(q["v"].values()) + q["blank"] + q["ugyldig"]
            blank += q["blank"] + q["ugyldig"]
            kr[i] = {"v": {l[0]: v for l, v in q["v"].items() if v}, "s": {l[0]: s for l, s in q["s"].items() if s}, "wb": q["blank"], "b": q["blank"] + q["ugyldig"], "vo": avg}
            om[i] = {"n": DEP[d], "d": i, "v": {k: v for k, v in g.items() if v}}
            if q["el"]:
                kr[i]["el"] = q["el"]
                om[i] |= {"el": q["el"], "vo": avg}
            if y == 2002:
                kr[i]["p"] = {l[0]: sorted((v for v in vs if v), reverse=True) for l, vs in q["p"].items() if len(vs) > 1}
        lister = [[k, *info[k], st[k], se[k]] for k in sorted(st, key=lambda n: -st[n]) if st[k]]
        votes, seats = defaultdict(int), defaultdict(int)
        for _, _, g, v, s in lister:
            votes[g] += v
            seats[g] += s
        e = {"year": y, "id": str(y), "date": dato, "seatsTotal": sum(se.values()), "electorate": manntall, "voters": avgitte, "blank": blank, "valid": sum(st.values()), "turnout": round(avgitte / manntall * 100, 2),
             "votes": dict(votes), "seats": {k: n for k, n in seats.items() if n}, "lists": lister}
        valg.append(e)
        bd[str(y)], omr[str(y)] = kr, om
        navn[str(y)] = {k: o["n"] for k, o in om.items()}
    return valg, bd, omr, navn


# ---------- presidentvalgene ----------
PPARTI = {
    "KOM": ("Kommunistene og ytre venstre", "#9e2a2b"), "VEN": ("Venstresiden (AD M-19, Polo, Pacto Histórico)", "#8e3b8f"), "VERDE": ("De grønne og sentrum", "#4f9d5d"), "PLC": ("Det liberale partiet", "#d0342c"), "ANAPO": ("ANAPO", "#c9a227"),
    "CR": ("Cambio Radical", "#e0679a"), "U": ("Partido de la U", "#e58a2b"), "PC": ("Det konservative partiet", "#2f5fae"), "URI": ("Uribe og Centro Democrático", "#1c2f57"), "DDP": ("Høyreuavhengige (De la Espriella, Hernández)", "#7a4a2b"),
    "UAV": ("Uavhengige", "#7d8a8a"), "OTH": ("Andre", "#a8a39a"),
}
A = lambda n, p, l, m=None: (n, p, l, m)
# id: (dato, [(navn, parti, etikett, navn i tabellene)] i rekkefølgen kandidatene har i den engelske malen)
VALG = {
    1914: ("1914-02-08", [A("Concha", "PC", "Konservativ"), A("Esguerra", "PLC", "Republikaner/liberal")]),
    1918: ("1918-02-10", [A("Suárez", "PC", "Konservativ"), A("Valencia", "PC", "Konservativ utbryter"), A("Lombana", "UAV", "Uavhengig")]),
    1922: ("1922-02-12", [A("Ospina", "PC", "Konservativ"), A("Herrera", "PLC", "Liberal")]),
    1926: ("1926-02-14", [A("Abadía", "PC", "Konservativ, uten motkandidat")]),
    1930: ("1930-02-09", [A("Olaya Herrera", "PLC", "Liberal"), A("Valencia", "PC", "Konservativ"), A("Vásquez Cobo", "PC", "Konservativ")]),
    1934: ("1934-02-11", [A("López Pumarejo", "PLC", "Liberal"), A("Timoté", "KOM", "Kommunist")]),
    1938: ("1938-05-01", [A("Santos Montejo", "PLC", "Liberal, uten motkandidat")]),
    1942: ("1942-05-03", [A("López Pumarejo", "PLC", "Liberal"), A("Arango", "PLC", "Liberal utbryter")]),
    1946: ("1946-05-05", [A("Ospina Pérez", "PC", "Konservativ"), A("Turbay", "PLC", "Liberal"), A("Gaitán", "PLC", "Liberal utbryter")]),
    1949: ("1949-11-27", [A("Gómez", "PC", "Konservativ, uten motkandidat")]),
    1958: ("1958-05-04", [A("Lleras Camargo", "PLC", "Nasjonal front"), A("Leyva", "PC", "Konservativ utbryter")]),
    1962: ("1962-05-06", [A("L. Valencia", "PC", "Nasjonal front"), None, A("Leyva", "PC", "Konservativ utbryter")]),
    1966: ("1966-05-01", [A("Lleras Restrepo", "PLC", "Nasjonal front"), A("Jaramillo", "ANAPO", "ANAPO")]),
    1970: ("1970-04-19", [A("M. Pastrana", "PC", "Nasjonal front", "Misael"), A("Rojas Pinilla", "ANAPO", "ANAPO", "Rojas"), A("Betancur", "PC", "Konservativ utbryter", "Betancur"), A("Sourdis", "PC", "Konservativ utbryter", "Sourdis")]),
    1974: ("1974-04-21", [A("López Michelsen", "PLC", "Liberal", "López"), A("Á. Gómez", "PC", "Konservativ", "Gómez"), A("M.E. Rojas", "ANAPO", "ANAPO", "Rojas"), A("Echeverri", "KOM", "UNO")]),
    1978: ("1978-06-04", [A("Turbay Ayala", "PLC", "Liberal", "Turbay"), A("Betancur", "PC", "Konservativ", "Betancur")]),
    1982: ("1982-05-30", [A("Betancur", "PC", "Konservativ", "Betancur"), A("López Michelsen", "PLC", "Liberal", "López"), A("Galán", "PLC", "Nuevo Liberalismo", "Galán"), A("Molina", "VEN", "Frente Democrático")]),
    1986: ("1986-05-25", [A("Barco", "PLC", "Liberal", "Barco"), A("Á. Gómez", "PC", "Konservativ", "Gómez"), A("Pardo Leal", "KOM", "Unión Patriótica", "Pardo")]),
    1990: ("1990-05-27", [A("Gaviria", "PLC", "Liberal", "Gaviria"), A("Á. Gómez", "OTH", "Salvación Nacional", "Gómez"), A("Navarro Wolff", "VEN", "AD M-19", "Navarro"), A("Lloreda", "PC", "Konservativ", "Lloreda")]),
    1994: ("1994-05-29", [A("Samper", "PLC", "Liberal", "Samper"), A("A. Pastrana", "PC", "Konservativ", "Pastrana"), A("Navarro Wolff", "VEN", "Compromiso Colombia", "Navarro")]),
    1998: ("1998-05-31", [A("Serpa", "PLC", "Liberal", "Serpa"), A("A. Pastrana", "PC", "Gran Alianza por el Cambio", "Pastrana"), A("Sanín", "UAV", "Sí Colombia", "Sanín"), A("Bedoya", "OTH", "Fuerza Colombia")]),
    2002: ("2002-05-26", [A("Uribe", "URI", "Primero Colombia", "Uribe Velez"), A("Serpa", "PLC", "Liberal", "Serpa"), A("Garzón", "VEN", "Polo Democrático", "Garz"), A("Sanín", "UAV", "Sí Colombia", "San[ií]n")]),
    2006: ("2006-05-28", [A("Uribe", "URI", "Primero Colombia", "Uribe Velez"), A("Gaviria Díaz", "VEN", "Polo Democrático", "Gaviria"), A("Serpa", "PLC", "Liberal", "Serpa"), A("Mockus", "VERDE", "ASI", "Mockus")]),
    2010: ("2010-05-30", [A("Santos", "U", "Partido de la U", "Santos"), A("Mockus", "VERDE", "Partido Verde", "Mockus"), A("Vargas Lleras", "CR", "Cambio Radical", "Vargas"), A("Petro", "VEN", "Polo Democrático", "Petro"), A("Sanín", "PC", "Konservativ", "San[ií]n"), A("Pardo", "PLC", "Liberal", "Pardo")]),
    2014: ("2014-05-25", [A("Zuluaga", "URI", "Centro Democrático", "Zuluaga"), A("Santos", "U", "Unidad Nacional", "Santos"), A("M.L. Ramírez", "PC", "Konservativ", "Ram[ií]rez"), A("López", "VEN", "Polo Democrático", "L[oó]pez"), A("Peñalosa", "VERDE", "Alianza Verde", "Pe.alosa")]),
    2018: ("2018-05-27", [A("Duque", "URI", "Centro Democrático", "Duque"), A("Petro", "VEN", "Colombia Humana", "Petro"), A("Fajardo", "VERDE", "Coalición Colombia", "Fajardo"), A("Vargas Lleras", "CR", "Mejor Vargas Lleras", "Vargas"), A("De la Calle", "PLC", "Liberal", "Calle")]),
    2022: ("2022-05-29", [A("Petro", "VEN", "Pacto Histórico", "Petro"), A("R. Hernández", "DDP", "Liga (LIGA)", "Hern[aá]ndez"), A("F. Gutiérrez", "OTH", "Equipo por Colombia", "Guti[eé]rrez"), A("Fajardo", "VERDE", "Centro Esperanza", "Fajardo")]),
    2026: ("2026-05-31", [A("De la Espriella", "DDP", "Defensores de la Patria", "Espriella"), A("Cepeda", "VEN", "Pacto Histórico", "Cepeda"), A("P. Valencia", "URI", "Centro Democrático", "Valencia"), A("Fajardo", "VERDE", "Dignidad y Compromiso", "Fajardo")]),
}
DELTAKELSE = {1970: 52.5, 1974: 58.1}  # fra infoboksene; manntallet er ikke oppgitt


def wiki_tabeller(y):
    """Departementstabellene per runde, {dep: {kandidat: stemmer}}, fra spansk Wikipedia (1970–1998)."""
    ut = []
    for tab in tabeller((RAW / f"wiki/es/p{y}.txt").read_text()):
        r = [[tekst(c[2]) for c in q["celler"]] for q in tab]
        if r[0][0] != "Departamento" or not any(x[0] == "Boyacá" for x in r):
            continue
        runde = {}
        for x in r[2:]:
            if x[0].startswith(("Depart", "Fuente", "Total")):
                continue
            runde[dep(x[0])] = {navn: int(re.sub(r"\D", "", x[i]) or 0) for i, navn in enumerate(r[0]) if i % 2 and i < len(x)}
        ut.append(runde)
    return ut


def bygg_president():
    ut = []
    for y, (dato, kand) in VALG.items():
        kl = [c for c in kand if c]
        treff = lambda navn: next((slug(c[0]) for c in kl if c[3] and re.search(c[3], navn, re.I)), None)
        rader = []
        if y >= 2002:
            u = hent(f"p{y}")
            u = u["runder"] if isinstance(u, dict) else u
            for runde in u:
                rader.append({dep(d): q for d, q in runde.items()})
        elif y >= 1970:
            rader = wiki_tabeller(y)
        prov, andre = [], []
        for runde in rader:
            p, meta = {}, defaultdict(int)
            for d, q in runde.items():
                o = p[str(d)] = defaultdict(int)
                for navn, n in q.items():
                    if navn in ("blank", "ugyldig", "umerket") or "blanco" in navn.lower():
                        meta["blank" if navn[:2] in ("bl", "Vo", "PR") else "ugyldig"] += n
                    elif n:
                        o[treff(navn) or "andre"] += n
                        meta[treff(navn) or "andre"] += n
            prov.append({d: dict(o) for d, o in p.items() if o})
            andre.append(meta)
        if y >= 2002:
            s, s2 = andre[0], andre[1] if len(andre) > 1 else {}
            f = next((m for m in maler(RAW / f"wiki/en/p{y}.txt") if m.get("electorate")), {})
            g, u, m = sum(n for k, n in s.items() if k not in ("blank", "ugyldig")), s["blank"] + s["ugyldig"], tall(f.get("electorate")) or 36783940
            g2, u2, m2 = sum(n for k, n in s2.items() if k not in ("blank", "ugyldig")), s2.get("blank", 0) + s2.get("ugyldig", 0), tall(f.get("electorate2")) or m
        elif y in DELTAKELSE:  # tallene står bare i den spanske artikkelen
            t = (RAW / f"wiki/es/p{y}.txt").read_text()
            rad = [(tekst(a), tall(b)) for a, b in re.findall(r"^\|\s*(?:colspan=2\|)?([^\n]*?)\|\|(?:[^\n]*?\|\|)?\s*align=\"right\"\s*\|([^\n]*)$", t, re.M)]
            s = {slug(c[0]): next(b for a, b in rad if re.search(c[3] or c[0], a)) for c in kl}
            g = sum(b for a, b in rad if not re.search("Voto|Total", a))
            u, m, s2, g2 = sum(b for a, b in rad if re.match(r"Votos (en blanco|nulos)", a)), 0, {}, 0
        else:
            f = next(m for m in maler(RAW / f"wiki/en/p{y}.txt") if stemmer(m))
            v, v2 = stemmer(f), stemmer(f, "_2")
            s = {slug(c[0]): v[i] for i, c in enumerate(kand, 1) if c}
            s2 = {slug(c[0]): v2[i] for i, c in enumerate(kand, 1) if c and i in v2}
            g, u, m = sum(v.values()), tall(f.get("invalid")) + tall(f.get("blank")), tall(f.get("electorate"))
            g2, u2, m2 = sum(v2.values()), tall(f.get("invalid2")) + tall(f.get("blank2")), tall(f.get("electorate2")) or m
        cands = [{"k": slug(n), "n": n, "p": p, "l": l, "v": s[slug(n)], **({"v2": s2[slug(n)]} if s2.get(slug(n)) else {})} for n, p, l, _ in kl]
        e = valgpost(str(y), dato, cands, g, u, m or 1, (g2, u2, m2) if s2 else None)
        if not m:  # manntallet er ikke kjent før 1930 og i 1970 og 1974
            e["electorate"], e["turnout"] = None, DELTAKELSE.get(y)
        if prov and prov[0]:
            e["prov"] = prov[0]
            if len(prov) > 1:
                e["prov2"] = prov[1]
        ut.append(e)
    return ut


if __name__ == "__main__":
    valg, bd, omr, navn = bygg_kammer()
    skriv(UT, "colombia.json", {"parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in GRUPPER.items()}, "order": list(GRUPPER), "circles": navn, "elections": valg, "byDistrict": bd})
    skriv(UT, "omrader.json", omr)
    pres = bygg_president()
    blank = [{"id": f"p{e['id']}", "t": "president", "date": e["date"], "b": round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 2)} for e in pres if e["invalid"]] + [
        {"id": f"d{e['id']}", "t": "deputert", "date": e["date"], "b": round(e["blank"] / (e["valid"] + e["blank"]) * 100, 2)} for e in valg]
    skriv(UT, "president.json", {"parties": {k: {"name": n, "color": c} for k, (n, c) in PPARTI.items()}, "prov": {str(k): n for k, n in DEP.items()}, "elections": pres,
                                 "blank": sorted(blank, key=lambda q: (q["date"], q["id"])), "vdem": bygg_vdem(RAW, 1832)})
    for e in pres:
        print(e["id"], e["turnout"], round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 1), [(c["n"], round(c["v"] / e["valid"] * 100, 1), c.get("v2")) for c in e["cands"]], e["other"], len(e["prov"]),
              [round(sum(p.get(c["k"], 0) for p in e["prov"].values()) / c["v"], 3) for c in e["cands"]] if e["prov"] else "", [round(sum(p.get(c["k"], 0) for p in e["prov2"].values()) / c["v2"], 3) for c in e["cands"] if c.get("v2")] if e.get("prov2") else "")
    for e in valg:
        print(e["id"], e["seatsTotal"], e["valid"], e["turnout"], round(e["blank"] / (e["blank"] + e["valid"]) * 100, 1), e["seats"], {k: round(v / e["valid"] * 100, 1) for k, v in e["votes"].items()}, len(e["lists"]))
        if "-v" in sys.argv:
            print("   ", [(l[1], l[3], l[4]) for l in e["lists"] if l[2] == "OTH"][:45])
