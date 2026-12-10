#!/usr/bin/env python3
"""Bygger land/portugal/data/portugal.json og kommuner.json.

* Valgkretser 1976–2025 (18 valg): CNEs offisielle resultatkart i regnearkformat. To oppsett: til og med 2015
  er kretsene rader og partiene kolonner (antall, prosent, mandater), fra 2019 er det omvendt. Landstallene er
  summen av kretsene og kontrolleres mot totalraden der den finnes.
* Kommuner 2009–2025 (7 valg): MAIs resultatsider, én JSON-fil per kommune (concelho).

Listene beholdes på listenivå (forkortelsene på stemmeseddelen) og knyttes til en partigruppe som kan følges
over tid. Valgallianser regnes til partiet som leder dem (AD, PàF og AD 2024–25 til PSD, FRS til PS, APU og CDU
til PCP); UDP og PSR, som dannet Bloco de Esquerda i 1999, regnes til BE.

Kjør: python3 scripts/portugal/hent_data.py && python3 scripts/portugal/bygg_data.py
"""
import json
import pathlib
import re

import openpyxl
import xlrd

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "portugal" / "raw"
OUT = ROOT / "land" / "portugal" / "data"

DATES = {"1976": "1976-04-25", "1979": "1979-12-02", "1980": "1980-10-05", "1983": "1983-04-25", "1985": "1985-10-06",
         "1987": "1987-07-19", "1991": "1991-10-06", "1995": "1995-10-01", "1999": "1999-10-10", "2002": "2002-03-17",
         "2005": "2005-02-20", "2009": "2009-09-27", "2011": "2011-06-05", "2015": "2015-10-04", "2019": "2019-10-06",
         "2022": "2022-01-30", "2024": "2024-03-10", "2025": "2025-05-18"}
SEATS = lambda y: 263 if y == "1976" else 250 if int(y) < 1991 else 230  # noqa: E731
MUN_YEARS = ["2009", "2011", "2015", "2019", "2022", "2024", "2025"]

# Valgkretsene. Distriktene har samme nummer som i kommunekoden (DICO). Før 1979 var Azorene delt i tre kretser
# og Madeira-kretsen het Funchal.
CIRCLES = {"01": "Aveiro", "02": "Beja", "03": "Braga", "04": "Bragança", "05": "Castelo Branco", "06": "Coimbra",
           "07": "Évora", "08": "Faro", "09": "Guarda", "10": "Leiria", "11": "Lisboa", "12": "Portalegre", "13": "Porto",
           "14": "Santarém", "15": "Setúbal", "16": "Viana do Castelo", "17": "Vila Real", "18": "Viseu",
           "AC": "Azorene", "MA": "Madeira", "EU": "Europa", "FE": "Utenfor Europa",
           "AH": "Angra do Heroísmo", "HO": "Horta", "PD": "Ponta Delgada"}
CIRCLE_OF_NAME = {v: k for k, v in CIRCLES.items() if len(k) == 2 and k.isdigit()}
CIRCLE_OF_NAME.update({"Açores": "AC", "RA Açores": "AC", "Madeira": "MA", "RA Madeira": "MA", "Funchal": "MA",
                       "Europa": "EU", "Fora da Europa": "FE", "Angra do Heroísmo": "AH", "Horta": "HO",
                       "Ponta Delgada": "PD"})

# Rettelser i regnearkene. Mandatene er kontrollert mot totalraden. Stemmetallene er rettet der kretsens prosent
# viser hvilket tall som er feil, og rettelsen gjør summen lik totalraden.
CORRECTIONS = {
    # 1983: regnearket gir PS ett mandat i Fora da Europa (6,5 %); kretsen valgte PSD og CDS, og totalraden har 101 for PS.
    ("1983", "FE", "PS"): 0,
}
VOTE_CORRECTIONS = {
    ("1979", "EU", "UDP"): 1391,      # 2391 i fila, 3,3 % i kretsen; totalraden 130 842
    ("1983", "15", "CDS"): 20578,     # 20 378 i fila, 5,14 % i kretsen; totalraden 716 705
    ("1985", "AC", "PPD/PSD"): 50137,  # 50 173 i fila; totalraden 1 732 288
    ("1985", "FE", "PRD"): 1131,      # 1 113 i fila, 3,33 %; totalraden 1 038 893
    ("1985", "01", "PSR"): 2204,      # 2 024 i fila, 0,63 %; totalraden 35 238
}

PARTIES = {
    "PCP": ("Kommunistpartiet (PCP; APU 1979–85, CDU fra 1987)", "PCP", "#c8102e"),
    "BE": ("Venstreblokken (BE; UDP og PSR før 1999)", "BE", "#7a1631"),
    "L": ("Livre", "Livre", "#8db33a"),
    "PAN": ("Mennesker–dyr–natur (PAN)", "PAN", "#0e8a83"),
    "PS": ("Sosialistpartiet (PS; FRS i 1980)", "PS", "#e2498a"),
    "PRD": ("Det demokratiske fornyelsespartiet (PRD)", "PRD", "#3f8f5a"),
    "PSN": ("Partiet for nasjonal solidaritet (PSN)", "PSN", "#a67c52"),
    "JPP": ("Juntos pelo Povo (JPP)", "JPP", "#6f5aa6"),
    "OTH": ("Andre", "Andre", "#9a9a9a"),
    "PSD": ("Sosialdemokratene (PSD; AD 1979–80, PàF 2015, AD 2024–25)", "PSD", "#f08a24"),
    "CDS": ("CDS–Folkepartiet (når det stiller alene)", "CDS", "#1f6fb2"),
    "IL": ("Liberalt initiativ (IL)", "IL", "#00a9e0"),
    "CH": ("Chega", "Chega", "#1b2a5e"),
}
ORDER = list(PARTIES)


def group(acr):
    """Listens forkortelse -> partigruppe."""
    a = re.sub(r"\s+", "", acr.upper())
    if a in ("AD", "PPD", "PSD") or a.startswith("PPD/PSD"):
        return "PSD"
    if a in ("CDS", "CDS/PP", "CDS-PP", "CDS-PP.PPM", "PP"):
        return "CDS"
    if a in ("PS", "FRS"):
        return "PS"
    if a in ("PCP", "APU", "CDU", "PCP/PEV", "PCP-PEV"):
        return "PCP"
    if a in ("B.E.", "BE", "UDP", "PSR", "UDP/PSR"):
        return "BE"
    if a in ("L", "L/TDA", "LIVRE"):
        return "L"
    return a if a in ("PRD", "CH", "IL", "PAN", "PSN", "JPP") else "OTH"


def num(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return v
    s = str(v).strip()
    if s in ("", "-", "–", "c.r."):
        return None
    try:
        return float(s.replace(" ", "").replace(",", "."))
    except ValueError:
        return None


def sheet(path):
    if path.suffix == ".xls":
        sh = xlrd.open_workbook(path).sheet_by_index(0)
        return [sh.row_values(i) for i in range(sh.nrows)]
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    return [list(r) for r in ws.iter_rows(values_only=True)]


def legend(R):
    """Partinavnene i forklaringen under tabellen: «PS – Partido Socialista» eller «PS= Partido Socialista»."""
    out = {}
    for r in R:
        s = str(r[0] if r[0] not in (None, "") else (r[1] if len(r) > 1 else "") or "").strip()
        m = re.match(r"^([A-Z][\w./()\-]*(?:\s\(?[\w-]+\)?)?)\s*(?:=|–|-)\s+(.{4,})$", s)
        if m and not s.startswith(("INSC", "MD", "Md", "md", "%")):
            out[re.sub(r"\s+", "", m[1])] = m[2].strip()
    return out


def parse_rows(R):
    """Regnearket -> {'circles': [{code, el, vo, blank, null, v, s}], 'total': {v, s} eller None}."""
    head_b = next((i for i, r in enumerate(R) if str(r[0] or "").strip() == "Círculo"), None)
    if head_b is not None:
        return parse_b(R, head_b)
    head_a = next(i for i, r in enumerate(R) if any(str(c or "").strip() == "Círculos Eleitorais" for c in r))
    return parse_a(R, head_a)


def parse_a(R, i):
    head, sub = R[i], R[i + 1]
    start = next(j for j, c in enumerate(head) if str(c or "").strip() == "Círculos Eleitorais")
    special, parties = {}, []
    for j, c in enumerate(head):
        lab = str(c or "").strip()
        if not lab or j <= start:
            continue
        if lab == "Inscritos":
            special["el"] = j
        elif lab.startswith("Votantes"):
            special["vo"] = j
        elif lab in ("Votos Brancos", "Brancos"):
            special["blank"] = j
        elif lab in ("Votos Nulos", "Nulos"):
            special["null"] = j
        elif lab.startswith("Brancos e Nulos"):
            special["bn"] = j
        elif not lab.startswith("Número total"):
            md = next((k for k in range(j + 1, min(j + 4, len(sub))) if str(sub[k] or "").strip().lower() == "md"), None)
            parties.append((re.sub(r"\s+", "", lab), j, md))
    circles, total = [], None
    for r in R[i + 2:]:
        r = list(r) + [None] * (len(head) - len(r))
        first = r[start]
        name = str((r[start + 1] if isinstance(first, (int, float)) else first) or "").strip()
        if not name:
            continue
        o = {"v": {}, "s": {}}
        for lab, j, md in parties:
            v, s = num(r[j]), num(r[md]) if md is not None else None
            if v:
                o["v"][lab] = int(v)
            if s:
                o["s"][lab] = int(s)
        if name.lower().startswith("totai"):
            total = o
            continue
        if name not in CIRCLE_OF_NAME:
            continue
        o.update(code=CIRCLE_OF_NAME[name], el=num(r[special["el"]]), vo=num(r[special["vo"]]))
        for k in ("blank", "null", "bn"):
            if k in special:
                o[k] = num(r[special[k]])
        circles.append(o)
    return {"circles": circles, "total": total}


def parse_b(R, i):
    names = R[i + 1]
    tcol = next((j for j in range(len(R[i])) if "Total" in (str(R[i][j] or "").strip(), str(names[j] if j < len(names) else "").strip())), None)
    cols = {j: str(names[j]).strip() for j in range(2, len(names)) if names[j] not in (None, "") and j != tcol}
    allc = {**cols, **({tcol: "Total"} if tcol is not None else {})}
    out = {j: {"v": {}, "s": {}} for j in allc}
    cur = None
    for r in R[i + 2:]:
        lab = str(r[0] or "").strip()
        sub = str(r[1] or "").strip().lower() if len(r) > 1 else ""
        if lab.startswith(("% ", "%–", "% –", "% -", "INSC")):
            break
        if lab:
            cur = re.sub(r"\s+", "", lab) if not lab.startswith(("Inscritos", "Votantes", "Abstenção", "Brancos", "Nulos", "Votos Val")) else lab
        if not cur:
            continue
        for j in allc:
            v = num(r[j]) if j < len(r) else None
            o = out[j]
            if cur == "Inscritos":
                o["el"] = v
            elif cur.startswith("Votantes") and sub.startswith("n"):
                o["vo"] = v
            elif cur == "Brancos" and sub.startswith("n"):
                o["blank"] = v
            elif cur == "Nulos" and sub.startswith("n"):
                o["null"] = v
            elif cur.startswith(("Abstenção", "Votos Val", "Votantes", "Brancos", "Nulos")):
                pass
            elif sub.startswith("n") and v:
                o["v"][cur] = int(v)
            elif sub == "md" and v:
                o["s"][cur] = int(v)
    circles = []
    for j, name in cols.items():
        o = out[j]
        o["code"] = CIRCLE_OF_NAME[name]
        circles.append(o)
    total = out.get(tcol) if tcol is not None else None
    return {"circles": circles, "total": total}


def gallagher(votes, seats):
    V, S = sum(votes.values()), sum(seats.values())
    keys = set(votes) | set(seats)
    return (sum(((votes.get(k, 0) / V - seats.get(k, 0) / S) * 100) ** 2 for k in keys) / 2) ** 0.5


def national():
    elections, by_district = [], {}
    for y, date in DATES.items():
        path = next(p for p in (RAW / "cne").glob(f"{y}.*"))
        R = sheet(path)
        names = legend(R)
        p = parse_rows(R)
        circles = p["circles"]
        for (cy, cc, party), val in CORRECTIONS.items():
            if cy == y:
                c = next(c for c in circles if c["code"] == cc)
                if val:
                    c["s"][party] = val
                else:
                    c["s"].pop(party, None)
        for (cy, cc, party), val in VOTE_CORRECTIONS.items():
            if cy == y:
                c = next(c for c in circles if c["code"] == cc)
                assert party in c["v"], (y, cc, party)
                c["v"][party] = val
        lv, ls = {}, {}
        for c in circles:
            for k, n in c["v"].items():
                lv[k] = lv.get(k, 0) + n
            for k, n in c["s"].items():
                ls[k] = ls.get(k, 0) + n
        assert sum(ls.values()) == SEATS(y), (y, sum(ls.values()))
        for c in circles:
            assert set(c["s"]) <= set(c["v"]), (y, c["code"], c["s"])
        if p["total"]:
            tv, ts = p["total"]["v"], p["total"]["s"]
            bad = [k for k in set(lv) | set(tv) if abs(lv.get(k, 0) - tv.get(k, 0)) > 2]
            if bad:
                print(f"  {y}: kretsene og totalen avviker for {', '.join(f'{k} {lv.get(k, 0)}/{tv.get(k, 0)}' for k in bad)}")
            bad = [k for k in set(ls) | set(ts) if ls.get(k, 0) != ts.get(k, 0)]
            assert not bad, (y, bad, ls, ts)
        dom = [c for c in circles if c["code"] not in ("EU", "FE")]
        el = sum(c["el"] or 0 for c in circles)
        vo = sum(c["vo"] or 0 for c in circles)
        el_d, vo_d = sum(c["el"] or 0 for c in dom), sum(c["vo"] or 0 for c in dom)
        votes, seats = {}, {}
        for k, n in lv.items():
            votes[group(k)] = votes.get(group(k), 0) + n
        for k, n in ls.items():
            seats[group(k)] = seats.get(group(k), 0) + n
        lists = {k: {"n": names.get(k, k), "g": group(k)} for k in sorted(lv, key=lambda k: -lv[k])}
        valid = sum(lv.values())
        elections.append({
            "year": int(y), "id": y, "date": date, "seatsTotal": SEATS(y), "electorate": int(el), "voters": int(vo),
            "valid": valid, "turnout": round(vo / el * 100, 2), "turnoutHome": round(vo_d / el_d * 100, 2),
            "votes": votes, "seats": seats, "gallagher": round(gallagher(lv, ls), 3),
            "lists": [[k, lists[k]["n"], lists[k]["g"], lv[k], ls.get(k, 0)] for k in lists],
        })
        by_district[y] = {c["code"]: {"v": c["v"], "s": c["s"], "el": int(c["el"] or 0), "vo": int(c["vo"] or 0)}
                          for c in circles}
        print(f"{y}: {len(circles)} kretser, {SEATS(y)} seter, {len(lv)} lister, Gallagher {gallagher(lv, ls):.2f},"
              f" deltakelse {vo / el * 100:.1f} % (i Portugal {vo_d / el_d * 100:.1f} %)")
    return elections, by_district


def circle_of(dico):
    d = dico[:2]
    return "MA" if d in ("31", "32") else "AC" if d.startswith("4") else d


def municipalities(elections):
    out = {}
    for y in MUN_YEARS:
        raw = json.loads((RAW / "mai" / f"{y}.json").read_text(encoding="utf-8"))
        res = {}
        for c, d in raw.items():
            v = {}
            for k, n in d["v"].items():
                g = group(k)
                v[g] = v.get(g, 0) + n
            res[c] = {"n": d["n"].replace(" (R.A.A)", "").replace(" (R.A.M.)", ""), "d": circle_of(c), "v": v,
                      "el": d["el"], "vo": d["vo"]}
        out[y] = res
        e = next(e for e in elections if e["id"] == y)
        tot = sum(sum(r["v"].values()) for r in res.values())
        print(f"  kommuner {y}: {len(res)}, {tot:,} gyldige stemmer ({tot / e['valid'] * 100:.1f} % av alle, uten utlandet)")
    return out


def main():
    elections, by_district = national()
    mun = municipalities(elections)
    OUT.mkdir(parents=True, exist_ok=True)
    data = {"parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in PARTIES.items()}, "order": ORDER,
            "circles": CIRCLES, "elections": elections, "byDistrict": by_district}
    (OUT / "portugal.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(mun, ensure_ascii=False, separators=(",", ":")))
    print("Skrev portugal.json og kommuner.json")


if __name__ == "__main__":
    main()
