"""Bygger land/argentina/data/{argentina,omrader,president}.json av wikiteksten fra hent_data.py.

- Deputertkammeret 1983–2025: listene i hver provins fra spanske Wikipedia (stemmer, seter, manntall, deltakelse).
- Presidentvalgene 1916–2023: landsresultat fra engelske Wikipedia, provinsene fra spanske.
- V-Dems indeks for valgdemokrati fra Our World in Data.
Kjør: python3 scripts/argentina/bygg_data.py
"""
import csv
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from wikitabell import _balansert, _del, lenke, tabeller, tekst  # noqa: E402

ROT = Path(__file__).resolve().parents[2]
RAW = ROT / "data/argentina/raw"
UT = ROT / "land/argentina/data"

# Provinsene med INDEC-kodene, som også er id i kartet.
PROV = {"02": "Buenos Aires by", "06": "Buenos Aires-provinsen", "10": "Catamarca", "14": "Córdoba", "18": "Corrientes", "22": "Chaco",
        "26": "Chubut", "30": "Entre Ríos", "34": "Formosa", "38": "Jujuy", "42": "La Pampa", "46": "La Rioja", "50": "Mendoza",
        "54": "Misiones", "58": "Neuquén", "62": "Río Negro", "66": "Salta", "70": "San Juan", "74": "San Luis", "78": "Santa Cruz",
        "82": "Santa Fe", "86": "Santiago del Estero", "90": "Tucumán", "94": "Tierra del Fuego"}
ALIAS = {"capital federal": "02", "ciudad de buenos aires": "02", "ciudad autonoma de buenos aires": "02", "buenos aires": "06",
         "pampa": "42", "rioja": "46", "presidente peron": "22", "eva peron": "42"}


def ascii_(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()


def prov(navn):
    n = re.sub(r"^(provincia (de la |de |del )?|territorio nacional de (la )?|gobernacion de )", "", ascii_(navn)).strip()
    if n in ALIAS:
        return ALIAS[n]
    if n.startswith("tierra del fuego"):
        return "94"
    return next((k for k, v in PROV.items() if ascii_(v) == n), None)


# ---------- partigrupper ----------
PARTIER = {
    "VEN": ("Venstresiden (trotskister og kommunister)", "Venstre", "#b3261e"),
    "SEN": ("Sentrum-venstre (PI, sosialister, FREPASO, ARI, CC, FAP)", "Sentrum-v.", "#d678a8"),
    "PJ": ("Peronistene (PJ, FPV, Frente de Todos, Fuerza Patria)", "Peronistene", "#3f8fd6"),
    "PJD": ("Dissidentperonister og avskallinger", "Diss. peron.", "#1d4e89"),
    "ALI": ("Alianza (UCR og FREPASO, 1997–2001)", "Alianza", "#8e3b62"),
    "UCR": ("De radikale (UCR) med allierte", "UCR", "#dd5144"),
    "PROV": ("Provinspartier og guvernørlister", "Provins", "#5a9a68"),
    "PRO": ("PRO, Cambiemos og Juntos por el Cambio", "PRO/JxC", "#dfb000"),
    "HOY": ("Øvrig høyreside (UCeDé, Acción por la República, MODIN)", "Høyre", "#8a94a6"),
    "LLA": ("La Libertad Avanza", "LLA", "#6c4c99"),
    "OTH": ("Andre", "Andre", "#a7a7a0"),
}
ORDEN = list(PARTIER)
# (gruppe, regulært uttrykk mot «navn | lenke | farge» uten aksenter, første år, siste år). Første treff gjelder.
REGLER = [
    ("LLA", r"libertad avanza|ahora patria", 2021, 2025),
    ("HOY", r"avanza libertad", 2021, 2021),
    ("PROV", r"#ff682c|provincias unidas|chubut somos todos|#2ab665", 2015, 2025),
    ("PJD", r"^frente de la esperanza \(fe\)", 1993, 1993),
    ("PRO", r"cambiemos|juntos por el cambio|propuesta republicana|union[ -]pro\b|cambia mendoza|cambia jujuy|compromiso para el cambio|gold|#ffd700", 2003, 2025),
    ("PRO", r"^(vamos juntos|unidos por san luis|juntos por|eco \+|encuentro por corrientes|frente amplio formoseno|union para vivir mejor|frente civico y social|chaco cambia|cambia neuquen)", 2015, 2023),
    ("PJ", r"^todos por entre rios|^frente chaco merece mas|^frente para la victoria - partido renovador", 1983, 2025),
    ("PROV", r"movimiento popular (neuquino|fueguino|jujeno|catamarqueno$)|renovador de salta|bloquista|autonomista|liberal de corrientes|cruzada renovadora|"
             r"accion chaquena|movimiento federalista pampeano|partido nuevo|frente renovador de la concordia|concordia social|frente renovador \| \| |"
             r"frente civico (por santiago|para la victoria \| frente civico por santiago)|juntos somos rio negro|provincial rionegrino|defensa provincial|accion provinciana|"
             r"identidad saltena|produccion y trabajo|por san juan|neuquinidad|energia para renovar|accion chubutense|partido democrata (de mendoza|\()|partido democrata \(mendoza|movimiento popular unido|"
             r"desarrollo y justicia|frente movimiento vida|todos a vivir mejor|corriente renovadora", 1983, 2025),
    ("ALI", r"alianza para el trabajo|alianza por el trabajo|#dc0143|#dc\b|^alianza (para el|saltena|opositora|santafesina|2001|grande|por )", 1997, 2001),
    ("VEN", r"frente de izquierda|izquierda unida|partido obrero|movimiento al socialismo|movimiento socialista de los|frente amplio de liberacion|frente del pueblo|partido comunista|autodeterminacion y libertad|"
            r"socialista de los trabajadores|izquierda|luta|trabajadores por el socialismo", 1983, 2025),
    ("UCR", r"^(frente civico y social|frente de todos \| union|frente amplio formoseno|encuentro por corrientes|frente jujeno|frente pampeano|union para vivir mejor|lema riojano|frente social entre rios)", 1991, 2013),
    ("PJD", r"union por cordoba|hacemos por|frente renovador \| frente renovador|frente justicia, union|una nueva alternativa|consenso federal|compromiso federal|1pais|cumplir|santa fe federal|"
            r"unidos por la libertad y el trabajo|frente popular \||unidad federalista|accion federalista|frente popular bonaerense|defendamos cordoba|frente por la lealtad|frente movimiento popular|unidad bonaerense", 2001, 2025),
    ("PJD", r"unidad bonaerense|partido blanco de los jubilados", 1989, 1999),
    ("PRO", r"^(frente propuesta federal|union por entre rios)", 2013, 2013),
    ("PJ", r"partido justicialista|frente para la victoria|unidad ciudadana|unidad portena|union por la patria|fuerza patria|frente de todos \(coalicion de 2019|justicialista|#318ce7|#51afe3|#0087d1|frejuli|frente de la victoria|"
           r"partido de la victoria|dialogo por buenos aires|humanista \(frente para la victoria|concertacion ciudadana", 1983, 2025),
    ("UCR", r"union civica radical|acuerdo civico y social|desarrollo social|una nacion avanzada|una sociedad justa|concertacion para el desarrollo|frente de todos \(coalicion de 1996|federacion federalista independ|confederacion federalista|"
            r"#e10019|evolucion", 1983, 2025),
    ("SEN", r"intransigente|frente grande|pais solidario|frepaso|frente amplio progresista|coalicion civica|republica (igualitaria|de iguales)|unidad socialista|partido socialista|honestidad, trabajo|proyecto sur|progresista|nuevo encuentro|"
            r"unen\b|#39b54a|polo social|frente nuevo|frente civico de cordoba|encuentro progresista|nuevo espacio|nuevo pais|fuerza portena|partido de la ciudad|revolucion democratica|vamos con vos|generacion", 1983, 2025),
    ("HOY", r"centro democratico|#6495ed|accion por la republica|#3e5298|modin|dignidad y la independencia|fuerza republicana|alianza de centro|recrear|#35649c|partido federal|democrata progresista|partido fe\b|republicanos unidos|renovador federal|union federal|nos\b", 1983, 2025),
]
REGLER = [(g, re.compile(r), a, b) for g, r, a, b in REGLER]


# Lister der navnet gir feil gruppe: (år, provins, begynnelsen av navnet) → gruppe.
UNNTAK = {(2007, "46", "Frente del Pueblo Riojano"): "PJ", (2009, "50", "Frente Cívico Federal"): "UCR", (1987, "38", "Unión Cívica Radical"): "UCR", (2003, "62", "Partido Justicialista"): "PJ"}


def gruppe(y, navn, lk, farge, p=None):
    for (yy, pp, n), g in UNNTAK.items():
        if (yy, pp) == (y, p) and navn.startswith(n):
            return g
    s = ascii_(f"{navn} | {lk} | {farge}")
    return next((g for g, r, a, b in REGLER if a <= y <= b and r.search(s)), "OTH")


# ---------- deputertkammeret ----------
SUM = re.compile(r"(Votos? |Voto en|Total de|Particip|Elector|Votantes|Diferencia)", re.I)
FRANTIL = {1983: "1983-10-30", 1985: "1985-11-03", 1987: "1987-09-06", 1989: "1989-05-14", 1991: "1991-10-27", 1993: "1993-10-03", 1995: "1995-05-14",
           1997: "1997-10-26", 1999: "1999-10-24", 2001: "2001-10-14", 2003: "2003-10-26", 2005: "2005-10-23", 2007: "2007-10-28", 2009: "2009-06-28",
           2011: "2011-10-23", 2013: "2013-10-27", 2015: "2015-10-25", 2017: "2017-10-22", 2019: "2019-10-27", 2021: "2021-11-14", 2023: "2023-10-22", 2025: "2025-10-26"}
# Skrivefeil i kilden: tallet stemmer verken med summen av stemmene, prosenten eller mandatene, men gjør det etter rettingen.
RETTET = {(2001, "06", "Partido Justicialista"): (1782054, 1982054), (2007, "06", "Coalición Cívica"): (1786438, 1456438)}
# Lister som i realiteten stilte sammen (mandatet gikk til en UCeDé-kandidat på Acción por la Repúblicas liste).
SLÅTT_SAMMEN = {(1999, "82"): ("Acción por la República", "Unión del Centro Democrático")}


def les_provinser(y):
    s = (RAW / f"wiki/es/l{y}.txt").read_text()
    m = re.search(r"\n== *Resultados por (?:provincia|distrito) *==\n", s)
    s = re.split(r"\n==(?!=)|\n=== *Senad", s[m.end():])[0]
    ut = []
    for t in tabeller(s):
        p = None
        for r in t:
            c = r["celler"]
            x = [tekst(z[2]).replace("]]", "") for z in c]
            m = re.search(r"^(.*?)\s*(\d+) *(?:Diputad|Escañ|Banca)", x[0])
            if c[0][0] and m:
                p = {"id": prov(m[1]), "n": int(m[2]), "l": [], "s": {}}
                assert p["id"], m[1]
                under = []
                ut.append(p)
                continue
            i = next((i for i, q in enumerate(x) if q), None)
            if p is None or i is None:
                continue
            lab = x[i]
            k = next((j for j in range(i + 1, len(x)) if x[j] != lab), None)
            v = int(x[k].replace(".", "")) if k and re.fullmatch(r"\d[\d.]*", x[k]) else None
            if SUM.match(lab):
                p["s"][ascii_(lab)] = v
                continue
            if v is None:
                continue
            gml, ny = RETTET.get((y, p["id"], lab), (None, None))
            if gml == v:
                v = ny
            seter = next((int(re.match(r"(\d+)/\d+", q)[1]) for q in x[k + 1:] if re.match(r"\d+/\d+$", q)), 0)
            hx = re.search(r"bgcolor\s*=\s*\"?\s*([^\"|\n]+)", c[max(0, i - 1)][1])
            rad = {"navn": lab, "lenke": lenke(c[i][2]), "farge": hx[1].strip() if hx else "", "v": v, "s": seter}
            if lab.startswith("Total"):  # allianse: delistene står over, setene på sumraden
                assert sum(u["v"] for u in under) == v, (y, p["id"], lab)
                st = max(under, key=lambda q: q["v"])
                navn = re.sub("^Total ", "", lab)
                if navn == "alianza":
                    navn = " + ".join(u["navn"] for u in sorted(under, key=lambda q: -q["v"])[:3])
                p["l"].append({**rad, "navn": navn, "lenke": st["lenke"], "farge": st["farge"]})
                under = []
            elif i == 2:
                under.append(rad)
            else:
                p["l"].append(rad)
    for p in ut:
        par = SLÅTT_SAMMEN.get((y, p["id"]))
        if par:
            a, b = (next(q for q in p["l"] if q["navn"] == n) for n in par)
            a["navn"] += " og UCeDé"
            a["v"] += b["v"]
            a["s"] += b["s"]
            p["l"].remove(b)
    return ut


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", ascii_(s)).strip("-")[:40]


FELLES = {"PJ": "Peronistene (PJ/FPV/FdT/FP)", "UCR": "Unión Cívica Radical og allierte", "ALI": "Alianza", "PRO": "PRO / Cambiemos / Juntos por el Cambio", "LLA": "La Libertad Avanza"}


def bygg_kammer(vis=False):
    valg, bd = [], {}
    for y, dato in FRANTIL.items():
        P = les_provinser(y)
        lister, kretser, sumv = {}, {}, defaultdict(int)
        for p in P:
            v, st = {}, {}
            for l in sorted(p["l"], key=lambda q: -q["v"]):
                g = gruppe(y, l["navn"], l["lenke"], l["farge"], p["id"])
                if g == "PJ" and "PJ" in v:  # to peronistiske lister i samme provins: den minste er avskallingen
                    g = "PJD"
                k = g if g in FELLES and g not in v else slug(l["navn"])
                n = 2
                while k in v or (k in lister and lister[k]["g"] != g):
                    k = f"{slug(l['navn'])}-{n}"
                    n += 1
                lister.setdefault(k, {"navn": FELLES.get(k, l["navn"]), "g": g, "v": 0, "s": 0})
                lister[k]["v"] += l["v"]
                lister[k]["s"] += l["s"]
                v[k] = l["v"]
                if l["s"]:
                    st[k] = l["s"]
                if vis and g in ("OTH",) and (l["s"] or l["v"] > 0.05 * sum(q["v"] for q in p["l"])):
                    print("uten gruppe", y, PROV[p["id"]], l)
            assert sum(st.values()) == p["n"], (y, p["id"], st)
            tall = {}
            for lab, n in p["s"].items():
                if re.match(r"electores|votantes registrados", lab):
                    tall["el"] = n
                elif re.match(r"particip|total de votos", lab):
                    tall["vo"] = n
                elif "blanco" in lab:
                    tall["b"] = n
            gyldige = next((n for lab, n in p["s"].items() if re.search("valid|positiv", lab)), None)
            if gyldige != sum(v.values()):
                print("  gyldige stemmer", y, PROV[p["id"]], gyldige, sum(v.values()))
            kretser[p["id"]] = {"v": v, "s": st, "el": tall["el"], "vo": tall.get("vo") or 0, "b": tall.get("b") or 0}
        # Misiones 1993 mangler tall for deltakelsen: anslått fra de gyldige stemmene og andelen blanke og ugyldige i resten av landet.
        kjent = [d for d in kretser.values() if d["vo"]]
        for d in kretser.values():
            if not d["vo"]:
                d["vo"] = round(sum(d["v"].values()) * sum(q["vo"] for q in kjent) / sum(sum(q["v"].values()) for q in kjent))
            for k in ("el", "vo", "b"):
                sumv[k] += d[k]
        e = {"year": y, "id": str(y), "date": dato, "seatsTotal": sum(p["n"] for p in P), "electorate": sumv["el"], "voters": sumv["vo"], "blank": sumv["b"],
             "valid": sum(l["v"] for l in lister.values()), "turnout": round(sumv["vo"] / sumv["el"] * 100, 2)}
        stemmer, seter = defaultdict(int), defaultdict(int)
        for l in lister.values():
            stemmer[l["g"]] += l["v"]
            if l["s"]:
                seter[l["g"]] += l["s"]
        e["votes"], e["seats"] = dict(stemmer), dict(seter)
        # Små lister uten sete samles ikke: de står i kretsene, og reglene i simulatoren trenger dem.
        e["lists"] = [[k, l["navn"], l["g"], l["v"], l["s"]] for k, l in sorted(lister.items(), key=lambda q: (-q[1]["s"], -q[1]["v"]))]
        valg.append(e)
        bd[str(y)] = kretser
        if vis:
            print(y, e["seatsTotal"], len(lister), e["turnout"], {k: f"{v / e['valid'] * 100:.1f}/{seter.get(k, 0)}" for k, v in sorted(stemmer.items(), key=lambda q: -q[1])})
    return valg, bd


# ---------- presidentvalgene ----------
PPARTI = {"UCR": ("De radikale (UCR)", "#dd5144"), "UCRI": ("Intransigente radikale (UCRI)", "#f08c64"), "UCRD": ("Andre radikale lister", "#f3b0a0"), "KONS": ("Konservative og Concordancia", "#7d6b58"),
          "PDP": ("Partido Demócrata Progresista", "#2f8f8b"), "SOS": ("Sosialistene", "#d678a8"), "PJ": ("Peronistene", "#3f8fd6"), "PJD": ("Dissidentperonister", "#1d4e89"), "KD": ("Kristeligdemokratene", "#e8a33d"),
          "HOY": ("Høyre og sentrum-høyre", "#8a94a6"), "SEN": ("Sentrum-venstre", "#d678a8"), "VEN": ("Venstresiden", "#b3261e"), "ALI": ("Alianza", "#8e3b62"), "PRO": ("PRO, Cambiemos, Juntos por el Cambio", "#dfb000"),
          "LLA": ("La Libertad Avanza", "#6c4c99"), "OTH": ("Andre", "#a7a7a0")}
# Kandidatene i samme rekkefølge som kolonnene i provinstabellene: (navn i de engelske malene, visningsnavn, parti, liste).
KAND = {
    "1916": [("Hipólito Yrigoyen", "Yrigoyen", "UCR", "UCR"), ("Ángel Dolores Rojas", "Rojas", "KONS", "Konservative"), ("Lisandro de la Torre", "De la Torre", "PDP", "PDP"), ("Juan B. Justo", "J.B. Justo", "SOS", "PS")],
    "1922": [("Marcelo Torcuato de Alvear", "Alvear", "UCR", "UCR"), ("Norberto Piñero", "Piñero", "KONS", "Concentración Nacional"), ("Nicolás Repetto", "Repetto", "SOS", "PS"), ("Miguel Laurencena", "Laurencena", "UCRD", "UCR Principista")],
    "1928": [("Hipólito Yrigoyen", "Yrigoyen", "UCR", "UCR"), ("Leopoldo Melo", "Melo", "KONS", "Antipersonalister og konservative"), ("Mario Bravo", "Bravo", "SOS", "PS")],
    "1931": [("Agustín Pedro Justo", "A.P. Justo", "KONS", "Concordancia"), ("Agustín Pedro Justo", "A.P. Justo", "KONS", "Concordancia"), ("Lisandro de la Torre", "De la Torre", "PDP", "Alianza Civil (PDP og PS)")],
    "1937": [("Roberto Marcelino Ortiz", "Ortiz", "KONS", "Concordancia"), ("Marcelo Torcuato de Alvear", "Alvear", "UCR", "UCR"), ("Nicolás Repetto", "Repetto", "SOS", "PS")],
    "1946": [("Juan Perón", "Perón", "PJ", "Partido Laborista m.fl."), ("José Tamborini", "Tamborini", "UCR", "Unión Democrática")],
    "1951": [("Juan Domingo Perón", "Perón", "PJ", "Partido Peronista"), ("Ricardo Balbín", "Balbín", "UCR", "UCR"), ("Reynaldo Pastor", "Pastor", "KONS", "Partido Demócrata"), ("Rodolfo Ghioldi", "Ghioldi", "VEN", "Partido Comunista")],
    "1958": [("Arturo Frondizi", "Frondizi", "UCRI", "UCRI"), ("Ricardo Balbín", "Balbín", "UCR", "UCRP"), ("Lucas Ayarragaray Jr.", "Ayarragaray", "KD", "PDC"), ("Alfredo Palacios", "Palacios", "SOS", "PS")],
    "1963": [("Arturo Umberto Illia", "Illia", "UCR", "UCRP"), ("Oscar Alende", "Alende", "UCRI", "UCRI"), ("Pedro Eugenio Aramburu", "Aramburu", "HOY", "UDELPA og PDP"), ("Emilio Olmos Jr.", "Olmos", "KONS", "FNPC"),
             ("Horacio Sueldo", "Sueldo", "KD", "PDC"), ("Alfredo Palacios", "Palacios", "SOS", "PSA"), ("Alfredo Orgaz", "Orgaz", "SOS", "PSD")],
    "1973": [("Héctor José Cámpora", "Cámpora", "PJ", "FREJULI"), ("Ricardo Balbín", "Balbín", "UCR", "UCR"), ("Francisco Manrique", "Manrique", "HOY", "APF"), ("Oscar Alende", "Alende", "SEN", "APR")],
    "1973b": [("Juan Domingo Perón", "Perón", "PJ", "FREJULI og FIP"), None, None, ("Ricardo Balbín", "Balbín", "UCR", "UCR"), ("Francisco Manrique", "Manrique", "HOY", "APF"), ("Juan Carlos Coral", "Coral", "VEN", "PST")],
    "1983": [("Raúl Alfonsín", "Alfonsín", "UCR", "UCR"), ("Ítalo Argentino Luder", "Luder", "PJ", "PJ"), ("Oscar Alende", "Alende", "SEN", "PI")],
    "1989": [("Carlos Menem", "Menem", "PJ", "FREJUPO"), ("Eduardo Angeloz", "Angeloz", "UCR", "UCR og CFI"), ("Álvaro Alsogaray", "Alsogaray", "HOY", "Alianza de Centro")],
    "1995": [("Carlos Menem", "Menem", "PJ", "PJ"), ("José Octavio Bordón", "Bordón", "SEN", "FREPASO"), ("Horacio Massaccesi", "Massaccesi", "UCR", "UCR")],
    "1999": [("Fernando de la Rúa", "De la Rúa", "ALI", "Alianza"), ("Eduardo Duhalde", "Duhalde", "PJ", "PJ"), ("Domingo Cavallo", "Cavallo", "HOY", "Acción por la República")],
    "2003": [("Carlos Menem", "Menem", "PJD", "Frente por la Lealtad"), ("Néstor Kirchner", "N. Kirchner", "PJ", "Frente para la Victoria"), ("Ricardo López Murphy", "López Murphy", "HOY", "Recrear"),
             ("Adolfo Rodríguez Saá", "Rodríguez Saá", "PJD", "FMP og PUL"), ("Elisa Carrió", "Carrió", "SEN", "ARI"), ("Leopoldo Moreau", "Moreau", "UCR", "UCR")],
    "2007": [("Cristina Fernández de Kirchner", "C. Kirchner", "PJ", "Frente para la Victoria"), ("Elisa Carrió", "Carrió", "SEN", "Coalición Cívica"), ("Roberto Lavagna", "Lavagna", "UCR", "UNA (med UCR)"), ("Alberto Rodríguez Saá", "Rodríguez Saá", "PJD", "FREJULI")],
    "2011": [("Cristina Fernández de Kirchner", "C. Kirchner", "PJ", "Frente para la Victoria"), ("Hermes Binner", "Binner", "SEN", "FAP"), ("Ricardo Alfonsín", "R. Alfonsín", "UCR", "UDESO"), ("Alberto Rodríguez Saá", "Rodríguez Saá", "PJD", "Compromiso Federal"),
             ("Eduardo Duhalde", "Duhalde", "PJD", "Frente Popular"), ("Jorge Altamira", "Altamira", "VEN", "FIT"), ("Elisa Carrió", "Carrió", "HOY", "Coalición Cívica")],
    "2015": [("Daniel Scioli", "Scioli", "PJ", "Frente para la Victoria"), ("Mauricio Macri", "Macri", "PRO", "Cambiemos"), ("Sergio Massa", "Massa", "PJD", "UNA"), ("Nicolás del Caño", "Del Caño", "VEN", "FIT"), ("Margarita Stolbizer", "Stolbizer", "SEN", "Progresistas")],
    "2019": [("Alberto Fernández", "A. Fernández", "PJ", "Frente de Todos"), ("Mauricio Macri", "Macri", "PRO", "Juntos por el Cambio"), ("Roberto Lavagna", "Lavagna", "PJD", "Consenso Federal"), ("Nicolás del Caño", "Del Caño", "VEN", "FIT-U")],
    "2023": [("Sergio Massa", "Massa", "PJ", "Unión por la Patria"), ("Javier Milei", "Milei", "LLA", "La Libertad Avanza"), ("Patricia Bullrich", "Bullrich", "PRO", "Juntos por el Cambio"), ("Juan Schiaretti", "Schiaretti", "PJD", "Hacemos por Nuestro País"), ("Myriam Bregman", "Bregman", "VEN", "FIT-U")],
}
RUNDE2 = {"2015": ["Mauricio Macri", "Daniel Scioli"], "2023": ["Javier Milei", "Sergio Massa"]}
PDATO = {"1916": "1916-04-02", "1922": "1922-04-02", "1928": "1928-04-01", "1931": "1931-11-08", "1937": "1937-09-05", "1946": "1946-02-24", "1951": "1951-11-11", "1958": "1958-02-23", "1963": "1963-07-07",
         "1973": "1973-03-11", "1973b": "1973-09-23", "1983": "1983-10-30", "1989": "1989-05-14", "1995": "1995-05-14", "1999": "1999-10-24", "2003": "2003-04-27", "2007": "2007-10-28", "2011": "2011-10-23", "2015": "2015-10-25", "2019": "2019-10-27", "2023": "2023-10-22"}
LABEL = {"1973": "1973 mars", "1973b": "1973 sep."}


def en_mal(y, nr=0):
    """Feltene i {{Election results}} nummer nr i den engelske artikkelen."""
    s = (RAW / f"wiki/en/{y}.txt").read_text()
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    for _ in range(nr + 1):
        i = s.index("{{Election results") + (1 if _ < nr else 0)
        s = s[i:]
    f = {}
    for d in _del(s[2:_balansert(s, 0) - 2]):
        if "=" in d:
            k, v = d.split("=", 1)
            f[k.strip()] = v.strip()
    return f


def en_navn(q):
    return tekst(re.sub(r"\{\{(?:ill|nowrap)\|([^|}]*)[^{}]*\}\}", r"\1", q))


def heltall(f, k):
    return int(re.sub(r"\D", "", f.get(k, "")) or 0)


def en_valg(y, nr=0):
    """{kandidat: [stemmer, runde 2 eller valgmenn]}, og summene. Rader uten kandidat hører til den over."""
    f = en_mal(y, nr)
    ut, sist = defaultdict(lambda: [0, 0]), None
    for j in range(1, 130):
        if f"cand{j}" in f:
            sist = en_navn(f[f"cand{j}"]).replace("''", "") or "andre"
            if "candidate" in sist.lower():
                sist = "andre"
        elif f"alliance{j}" in f:
            sist = "andre"
        if f"votes{j}" in f:
            ut[sist or "andre"][0] += heltall(f, f"votes{j}")
            ut[sist or "andre"][1] += heltall(f, f"votes{j}_2") or heltall(f, f"seats{j}")
    # Noen av malene fører blanke stemmer som en egen rad (row11 = Blank votes).
    egne = {f[k]: heltall(f, "votes" + k[3:]) for k in f if re.match(r"row\d+$", k)}
    blank = sum(v for k, v in egne.items() if "lank" in k)
    ut["andre"][0] -= blank
    return ut, {"blank": blank or heltall(f, "blank"), "invalid": heltall(f, "invalid"), "electorate": heltall(f, "electorate"),
                "blank2": heltall(f, "blank2"), "invalid2": heltall(f, "invalid2"), "electorate2": heltall(f, "electorate2")}


def provinstabeller(y):
    """Andelene i hver provins fra den spanske artikkelen: [{provins: {kolonnenummer: stemmer, vo, el}}] for hver tabell med stemmer."""
    s = (RAW / f"wiki/es/p{y}.txt").read_text()
    ut = []
    for m in re.finditer(r"\n=== *Resultados por (?:provincia|distrito)s? *===", s):
        for t in tabeller(re.split(r"\n==", s[m.end():])[0]):
            hode = [tekst(q[2]) for q in t[0]["celler"]] if t else []
            if len(t) < 15 or not any("articipaci" in h for h in hode):
                continue
            under = [tekst(q[2]) for q in t[1]["celler"]]
            kol, prev = [], None
            for i, h in enumerate(hode):
                if h != prev:
                    kol.append([h, []])
                kol[-1][1].append(i)
                prev = h
            rader = {}
            for r in t[1:]:
                c = [tekst(q[2]) for q in r["celler"]]
                p = next((q for q in (prov({"CABA": "Capital Federal", "CF": "Capital Federal"}.get(x, x.replace("Capital Federal y Tierra del Fuego", "Capital Federal"))) for x in c[:1]) if q), None)
                if not p and c[0].startswith("Capital Federal"):
                    p = "02"
                if not p or len(c) < len(hode):
                    continue
                tall = lambda i: int(re.sub(r"\D", "", re.match(r"[\d.]*", c[i])[0]) or 0)
                d = []
                for h, ix in kol[0:]:
                    v = next((tall(i) for i in ix if under[i] == "Votos" or (under[i] == "" and i == ix[0])), None)
                    d.append((h, v if v is not None else 0))
                rader[p] = d
            ut.append(rader)
    return ut


def bygg_president(vis=False):
    ut = []
    for y, kand in KAND.items():
        # I 2011 og 2019 er den første malen i artikkelen primærvalget (PASO).
        nasjonalt, m = en_valg(y, 1 if y in ("2011", "2019") else 0)
        oppgitt = re.search(r"\|\s*turnout\s*=\s*([\d.]+)", (RAW / f"wiki/en/{y}.txt").read_text())
        kj = [k for k in kand if k]
        keys = {}
        for k in kj:
            keys.setdefault(k[0], slug(k[1]))
        cands = []
        for navn, key in keys.items():
            _, vis_navn, parti, liste = next(k for k in kj if k[0] == navn)
            v, v2 = nasjonalt[navn]
            assert v, (y, navn, dict(nasjonalt))
            c = {"k": key, "n": vis_navn, "p": parti, "l": liste, "v": v}
            if y in RUNDE2:
                if navn in RUNDE2[y]:
                    c["v2"] = v2
            elif v2:
                c["e"] = v2  # valgmenn
            cands.append(c)
        gyldige = sum(v[0] for v in nasjonalt.values())
        andre = gyldige - sum(c["v"] for c in cands)
        e = {"id": y, "label": LABEL.get(y, y), "date": PDATO[y], "cands": sorted(cands, key=lambda c: -c["v"]), "other": andre, "valid": gyldige, "blank": m["blank"], "invalid": m["invalid"], "electorate": m["electorate"],
             "turnout": float(oppgitt[1])}
        assert abs(e["turnout"] - (gyldige + m["blank"] + m["invalid"]) / m["electorate"] * 100) < 3.5, y
        valgmenn = sum(v[1] for v in nasjonalt.values())
        if valgmenn and y not in RUNDE2:
            e["electors"] = valgmenn
        if y in RUNDE2:
            v2 = sum(c.get("v2", 0) for c in cands)
            e["r2"] = {"valid": v2, "blank": m["blank2"], "invalid": m["invalid2"], "electorate": m["electorate2"], "turnout": round((v2 + m["blank2"] + m["invalid2"]) / m["electorate2"] * 100, 2)}
        t = provinstabeller(y)
        e["prov"] = {}
        for p, d in t[0].items():
            kol = [q for q in d if not re.match(r"(Provincia|Distrito|)$", q[0])]
            v = defaultdict(int)
            for i, k in enumerate(kand):
                if k:
                    v[keys[k[0]]] += kol[i + 2 if y == "1973b" and i == 0 else i][1] if not (y == "1973b" and i == 0) else kol[2][1]
            for h, n in kol[len(kand):]:
                if not re.match(r"Blanc|Nulo|Particip|Regis|Ref|Dife|Total", h):
                    v["andre"] += n
            if (y, p) == ("2015", "06"):
                assert v["macri"] == 3234779  # skrivefeil i kilden: 32,80 % og landssummen gir 100 000 færre
                v["macri"] = 3134779
            e["prov"][p] = {k: n for k, n in v.items() if n}
        if y in RUNDE2:
            rekke = [keys[n] for n in RUNDE2[y]]
            e["prov2"] = {p: dict(zip(rekke, (q[1] for q in [z for z in d if not re.match(r"(Provincia|)$", z[0])][:2]))) for p, d in t[1].items()}
        if vis:
            print(y, len(e["prov"]), e["turnout"], e.get("electors"), [(c["n"], round(c["v"] / gyldige * 100, 1), c.get("e"), f"{sum(p.get(c['k'], 0) for p in e['prov'].values()) / c['v']:.4f}") for c in e["cands"]], round(andre / gyldige * 100, 1), round(sum(p.get("andre", 0) for p in e["prov"].values()) / max(1, andre), 3), e.get("r2"))
        ut.append(e)
    return ut


# ---------- blanke og ugyldige stemmer, deputertvalg før 1983 og V-Dem ----------
def bygg_blanke(kammer, pres):
    """Blanke og ugyldige stemmer i prosent av alle avgitte: presidentvalg, deputertvalg og grunnlovsforsamlingen 1957."""
    ut = [{"id": f"p{e['id']}", "t": "president", "date": e["date"], "b": round((e["blank"] + e["invalid"]) / (e["valid"] + e["blank"] + e["invalid"]) * 100, 2)} for e in pres]
    for y, dato in {"1948": "1948-03-07", "1954": "1954-04-25", "1957": "1957-07-28", "1960": "1960-03-27", "1962": "1962-03-18", "1965": "1965-03-14"}.items():
        v, m = en_valg(y)
        g = sum(q[0] for q in v.values())
        ut.append({"id": f"d{y}", "t": "grunnlov" if y == "1957" else "deputert", "date": dato, "b": round((m["blank"] + m["invalid"]) / (g + m["blank"] + m["invalid"]) * 100, 2)})
    for e in kammer:
        ut.append({"id": f"d{e['id']}", "t": "deputert", "date": e["date"], "b": round((e["voters"] - e["valid"]) / e["voters"] * 100, 2)})
    return sorted(ut, key=lambda q: q["date"])


def bygg_vdem():
    ut = {}
    for navn, fil in (("e", "electoral-democracy-index"), ("l", "liberal-democracy-index")):
        for r in csv.reader((RAW / f"{fil}.csv").open()):
            if r[1] == "ARG":
                ut.setdefault(int(r[2]), {})[navn] = float(r[3])
    return [[y, d.get("e"), d.get("l")] for y, d in sorted(ut.items()) if y >= 1853]


def skriv(navn, data):
    fil = UT / navn
    fil.parent.mkdir(parents=True, exist_ok=True)
    fil.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(navn, round(fil.stat().st_size / 1024), "KB")


def hoved(vis):
    valg, bd = bygg_kammer(vis)
    pres = bygg_president(vis)
    parti = {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in PARTIER.items()}
    kretser = {str(y): {p: PROV[p] for p in bd[str(y)]} for y in FRANTIL}
    skriv("argentina.json", {"parties": parti, "order": ORDEN, "circles": kretser, "elections": valg, "byDistrict": bd})
    omr = {}
    for e in valg:
        g = {l[0]: l[2] for l in e["lists"]}
        omr[e["id"]] = {}
        for p, d in bd[e["id"]].items():
            v = defaultdict(int)
            for k, n in d["v"].items():
                v[g[k]] += n
            omr[e["id"]][p] = {"n": PROV[p], "d": p, "v": dict(v), "el": d["el"], "vo": d["vo"]}
    skriv("omrader.json", omr)
    skriv("president.json", {"parties": {k: {"name": n, "color": c} for k, (n, c) in PPARTI.items()}, "prov": PROV, "elections": pres, "blank": bygg_blanke(valg, pres), "vdem": bygg_vdem()})


if __name__ == "__main__":
    hoved("--vis" in sys.argv)
