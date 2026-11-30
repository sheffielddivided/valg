#!/usr/bin/env python3
"""Bygger land/spania/data/spania.json fra rådata i data/spania/raw/.

* 1989–2026: stemmer per liste og provins (MiCongreso / Infoelectoral). Listene beholdes
  som de er i fordelingen, og grupperes i partifamilier for visning.
* 1977–1986: landstall fra ParlGov.
* Mandatene per provins beregnes etter valgloven (LOREG): 350 mandater, Ceuta og Melilla
  ett hver, minst to per provins og resten etter folketall (største brøk). Innen hver
  provins brukes d'Hondt mellom lister med minst 3 % av de gyldige stemmene (inkl. blanke).
  Resultatet kontrolleres mot de faktiske mandattallene i tests/spania.test.mjs.

Kjør: python3 scripts/spania/hent_data.py && python3 scripts/spania/bygg_data.py
"""
import csv
import json
import pathlib
import re
import unicodedata
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "spania" / "raw"
OUT = ROOT / "land" / "spania" / "data"

FAMILIES = {
    # nøkkel: (navn, kort, farge)
    "BILDU": ("EH Bildu (HB, Amaiur)", "Bildu", "#4c9a8f"),
    "CUP": ("CUP", "CUP", "#d9c300"),
    "IU": ("Izquierda Unida / PCE", "IU", "#a3171a"),
    "POD": ("Podemos og allierte", "Podemos", "#6b2e7f"),
    "SUMAR": ("Sumar / FA", "Sumar", "#e51c55"),
    "MASPAIS": ("Más País / Compromís", "MP", "#0fd3a8"),
    "BNG": ("BNG", "BNG", "#6fb2dc"),
    "ERC": ("ERC", "ERC", "#f5b51c"),
    "PSOE": ("PSOE", "PSOE", "#e30613"),
    "PSP": ("PSP", "PSP", "#c45a5a"),
    "PNV": ("EAJ-PNV", "PNV", "#008135"),
    "EA": ("Eusko Alkartasuna", "EA", "#77b13b"),
    "JUNTS": ("CiU / Junts", "Junts", "#20c0b2"),
    "CC": ("Coalición Canaria", "CC", "#f6d500"),
    "PA": ("Andalucistas / Adelante Andalucía", "And.", "#3a9a52"),
    "REG": ("Andre regionale lister", "Reg.", "#8aa070"),
    "UCD": ("UCD", "UCD", "#2e7d32"),
    "CDS": ("CDS", "CDS", "#77a832"),
    "UPYD": ("UPyD", "UPyD", "#e3007f"),
    "CS": ("Ciudadanos", "Cs", "#ff7a00"),
    "PP": ("PP (AP til 1989)", "PP", "#1d84ce"),
    "UPN": ("UPN / Navarra Suma", "UPN", "#2a52a0"),
    "VOX": ("Vox", "Vox", "#63be21"),
    "SALF": ("Se Acabó La Fiesta", "SALF", "#7d5a46"),
    "PACMA": ("PACMA", "PACMA", "#a9b200"),
    "andre": ("Andre", "Andre", "#9a9a9a"),
}
ORDER = list(FAMILIES)


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[.\s]+", " ", s).strip()


def family(label, year):
    L = norm(label)
    t = L.replace(" ", "")
    if year == "2026" and L == "FA":
        return "SUMAR"
    if t in ("AIC", "TC-PNC"):  # forløpere til Coalición Canaria
        return "CC"
    if t in ("IC-V",):
        return "IU"
    if t.startswith("EA-"):
        return "EA"
    if t.startswith("MPAIS"):
        return "MASPAIS"
    if t in REGIONAL:
        return "REG"
    if "PSOE" in t or t.startswith("PSC") or "PSDEG" in t:
        return "PSOE"
    if "UPN" in t or t == "NA+":
        return "UPN"
    if t in ("PP", "AP", "AP-PDP-PL") or t.startswith("PP-") or t.startswith("PP+") or "PARTIDOPOPULAR" in t:
        return "PP"
    if "VOX" in t:
        return "VOX"
    if t in ("CS", "C'S") or "CIUDADANOS" in t:
        return "CS"
    if "UPYD" in t:
        return "UPYD"
    if t == "CDS":
        return "CDS"
    if "SUMAR" in t and "PODEMOS" not in t:
        return "SUMAR"
    if "PODEMOS" in t or "PODEM" in t or t.startswith("ENCOMU") or t.startswith("ECP") or "ENMAREA" in t:
        return "POD"
    if "MASPAIS" in t or "MESCOMPROMIS" in t:
        return "MASPAIS"
    if "COMPROMIS" in t:  # Compromís alene er et valensiansk regionalparti
        return "REG"
    if t.startswith("IU") or t.startswith("I-U") or "ICV" in t or t == "PCE":
        return "IU"
    if "ERC" in t or "ESQUERRA" in t:
        return "ERC"
    if t in ("CIU", "DL", "CDC") or "JXCAT" in t or "JUNTS" in t:
        return "JUNTS"
    if "PNV" in t:
        return "PNV"
    if "BILDU" in t or t in ("HB", "AMAIUR", "EH"):
        return "BILDU"
    if t == "EA":
        return "EA"
    if "BNG" in t:
        return "BNG"
    if t.startswith("CC") or t.startswith("CCA"):
        return "CC"
    if t.startswith("CUP"):
        return "CUP"
    if t == "PA" or "ANDALUCIS" in t or "ADELANTEANDALUC" in t:
        return "PA"
    if t == "SALF":
        return "SALF"
    if "PACMA" in t:
        return "PACMA"
    if t in ("PAR", "CHA", "UV", "PRC", "TERUELEXISTE", "TE", "NC", "GBAI", "NA-BAI", "GEROABAI", "FORO", "BLOC", "ARALAR",
             "NC-BC", "CA", "EE", "UPL") or t.startswith("NC-") or t.startswith("NA-BAI") or "GEROA" in t:
        return "REG"
    return "andre"


# Regionale og lokale lister (normalisert, uten mellomrom).
REGIONAL = {"CG", "PSG-EG", "UA", "UPCA", "PAP", "PGC", "PSPC", "PRIOJANO", "CDN", "PSM-ENE", "PSM-EN", "BLM", "GIL",
            "ARALAR-ZUTIK", "IDES", "UNITATPERLESILLES", "CABALLAS", "FAC", "MES", "NOS", "CPM", "NCA", "PPSO", "XAV",
            "¡TERUELEXISTE!", "TERUELEXISTE!", "EXISTE", "SY", "CEU", "EXU", "PSM-EN,EU,EV,ER"}

PARLGOV = {"PSOE": "PSOE", "AP-P": "PP", "UCD": "UCD", "PCE|IU": "IU", "CiU": "JUNTS", "CDC|JxCat": "JUNTS",
           "PNV": "PNV", "HB": "BILDU", "CDS": "CDS", "Cs": "CS", "UPyD": "UPYD", "P": "POD", "ECP": "POD",
           "C|AV": "POD", "EM|GCE": "POD", "Vox": "VOX", "ERC": "ERC", "BNG": "BNG", "CC": "CC", "PSP": "PSP",
           "PA": "PA", "EA": "EA", "MP": "MASPAIS", "AIC": "CC", "ICV": "IU", "EHB": "BILDU", "Equo": "MASPAIS", "NA+": "UPN", "UPN": "UPN", "CUP": "CUP", "EH-B": "BILDU"}

PARLGOV_REG = {"PAR", "UV", "EE", "UCDCC", "CA", "Bai", "GBai", "TE", "PRC", "FAC", "NC", "CHA", "UPL"}

ELECTIONS = [("1989", "espana_1989", "1989-10-29"), ("1993", "espana_1993", "1993-06-06"),
             ("1996", "espana_1996", "1996-03-03"), ("2000", "espana_2000", "2000-03-12"),
             ("2004", "espana_2004", "2004-03-14"), ("2008", "espana_2008", "2008-03-09"),
             ("2011", "espana_2011", "2011-11-20"), ("2015", "espana_2015", "2015-12-20"),
             ("2016", "espana_2016", "2016-06-26"), ("2019A", "espana_2019_abril", "2019-04-28"),
             ("2019N", "espana_2019_noviembre", "2019-11-10"), ("2023", "espana_2023", "2023-07-23"),
             ("2026", "espana_2026_prov", "2026-11-29")]
LABELS = {"2019A": "apr. 2019", "2019N": "nov. 2019"}

# MiCongreso-navn -> INE-provinskode (som i kartet).
PROV_CODE = {
    "Araba": "01", "Albacete": "02", "Alicante": "03", "Almería": "04", "Ávila": "05", "Badajoz": "06",
    "Baleares": "07", "Barcelona": "08", "Burgos": "09", "Cáceres": "10", "Cádiz": "11", "Castellón": "12",
    "Ciudad Real": "13", "Córdoba": "14", "A Coruña": "15", "Cuenca": "16", "Girona": "17", "Granada": "18",
    "Guadalajara": "19", "Gipuzkoa": "20", "Huelva": "21", "Huesca": "22", "Jaén": "23", "León": "24",
    "Lleida": "25", "La Rioja": "26", "Lugo": "27", "Madrid": "28", "Málaga": "29", "Murcia": "30",
    "Navarra": "31", "Ourense": "32", "Asturias": "33", "Palencia": "34", "Las Palmas": "35",
    "Pontevedra": "36", "Salamanca": "37", "SC de Tenerife": "38", "Cantabria": "39", "Segovia": "40",
    "Sevilla": "41", "Soria": "42", "Tarragona": "43", "Teruel": "44", "Toledo": "45", "Valencia": "46",
    "Valladolid": "47", "Bizkaia": "48", "Zamora": "49", "Zaragoza": "50", "Ceuta": "51", "Melilla": "52",
}


def main():
    src = json.loads((RAW / "micongreso_data.json").read_text(encoding="utf-8"))
    pg = defaultdict(list)
    with open(RAW / "parlgov_esp.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["election_type"] == "parliament" and r["election_date"] >= "1977":
                pg[r["election_date"]].append(r)

    elections = []
    for date in sorted(pg):
        if date >= "1989":
            continue
        e = {"id": date[:4], "label": date[:4], "date": date, "detailed": False, "votesPct": {}, "seats": {}}
        for r in pg[date]:
            fam = PARLGOV.get(r["party_name_short"], "REG" if r["party_name_short"] in PARLGOV_REG else "andre")
            e["votesPct"][fam] = round(e["votesPct"].get(fam, 0) + float(r["vote_share"] or 0), 2)
            if int(r["seats"] or 0):
                e["seats"][fam] = e["seats"].get(fam, 0) + int(r["seats"])
        assert sum(e["seats"].values()) == 350, date
        elections.append(e)

    regions, provinces = {}, {}
    labels_family = {}
    for eid, key, date in ELECTIONS:
        v = src[key]
        for ca, provs in v["circunscripciones"].items():
            for p in provs:
                regions[PROV_CODE[p]] = ca
                provinces[PROV_CODE[p]] = p
        prov = {}
        for p, res in v["resultados"].items():
            code = PROV_CODE[p]
            lists = {lab: n for lab, n in res.items() if n}
            for lab in lists:
                labels_family[f"{eid}|{lab}"] = family(lab, eid[:4])
            prov[code] = {"lists": lists, "blank": v["blancos"].get(p, 0), "null": v["nulos"].get(p, 0),
                          "population": v["ultimo_censo"][p]}
        fact = None
        if date in pg:
            fact = {}
            for r in pg[date]:
                f = PARLGOV.get(r["party_name_short"], "REG" if r["party_name_short"] in PARLGOV_REG else "andre")
                if int(r["seats"] or 0):
                    fact[f] = fact.get(f, 0) + int(r["seats"])
        elections.append({"id": eid, "label": LABELS.get(eid, eid), "date": date, "detailed": True,
                          "provisional": key.endswith("_prov"), "provinces": prov, "factSeats": fact})

    # Kontroll i ParlGov-årene: mandater beregnes i JS-testen; her sjekker vi bare dekningen.
    unmapped = defaultdict(int)
    for e in elections:
        if e["detailed"]:
            for p in e["provinces"].values():
                tot = sum(p["lists"].values()) + p["blank"]
                for lab, n in p["lists"].items():
                    if labels_family[f"{e['id']}|{lab}"] == "andre" and n / tot >= 0.03:
                        unmapped[(e["id"], lab)] = max(unmapped[(e["id"], lab)], round(n / tot * 100, 1))
    if unmapped:
        print("Lister over 3 % i en provins som havner under «andre»:")
        for (y, lab), pct in sorted(unmapped.items()):
            print(f"  {y} {lab}: {pct} %")

    out = {
        "source": "MiCongreso / Infoelectoral (1989–2026), ParlGov (1977–1986).",
        "families": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in FAMILIES.items()},
        "order": ORDER,
        "listFamily": labels_family,
        "provinces": provinces,
        "regions": regions,
        "elections": elections,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "spania.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev spania.json ({(OUT / 'spania.json').stat().st_size // 1024} kB, {len(elections)} valg)")


if __name__ == "__main__":
    main()
