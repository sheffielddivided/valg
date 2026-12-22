"""Bygger land/chile/data/{chile,omrader,president}.json.

- Deputertkammeret 1989–2025 per krets: spansk Wikipedia etter Servel (1989–2021) og Servels egne filer (2025), se les_kammer.py.
- Presidentvalgene 1925–2025: engelsk Wikipedia (landstall) og spansk (provinser og regioner), se les_president.py.
- V-Dems indekser fra Our World in Data.
Kjør: python3 scripts/chile/bygg_data.py
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROT / "scripts/chile"), str(ROT / "scripts")]
from byggefelles import bygg_vdem, maler, skriv, slug, stemmer, tall, valgpost
from les_kammer import les_servel, les_wiki
from les_president import les

RAW = ROT / "data/chile/raw"
UT = ROT / "land/chile/data"

# ---------- Deputertkammeret ----------
GRUPPER = {
    "VEN": ("Venstrelister utenfor hovedpaktene", "Venstre", "#9e2a2b"),
    "FA": ("Frente Amplio og Apruebo Dignidad", "FA/AD", "#d9559b"),
    "KONS": ("Sentrum-venstre (Concertación og etterfølgerne)", "Sentrum-v.", "#e07b39"),
    "GR": ("Regionalister og grønne", "Reg./grønne", "#4f9d5d"),
    "PDG": ("Partido de la Gente", "PDG", "#c9a227"),
    "HOY": ("Høyrepakten (Alianza, Chile Vamos m.fl.)", "Høyre", "#3f6fb5"),
    "REP": ("Republikanerne og allierte", "REP", "#2b2f55"),
    "OTH": ("Uavhengige og andre", "Andre", "#a8a39a"),
}
# (mønster, gruppe, navn på listen). Første treff gjelder.
PAKTER = [
    (r"concertacion y juntos podemos", "KONS", "Concertación y Juntos Podemos"), (r"concertacion", "KONS", "Concertación"), (r"nueva mayoria para chile", "VEN", "Nueva Mayoría para Chile"),
    (r"nueva mayoria", "KONS", "Nueva Mayoría"), (r"fuerza de la mayoria", "KONS", "La Fuerza de la Mayoría"), (r"convergencia democratica", "KONS", "Convergencia Democrática"),
    (r"nuevo pacto social", "KONS", "Nuevo Pacto Social"), (r"unidad por chile", "KONS", "Unidad por Chile"),
    (r"unidad para la democracia", "VEN", "Unidad para la Democracia"), (r"alternativa dem", "VEN", "MIDA"), (r"nueva izquierda", "VEN", "La Nueva Izquierda"), (r"^la izquierda", "VEN", "La Izquierda"),
    (r"partido comunista", "VEN", "Partido Comunista"), (r"partidos? humanista|^humanista", "VEN", "Partido Humanista"), (r"juntos podemos", "VEN", "Juntos Podemos Más"), (r"si tu quieres", "VEN", "Si tú quieres, Chile cambia"),
    (r"nueva constitucion", "VEN", "Nueva Constitución para Chile"), (r"por todo chile", "VEN", "Por Todo Chile"), (r"union patriotica", "VEN", "Unión Patriótica"), (r"trabajadores revolucionarios", "VEN", "Trabajadores Revolucionarios"),
    (r"dignidad ahora", "VEN", "Dignidad Ahora"), (r"partido progresista", "VEN", "Partido Progresista"), (r"izquierda ecologista", "VEN", "Izquierda Ecologista"), (r"^popular$", "VEN", "Popular"),
    (r"frente amplio", "FA", "Frente Amplio"), (r"apruebo dignidad", "FA", "Apruebo Dignidad"),
    (r"fuerza regional", "GR", "Fuerza Regional Independiente"), (r"chile limpio", "GR", "Chile Limpio. Vote Feliz"), (r"regionalista de los indep|^pri$", "GR", "PRI"), (r"coalicion regionalista", "GR", "Coalición Regionalista Verde"),
    (r"ecologista verde", "GR", "Partido Ecologista Verde"), (r"verdes, regionalistas", "GR", "Verdes, Regionalistas y Humanistas"), (r"alianza verde popular", "GR", "Alianza Verde Popular"),
    (r"partido de la gente", "PDG", "Partido de la Gente"), (r"frente social cristiano", "REP", "Frente Social Cristiano"), (r"cambio por chile", "REP", "Cambio por Chile"),
    (r"alianza de centro", "OTH", "Alianza de Centro"), (r"democracia y progreso", "HOY", "Democracia y Progreso"), (r"union por el progreso", "HOY", "Unión por el Progreso"), (r"union por chile", "HOY", "Unión por Chile"),
    (r"alianza", "HOY", "Alianza"), (r"coalicion por el cambio", "HOY", "Coalición por el Cambio"), (r"chile vamos", "HOY", "Chile Vamos"), (r"chile podemos", "HOY", "Chile Podemos Más"), (r"chile grande", "HOY", "Chile Grande y Unido"),
    (r"liberal-socialista", "OTH", "Liberal-Socialista"), (r"partido nacional", "OTH", "Partido Nacional"), (r"partido del sur", "OTH", "Partido del Sur"), (r"chile 2000", "OTH", "Chile 2000"), (r"partido liberal", "OTH", "Partido Liberal"),
    (r"sumemos", "OTH", "Sumemos"), (r"independientes unidos", "OTH", "Independientes Unidos"), (r"nuevo tiempo", "OTH", "Nuevo Tiempo"), (r"amarillos", "OTH", "Amarillos por Chile"),
]
PARTIER = [  # (mønster, partinavn i oversikten over partier i kammeret)
    (r"^\|?pdc$|^dc$|democrata cristiano|democracia cristiana", "PDC"), (r"^\|?ps$|^(ila )?partido socialista", "PS"), (r"^ppd$|por la democracia", "PPD"), (r"^pr(sd)?$|partido radical|socialdemocracia", "Radikale"),
    (r"^pcch$|comunista", "PC"), (r"revolucion democratica|convergencia social|comunes|frente amplio|igualdad|poder$", "Frente Amplio-partiene"), (r"^rn$|renovacion nacional", "RN"), (r"^udi$|democrata independiente$", "UDI"),
    (r"evolucion politica", "Evópoli"), (r"republicano", "Republikanerne"), (r"libertario", "PNL"), (r"de la gente", "PDG"),
]
LAND = {  # manntall, avgitte stemmer (Servel og TRICEL gjennom Wikipedia)
    1989: ("1989-12-14", 7556613, 7158646), 1993: ("1993-12-11", 8085493, 7385016), 1997: ("1997-12-11", 8077743, 7046351), 2001: ("2001-12-16", 8075446, 7034292), 2005: ("2005-12-11", 8220897, 7207351),
    2009: ("2009-12-13", 8285186, 7263537), 2013: ("2013-11-17", 13573088, 6698524), 2017: ("2017-11-19", 14347288, 6676325), 2021: ("2021-11-21", 15030963, 7072228), 2025: ("2025-11-16", None, None)}
KRETSER60 = "Arica|Iquique|Calama|Antofagasta|Copiapó|Vallenar|La Serena|Coquimbo|Illapel|Quillota|San Felipe|Quilpué|Valparaíso|Viña del Mar|San Antonio|Pudahuel|Conchalí|Cerro Navia|Recoleta|Maipú|Ñuñoa|Santiago|Las Condes|Peñalolén|La Granja|La Florida|El Bosque|San Miguel|Puente Alto|San Bernardo|Melipilla|Rancagua|Rengo|San Fernando|Santa Cruz|Curicó|Talca|Constitución|Linares|Cauquenes|Chillán|San Carlos|Talcahuano|Concepción|Coronel|Arauco|Los Ángeles|Angol|Victoria|Temuco|Nueva Imperial|Villarrica|Valdivia|La Unión|Osorno|Puerto Varas|Puerto Montt|Chiloé|Aysén|Magallanes".split("|")
KRETSER28 = "Arica|Tarapacá|Antofagasta|Atacama|Coquimbo|Valparaíso innland|Valparaíso kyst|Maipú og Pudahuel|Recoleta og Renca|Santiago sentrum|Las Condes og Peñalolén|La Florida og Puente Alto|El Bosque og San Miguel|San Bernardo og Melipilla|Rancagua|San Fernando|Talca og Curicó|Linares|Chillán|Concepción|Los Ángeles|Angol|Temuco|Valdivia|Osorno|Puerto Montt og Chiloé|Aysén|Magallanes".split("|")


def kid(y, d):
    """Kartet har to kretsinndelinger: a1–a60 til 2013 og b1–b28 fra 2017."""
    return f"{'a' if y < 2017 else 'b'}{d}"


def pakt(tekst, kandidat, d, y=0):
    if y == 1993 and tekst.startswith("Democracia y Progreso"):  # paktens navn i 1989, brukt ved en feil i én krets
        tekst = "Unión por el Progreso"
    if y == 1997 and tekst.startswith("Alianza por Chile"):  # paktens navn fra 2001
        tekst = "Unión por Chile"
    s = slug(tekst).replace("-", " ") if "," not in tekst else slug(tekst.split(",")[0]).replace("-", " ") + ", " + slug(tekst.split(",", 1)[1]).replace("-", " ")
    s = re.sub(r"^[a-z]{1,2} (?=[a-z])", "", s) if re.match(r"[A-Z]{1,2}\. ", tekst) else s
    if re.match(r"(candidatura )?independientes?( fuera.*)?$", s):
        return f"u-{d}-{slug(kandidat)[:24]}", "OTH", re.sub(r"^\d+\.\s*", "", kandidat).title()
    for m, g, navn in PAKTER:
        if re.search(m.replace("-", " ") if "-" in m else m, s):
            return slug(navn), g, navn
    raise ValueError((tekst, s))


def parti(tekst):
    s = re.sub(r"\s+", " ", re.sub(r"[^a-z| ]", " ", slug(tekst).replace("-", " "))).strip()
    return next((n for m, n in PARTIER if re.search(m, s)), "Andre og uavhengige")


def bygg_kammer():
    valg, bd, omr, navn, partiseter = [], {}, {}, {}, {}
    servel, smeta = les_servel()
    for y, (dato, manntall, avgitte) in LAND.items():
        kilde = servel if y == 2025 else les_wiki(y)
        st, se, info, kr, om, ps = defaultdict(int), defaultdict(int), {}, {}, {}, defaultdict(int)
        for d in sorted(kilde):
            v, s, g = defaultdict(int), defaultdict(int), defaultdict(int)
            for c in kilde[d]:
                k, gr, n = pakt(c[1], c[0], d, y)
                info[k] = (n, gr)
                v[k] += c[3]
                s[k] += c[4]
                g[gr] += c[3]
                if c[4]:
                    p = "Republikanerne" if y == 2021 and gr == "REP" and "Comunista" in c[2] else parti(c[2])  # feilført i kilden
                    ps[p] += 1
            i = kid(y, d)
            kr[i] = {"v": {k: n for k, n in v.items() if n}, "s": {k: n for k, n in s.items() if n}}
            om[i] = {"n": (KRETSER60 if y < 2017 else KRETSER28)[d - 1], "d": i, "v": dict(g)}
            if y == 2025:
                kr[i] |= {"el": smeta[d]["el"], "vo": smeta[d]["vo"], "b": smeta[d]["b"] + smeta[d]["n"]}
                om[i] |= {"el": smeta[d]["el"], "vo": smeta[d]["vo"]}
            for k in v:
                st[k] += v[k]
                se[k] += s[k]
        lister = [[k, info[k][0], info[k][1], st[k], se[k]] for k in sorted(st, key=lambda n: -st[n]) if st[k]]
        votes, seats = defaultdict(int), defaultdict(int)
        for _, _, g, v, s in lister:
            votes[g] += v
            seats[g] += s
        if y == 2025:
            manntall, avgitte = sum(m["el"] for m in smeta.values()), sum(m["vo"] for m in smeta.values())
        g = sum(st.values())
        valg.append({"year": y, "id": str(y), "date": dato, "seatsTotal": sum(se.values()), "electorate": manntall, "voters": avgitte, "blank": avgitte - g, "valid": g, "turnout": round(avgitte / manntall * 100, 2),
                     "votes": dict(votes), "seats": {k: n for k, n in seats.items() if n}, "lists": lister})
        i = str(y)
        bd[i], omr[i], partiseter[i] = kr, om, dict(ps)
        navn[i] = {k: o["n"] for k, o in om.items()}
    return valg, bd, omr, navn, partiseter


# ---------- presidentvalgene ----------
PPARTI = {
    "KOM": ("Kommunistene og ytre venstre", "#9e2a2b"), "SOS": ("Sosialistene og Unidad Popular", "#d7332b"), "RAD": ("De radikale", "#e6a23c"), "PDC": ("Kristeligdemokratene", "#4a90c2"), "KONS": ("Concertación og etterfølgerne", "#e07b39"),
    "FA": ("Frente Amplio og Apruebo Dignidad", "#d9559b"), "LIB": ("De liberale og høyresamlingen", "#3f6fb5"), "KON": ("De konservative", "#5b4a7a"), "IBA": ("Ibáñez-bevegelsen", "#6f7d3c"), "HOY": ("Høyrepakten", "#3f6fb5"),
    "UDI": ("UDI med egen kandidat", "#1f3d73"), "REP": ("Republikanerne", "#2b2f55"), "PNL": ("Partido Nacional Libertario", "#8a6fc0"), "PDG": ("Partido de la Gente", "#c9a227"), "UAV": ("Uavhengige", "#7d8a8a"), "OTH": ("Andre", "#a8a39a"),
}
A = lambda n, p, l, *mer: (n, p, l, mer)
# id: (dato, engelsk fil eller None, {kandidatnummer i malen: (navn, parti, etikett, navn i de spanske tabellene)}, inndeling)
VALG = {
    1925: ("1925-10-24", "p1925", {1: A("Figueroa", "LIB", "Samlingskandidat"), 2: A("Salas", "SOS", "USRACH")}, None),
    1927: ("1927-05-22", "p1927", {1: A("Ibáñez", "IBA", "Uten reell motstand"), 2: A("Lafertte", "KOM", "PC")}, None),
    1931: ("1931-10-04", "p1931", {1: A("Montero", "RAD", "Radikal samlingskandidat"), 2: A("A. Alessandri", "LIB", "Liberal"), 3: A("Lafertte", "KOM", "PC"), 4: A("Hidalgo", "OTH", "Izquierda Comunista")}, None),
    1932: ("1932-10-30", "p1932", {1: A("A. Alessandri", "LIB", "Liberal", "Arturo Alessandri Palma"), 2: A("Grove", "SOS", "NAP", "Marmaduke"), 3: A("R. de la Sotta", "KON", "Konservativ", "Sotta"), 4: A("Zañartu", "OTH", "Liberal Unido", "Zañartu"), 5: A("Lafertte", "KOM", "PC", "Lafertte")}, "p16"),
    1938: ("1938-10-25", "p1938", {1: A("Aguirre Cerda", "RAD", "Folkefronten", "Aguirre"), 2: A("Ross", "LIB", "Liberal/konservativ", "Ross")}, "p24"),
    1942: ("1942-02-01", "p1942", {1: A("Ríos", "RAD", "Demokratisk allianse", "Ríos"), 2: A("Ibáñez", "IBA", "Uavhengig, høyresiden", "Ibáñez")}, "p24"),
    1946: ("1946-09-04", "p1946", {1: A("González Videla", "RAD", "Radikal/PC", "González"), 2: A("Cruz-Coke", "KON", "Konservativ", "Cruz"), 3: A("F. Alessandri", "LIB", "Liberal", "Fernando"), 4: A("B. Ibáñez", "SOS", "PS", "Bernardo")}, "p25"),
    1952: ("1952-09-04", "p1952", {1: A("Ibáñez", "IBA", "Uavhengig", "Ibáñez"), 2: A("Matte", "LIB", "Liberal/konservativ", "Matte"), 3: A("Alfonso", "RAD", "Radikal", "Alfonso"), 4: A("Allende", "SOS", "PS/PC", "Allende")}, "p25"),
    1958: ("1958-09-04", "p1958", {1: A("J. Alessandri", "LIB", "Liberal/konservativ", "Alessandri"), 2: A("Allende", "SOS", "FRAP", "Allende"), 3: A("Frei Montalva", "PDC", "PDC", "Frei"), 4: A("Bossay", "RAD", "Radikal", "Bossay"), 5: A("Zamorano", "OTH", "Uavhengig", "Zamorano")}, "p25"),
    1964: ("1964-09-04", "p1964", {1: A("Frei Montalva", "PDC", "PDC", "Frei"), 2: A("Allende", "SOS", "FRAP", "Allende"), 3: A("Durán", "RAD", "Radikal", "Durán")}, "p25"),
    1970: ("1970-09-04", "p1970", {1: A("Allende", "SOS", "Unidad Popular", "Allende"), 2: A("J. Alessandri", "LIB", "Partido Nacional", "Alessandri"), 3: A("Tomic", "PDC", "PDC", "Tomic")}, "p25"),
    1989: ("1989-12-14", None, [A("Aylwin", "KONS", "Concertación (PDC)", "Aylwin"), A("Büchi", "HOY", "Democracia y Progreso", "Büchi"), A("Errázuriz", "UAV", "Uavhengig", "Errázuriz")], "r13"),
    1993: ("1993-12-11", None, [A("Frei Ruiz-Tagle", "KONS", "Concertación (PDC)", "Frei"), A("Alessandri Besa", "HOY", "Unión por el Progreso", "Alessandri"), A("J. Piñera", "UAV", "Uavhengig", "Piñera"), A("Max Neef", "OTH", "Uavhengig, grønn", "Neef"), A("Pizarro", "KOM", "MIDA (PC)", "Pizarro"), A("Reitze", "OTH", "Humanist/grønn", "Reitze")], "r13"),
    1999: ("1999-12-12", None, [A("Lagos", "KONS", "Concertación (PS/PPD)", "Lagos"), A("Lavín", "HOY", "Alianza (UDI)", "Lavín"), A("Marín", "KOM", "PC", "Marín")], "r13"),
    2005: ("2005-12-11", None, [A("Bachelet", "KONS", "Concertación (PS)", "Bachelet"), A("S. Piñera", "HOY", "RN", "Piñera"), A("Lavín", "UDI", "UDI", "Lavín"), A("Hirsch", "KOM", "Juntos Podemos Más", "Hirsch")], "r13"),
    2009: ("2009-12-13", None, [A("S. Piñera", "HOY", "Coalición por el Cambio", "Piñera"), A("Frei Ruiz-Tagle", "KONS", "Concertación (PDC)", "Frei"), A("Enríquez-Ominami", "UAV", "Uavhengig", "Ominami"), A("Arrate", "KOM", "Juntos Podemos Más", "Arrate")], "r15"),
    2013: ("2013-11-17", "g2013", {1: A("Bachelet", "KONS", "Nueva Mayoría (PS)", "Bachelet"), 2: A("Matthei", "HOY", "Alianza (UDI)", "Matthei"), 3: A("Enríquez-Ominami", "UAV", "PRO", "Ominami"), 4: A("Parisi", "PDG", "Uavhengig", "Parisi"), 5: A("Claude", "KOM", "Humanist", "Claude"), 6: A("Sfeir", "OTH", "Grønn", "Sfeir"), 7: A("Miranda", "OTH", "Partido Igualdad", "Miranda")}, "r15"),
    2017: ("2017-11-19", "g2017", {1: A("S. Piñera", "HOY", "Chile Vamos", "Piñera"), 2: A("Guillier", "KONS", "La Fuerza de la Mayoría", "Guillier"), 3: A("Sánchez", "FA", "Frente Amplio", "Sánchez"), 4: A("J.A. Kast", "REP", "Uavhengig", "Kast"), 5: A("Goic", "PDC", "PDC", "Goic"), 6: A("Enríquez-Ominami", "UAV", "PRO", "Ominami")}, "r15"),
    2021: ("2021-11-21", "g2021", {1: A("J.A. Kast", "REP", "Republikanerne", "Kast"), 2: A("Boric", "FA", "Apruebo Dignidad", "Boric"), 3: A("Parisi", "PDG", "PDG", "Parisi"), 4: A("Sichel", "HOY", "Chile Podemos Más", "Sichel"), 5: A("Provoste", "KONS", "Nuevo Pacto Social (PDC)", "Provoste"), 6: A("Enríquez-Ominami", "UAV", "PRO", "Ominami"), 7: A("Artés", "KOM", "Unión Patriótica", "Artés")}, "r16"),
    2025: ("2025-11-16", "g2025", {1: A("Jara", "KONS", "Unidad por Chile (PC)", "Jara"), 2: A("J.A. Kast", "REP", "Republikanerne", "Kast"), 3: A("Parisi", "PDG", "PDG", "Parisi"), 4: A("J. Kaiser", "PNL", "PNL", "Kaiser"), 5: A("Matthei", "HOY", "Chile Grande y Unido (UDI)", "Matthei"), 6: A("Mayne-Nicholls", "OTH", "Uavhengig", "Mayne"), 7: A("Enríquez-Ominami", "UAV", "Uavhengig", "Ominami"), 8: A("Artés", "KOM", "Uavhengig", "Artés")}, "r16"),
}
MANNTALL = {1989: 7557537, 1993: 8085493, 1999: 8084476, 2005: 8220897, 2009: 8285186}
# De 56 provinsene i dag, samlet til de inndelingene valgene ble talt opp etter. 1932–1970 er dermed tilnærmet: grensene har flyttet seg litt.
P25 = {"Tarapacá": "Arica|Parinacota|Iquique|del Tamarugal", "Antofagasta": "Antofagasta|Tocopilla|El Loa", "Atacama": "Copiapó|Chañaral|Huasco", "Coquimbo": "Elqui|Limarí|Choapa", "Aconcagua": "San Felipe de Aconcagua|Los Andes|Petorca",
       "Valparaíso": "Valparaíso|Quillota|Marga Marga|Easter", "Santiago": "Santiago|Cordillera|Chacabuco|Maipo|Talagante|Melipilla|San Antonio", "O'Higgins": "Cachapoal", "Colchagua": "Colchagua|Cardenal Caro", "Curicó": "Curicó", "Talca": "Talca",
       "Maule": "Cauquenes", "Linares": "Linares", "Ñuble": "Punilla|Itata|Diguillín", "Concepción": "Concepción", "Arauco": "Arauco", "Biobío": "Bío-Bío", "Malleco": "Malleco", "Cautín": "Cautín", "Valdivia": "Valdivia|Ranco", "Osorno": "Osorno",
       "Llanquihue": "Llanquihue", "Chiloé": "Chiloé|Palena", "Aysén": "Aysén|Coyhaique|General Carrera|Capitán Prat", "Magallanes": "Magallanes|Tierra del Fuego|la Antártica Chilena|Última Esperanza"}
R16 = {"Arica y Parinacota": "Arica|Parinacota", "Tarapacá": "Iquique|del Tamarugal", **{k: P25[k] for k in ("Antofagasta", "Atacama", "Coquimbo")}, "Valparaíso": P25["Valparaíso"] + "|San Antonio|" + P25["Aconcagua"],
       "Santiago-regionen": "Santiago|Cordillera|Chacabuco|Maipo|Talagante|Melipilla", "O'Higgins": "Cachapoal|Colchagua|Cardenal Caro", "Maule": "Curicó|Talca|Cauquenes|Linares", "Ñuble": P25["Ñuble"], "Biobío": "Concepción|Arauco|Bío-Bío",
       "La Araucanía": "Malleco|Cautín", "Los Ríos": "Valdivia|Ranco", "Los Lagos": "Osorno|Llanquihue|Chiloé|Palena", "Aysén": P25["Aysén"], "Magallanes": P25["Magallanes"]}


def slaa(d, *par):
    d = dict(d)
    for ny, gamle in par:
        d[ny] = "|".join(d.pop(g) for g in dict.fromkeys((ny, *gamle)))
    return d


INNDELING = {
    "p16": slaa(P25, ("Aconcagua", ["Valparaíso"]), ("Colchagua", ["O'Higgins"]), ("Talca", ["Curicó"]), ("Maule", ["Linares"]), ("Concepción", ["Arauco"]), ("Biobío", ["Malleco"]), ("Valdivia", ["Osorno"])),
    "p24": slaa(P25, ("Valdivia", ["Osorno"])), "p25": P25, "r13": slaa(R16, ("Tarapacá", ["Arica y Parinacota"]), ("Biobío", ["Ñuble"]), ("Los Lagos", ["Los Ríos"])), "r15": slaa(R16, ("Biobío", ["Ñuble"])), "r16": R16}
OMNAVN = {"Aisén": "Aysén", "Aysen": "Aysén", "Metropolitana": "Santiago-regionen", "Araucanía": "La Araucanía", **{k: "Santiago" for k in ("Melipilla", "San Antonio", "San Bernardo", "Maipo", "Talagante")}}
HOPP = re.compile(r"^(Total|Voto|Exterior|Regiones|Fuente|Chile)")


def omraader(tab, kand, ind, blank=None):
    ut = {}
    for o, r in tab.items():
        if HOPP.match(o):
            continue
        q = ut.setdefault(OMNAVN.get(o, o), defaultdict(int))
        for navn, n in r.items():
            if re.match(r"(Total|Voto|Nulo|Blanco|Válido|Emitido)", navn):
                continue
            treff = [k for k, m in kand if slug(m) in slug(navn).split("-") or slug(m) in slug(navn)]
            q[treff[-1] if treff else "andre"] += n
    assert set(ut) <= set(INNDELING[ind]), (set(ut) - set(INNDELING[ind]))
    # Områder som ikke hadde egne tall (nasjonalterritoriene Aysén og Magallanes i 1932) mangler.
    return {slug(o): {k: n for k, n in q.items() if n} for o, q in ut.items()}


def bygg_president():
    ut = []
    for y, (dato, fil, kand, ind) in VALG.items():
        tab = les(y) if ind else []
        kl = list(kand.values()) if isinstance(kand, dict) else kand
        nokler = [(slug(n), mer[0]) for n, _, _, mer in kl if mer]
        prov = [omraader(t, nokler, ind) for t in tab]
        if fil:
            f = next(m for m in maler(RAW / f"wiki/en/{fil}.txt") if stemmer(m))
            v, v2 = stemmer(f), stemmer(f, "_2")
            if y < 1989:
                v2 = {}  # kongressen valgte mellom de to øverste
            v = {k: v[k] for k in v}
            stem = {slug(c[0]): v[nr] for nr, c in kand.items()}
            stem2 = {slug(c[0]): v2[nr] for nr, c in kand.items() if nr in v2}
            g, u, m = sum(v.values()), tall(f.get("invalid")) + tall(f.get("blank")), tall(f["electorate"])
            g2, u2 = sum(v2.values()), tall(f.get("invalid2")) + tall(f.get("blank2"))
        else:
            def runde(t):
                s = defaultdict(int)
                for o, r in t.items():
                    if not HOPP.match(o):
                        for n, x in r.items():
                            s["u" if re.match(r"(Votos (nulos|en)|Nulo|Blanco)", n) else "t" if n.startswith("Total") else next((k for k, p in reversed(nokler) if re.search(rf"\b{re.escape(p)}\b", n)), "andre")] += x
                u = s.pop("u")
                s.pop("t", 0)
                return s, u
            stem, u = runde(tab[0])
            stem2, u2 = runde(tab[1]) if len(tab) > 1 else ({}, 0)
            g, m, g2 = sum(stem.values()), MANNTALL[y], sum(stem2.values())
        cands = [{"k": slug(n), "n": n, "p": p, "l": l, "v": stem[slug(n)], **({"v2": stem2[slug(n)]} if stem2.get(slug(n)) else {})} for n, p, l, _ in kl]
        e = valgpost(str(y), dato, cands, g, u, m, (g2, u2, m) if stem2 else None)
        if y in (1999, 2005, 2009):
            e["label"] = {1999: "1999/2000", 2005: "2005/06", 2009: "2009/10"}[y]
        if ind:
            e["inndeling"] = ind
            e["prov"] = prov[0]
            if stem2:
                e["prov2"] = prov[1]
        ut.append(e)
    return ut


if __name__ == "__main__":
    valg, bd, omr, navn, ps = bygg_kammer()
    pres = bygg_president()
    skriv(UT, "chile.json", {"parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in GRUPPER.items()}, "order": list(GRUPPER), "circles": navn, "elections": valg, "byDistrict": bd, "partiseter": ps})
    skriv(UT, "omrader.json", omr)
    blank = [{"id": f"p{e['id']}", "t": "president", "date": e["date"], "b": round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 2)} for e in pres] + [
        {"id": f"d{e['id']}", "t": "deputert", "date": e["date"], "b": round(e["blank"] / e["voters"] * 100, 2)} for e in valg]
    skriv(UT, "president.json", {"parties": {k: {"name": n, "color": c} for k, (n, c) in PPARTI.items()}, "elections": pres, "blank": sorted(blank, key=lambda q: (q["date"], q["id"])), "vdem": bygg_vdem(RAW, 1833),
                                 "inndeling": {k: {slug(p): slug(o) for o, l in v.items() for p in l.split("|")} for k, v in INNDELING.items()}, "prov": {slug(o): o for v in INNDELING.values() for o in v}})
    for e in valg:
        print(e["id"], e["seatsTotal"], e["valid"], e["turnout"], round(e["blank"] / e["voters"] * 100, 1), e["seats"], len(e["lists"]), ps[e["id"]])
    for e in pres:
        print(e["id"], e["turnout"], round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 1), [(c["n"], round(c["v"] / e["valid"] * 100, 1), c.get("v2")) for c in e["cands"]], e["other"], len(e["prov"]),
              [round(sum(p.get(c["k"], 0) for p in e["prov"].values()) / c["v"], 3) for c in e["cands"]] if e["prov"] else "", [round(sum(p.get(c["k"], 0) for p in e["prov2"].values()) / c["v2"], 3) for c in e["cands"] if c.get("v2")] if e.get("prov2") else "")
