"""Bygger land/brasil/data/{brasil,omrader,president}.json.

- Deputertkammeret 1998–2026 per delstat: TSEs valgfiler (utdragene fra trekk_ut.py i data/brasil/raw/uttrekk/).
- Presidentvalgene 1994 og 2002–2026: TSE. 1945–1989 og 1998: engelske Wikipedia (delstatene fra 1989).
- Blanke og ugyldige stemmer 1945–1990: Wikipedia, etter Nohlen. V-Dems indekser fra Our World in Data.
Kjør: python3 scripts/brasil/bygg_data.py
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROT / "scripts/brasil"), str(ROT / "scripts")]
from trekk_ut import liste
from byggefelles import bygg_vdem, maler, skriv, slug, stemmer, tall, valgpost

RAW = ROT / "data/brasil/raw"
UT = ROT / "land/brasil/data"
STATER = {"AC": "Acre", "AL": "Alagoas", "AM": "Amazonas", "AP": "Amapá", "BA": "Bahia", "CE": "Ceará", "DF": "Distrito Federal", "ES": "Espírito Santo", "GO": "Goiás", "MA": "Maranhão", "MG": "Minas Gerais", "MS": "Mato Grosso do Sul", "MT": "Mato Grosso", "PA": "Pará", "PB": "Paraíba", "PE": "Pernambuco", "PI": "Piauí", "PR": "Paraná", "RJ": "Rio de Janeiro", "RN": "Rio Grande do Norte", "RO": "Rondônia", "RR": "Roraima", "RS": "Rio Grande do Sul", "SC": "Santa Catarina", "SE": "Sergipe", "SP": "São Paulo", "TO": "Tocantins"}
VALG = {1998: "1998-10-04", 2002: "2002-10-06", 2006: "2006-10-01", 2010: "2010-10-03", 2014: "2014-10-05", 2018: "2018-10-07", 2022: "2022-10-02", 2026: "2026-10-04"}

# Gruppene fra venstre mot høyre: (navn, kortnavn, farge).
GRUPPER = {
    "PSOL": ("Partido Socialismo e Liberdade", "PSOL", "#f2b705"),
    "PCDOB": ("Partido Comunista do Brasil", "PCdoB", "#8f1d14"),
    "PT": ("Arbeiderpartiet (PT)", "PT", "#d7332b"),
    "PDT": ("Partido Democrático Trabalhista", "PDT", "#c26a4a"),
    "PSB": ("Partido Socialista Brasileiro", "PSB", "#f08c3a"),
    "PV": ("Partido Verde", "PV", "#5a9a3c"),
    "MDB": ("(P)MDB", "MDB", "#2e8b57"),
    "PSDB": ("Partido da Social Democracia Brasileira", "PSDB", "#3a7fc4"),
    "PSD": ("Partido Social Democrático", "PSD", "#b58a2f"),
    "PTB": ("Partido Trabalhista Brasileiro", "PTB", "#7d6b58"),
    "PP": ("Progressistas (PPB/PP)", "PP", "#6fb3dd"),
    "REP": ("Republicanos (tidligere PRB)", "REP", "#4c5fa8"),
    "DEM": ("PFL, DEM og União Brasil", "DEM/UNIÃO", "#1f9e9e"),
    "PSL": ("Partido Social Liberal", "PSL", "#8a7ab8"),
    "PL": ("Partido Liberal (PL/PR)", "PL", "#27406f"),
    "OTH": ("Andre partier", "Andre", "#a8a39a"),
}
FAST = {"50": "PSOL", "65": "PCDOB", "13": "PT", "12": "PDT", "40": "PSB", "43": "PV", "15": "MDB", "45": "PSDB", "11": "PP", "22": "PL"}


def gruppe(y, nr):
    """Partinumrene gjenbrukes, så noen av dem gjelder bare i enkelte år."""
    if nr in FAST:
        return FAST[nr]
    if nr == "25" and y <= 2018 or nr == "44" and y >= 2022:
        return "DEM"
    if nr == "55" and y >= 2014:
        return "PSD"
    if nr == "14" and y <= 2022:
        return "PTB"
    if nr == "10" and y >= 2006:
        return "REP"
    return "PSL" if nr == "17" and y <= 2018 else "OTH"


def bygg_kammer():
    valg, bd, omr = [], {}, {}
    for y, dato in VALG.items():
        k = json.loads((RAW / f"uttrekk/{y}.json").read_text())["kammer"]
        st, se, navn = defaultdict(int), defaultdict(int), {}
        kr, om = {}, {}
        for uf in sorted(k):
            d = k[uf]
            v = {nr: p["nom"] + p["leg"] for nr, p in d["partier"].items() if p["nom"] + p["leg"]}
            s = {nr: p["s"] for nr, p in d["partier"].items() if p["s"]}
            assert sum(s.values()) == d["vagas"] and set(s) <= set(v), (y, uf)
            lister = {nr: liste(d["partier"][nr], nr) for nr in v}
            # Lister med flere partier får et løpenummer i delstaten; partier alene står ikke i «k».
            felles = sorted({l for l in lister.values() if sum(q == l for q in lister.values()) > 1})
            kr[uf] = {"v": v, "s": s, "el": d["el"], "vo": d["vo"], "b": d["vo"] - sum(v.values()),
                      "k": {nr: felles.index(l) + 1 for nr, l in lister.items() if l in felles},
                      "p": {nr: d["partier"][nr]["pers"] for nr in v if d["partier"][nr].get("pers")}}
            g = defaultdict(int)
            for nr, n in v.items():
                st[nr] += n
                g[gruppe(y, nr)] += n
                navn[nr] = d["partier"][nr]["sg"]
            for nr, n in s.items():
                se[nr] += n
            om[uf] = {"n": STATER[uf], "d": uf, "v": dict(g), "el": d["el"], "vo": d["vo"]}
        lister = [[nr, navn[nr], gruppe(y, nr), st[nr], se[nr]] for nr in sorted(st, key=lambda n: -st[n])]
        votes, seats = defaultdict(int), defaultdict(int)
        for _, _, g, v, s in lister:
            votes[g] += v
            seats[g] += s
        el, vo = (sum(d[q] for d in kr.values()) for q in ("el", "vo"))
        gyldige = sum(st.values())
        valg.append({"year": y, "id": str(y), "date": dato, "seatsTotal": 513, "electorate": el, "voters": vo, "blank": vo - gyldige, "valid": gyldige,
                     "turnout": round(vo / el * 100, 2), "votes": dict(votes), "seats": {g: n for g, n in seats.items() if n}, "lists": lister})
        bd[str(y)], omr[str(y)] = kr, om
    return valg, bd, omr


# ---------- presidentvalgene ----------
PPARTI = {
    "PSD45": ("Partido Social Democrático (1945–65)", "#5a8f5a"), "UDN": ("União Democrática Nacional", "#3f6fae"), "PTB45": ("Partido Trabalhista Brasileiro (1945–65)", "#d7332b"),
    "PCB": ("Kommunistene (PCB)", "#8f1d14"), "PSP": ("Partido Social Progressista", "#c79a3a"), "PRP45": ("Partido de Representação Popular", "#4f5a45"),
    **{k: (GRUPPER[k][0], GRUPPER[k][2]) for k in ("PT", "PDT", "PSB", "PV", "PSOL", "MDB", "PSDB", "PSD", "PP", "PL", "PSL", "DEM")},
    "PRN": ("Partido da Reconstrução Nacional", "#1f9e9e"), "PPS": ("Partido Popular Socialista", "#b65b86"), "PRONA": ("PRONA", "#556b2f"), "NOVO": ("Partido Novo", "#ee7623"),
    "AVANTE": ("Avante", "#8a7ab8"), "MISSAO": ("Missão", "#c79a3a"), "REDE": ("Rede Sustentabilidade", "#2f8f8b"), "PATRI": ("Patriota", "#4f5a45"), "OTH": ("Andre", "#a8a39a"),
}
# Wikipedia-valgene: (dato, fil, {nr i malen: (navn, parti, etikett)}).
WIKI = {
    "1945": ("1945-12-02", "p1945", {1: ("Dutra", "PSD45", "PSD/PTB"), 2: ("Gomes", "UDN", "UDN"), 3: ("Fiúza", "PCB", "PCB")}),
    "1950": ("1950-10-03", "p1950", {1: ("Vargas", "PTB45", "PTB/PSP"), 2: ("Gomes", "UDN", "UDN"), 3: ("Machado", "PSD45", "PSD")}),
    "1955": ("1955-10-03", "p1955", {1: ("Kubitschek", "PSD45", "PSD/PTB"), 2: ("Távora", "UDN", "UDN"), 3: ("Barros", "PSP", "PSP"), 4: ("Salgado", "PRP45", "PRP")}),
    "1960": ("1960-10-03", "p1960", {1: ("Quadros", "UDN", "PTN/UDN"), 2: ("Lott", "PSD45", "PSD/PTB"), 3: ("Barros", "PSP", "PSP")}),
    "1989": ("1989-11-15", "p1989", {1: ("Collor", "PRN", "PRN"), 2: ("Lula", "PT", "PT"), 3: ("Brizola", "PDT", "PDT"), 4: ("Covas", "PSDB", "PSDB"), 5: ("Maluf", "PP", "PDS"), 6: ("Afif", "PL", "PL"), 7: ("Ulysses", "MDB", "PMDB")}),
    "1998": ("1998-10-04", "g1998", {1: ("Cardoso", "PSDB", "PSDB/PFL"), 2: ("Lula", "PT", "PT"), 3: ("Ciro Gomes", "PPS", "PPS"), 4: ("Enéas", "PRONA", "PRONA")}),
}
TSE = {
    "1994": ("1994-10-03", {"45": ("Cardoso", "PSDB", "PSDB/PFL"), "13": ("Lula", "PT", "PT"), "56": ("Enéas", "PRONA", "PRONA"), "15": ("Quércia", "MDB", "PMDB"), "12": ("Brizola", "PDT", "PDT"), "11": ("Amin", "PP", "PPR")}),
    "2002": ("2002-10-06", {"13": ("Lula", "PT", "PT"), "45": ("Serra", "PSDB", "PSDB"), "40": ("Garotinho", "PSB", "PSB"), "23": ("Ciro Gomes", "PPS", "PPS")}),
    "2006": ("2006-10-01", {"13": ("Lula", "PT", "PT"), "45": ("Alckmin", "PSDB", "PSDB"), "50": ("Heloísa Helena", "PSOL", "PSOL"), "12": ("Buarque", "PDT", "PDT")}),
    "2010": ("2010-10-03", {"13": ("Rousseff", "PT", "PT"), "45": ("Serra", "PSDB", "PSDB"), "43": ("Marina Silva", "PV", "PV"), "50": ("Plínio Sampaio", "PSOL", "PSOL")}),
    "2014": ("2014-10-05", {"13": ("Rousseff", "PT", "PT"), "45": ("Neves", "PSDB", "PSDB"), "40": ("Marina Silva", "PSB", "PSB"), "50": ("Genro", "PSOL", "PSOL")}),
    "2018": ("2018-10-07", {"17": ("J. Bolsonaro", "PSL", "PSL"), "13": ("Haddad", "PT", "PT"), "12": ("Ciro Gomes", "PDT", "PDT"), "45": ("Alckmin", "PSDB", "PSDB"), "30": ("Amoêdo", "NOVO", "NOVO"), "51": ("Daciolo", "PATRI", "Patriota"), "15": ("Meirelles", "MDB", "MDB"), "18": ("Marina Silva", "REDE", "REDE")}),
    "2022": ("2022-10-02", {"13": ("Lula", "PT", "PT"), "22": ("J. Bolsonaro", "PL", "PL"), "15": ("Tebet", "MDB", "MDB"), "12": ("Ciro Gomes", "PDT", "PDT")}),
    "2026": ("2026-10-04", {"22": ("F. Bolsonaro", "PL", "PL"), "13": ("Lula", "PT", "PT"), "70": ("Cury", "AVANTE", "Avante"), "14": ("Renan Santos", "MISSAO", "Missão"), "55": ("Caiado", "PSD", "PSD"), "30": ("Zema", "NOVO", "NOVO")}),
}


def wikitabell(fil, overskrift, nokler):
    """Delstatstabellene på engelsk Wikipedia: navn, og så stemmer og prosent annenhver kolonne."""
    t = (RAW / f"wiki/en/{fil}.txt").read_text()
    t = t[t.index(overskrift):]
    t = t[:t.index("\n|}")]
    ut = {}
    en = {slug(n): k for k, n in STATER.items()} | {"federal-district": "DF"}
    for rad in t.split("\n|-"):
        celler = [re.sub(r"'''|\{\{[^}]*\}\}", "", (c.rsplit("|", 1)[-1] if "[[" not in c else re.sub(r".*\[\[(?:[^|\]]*\|)?([^\]]*)\]\].*", r"\1", c))).strip() for c in re.split(r"\n\||\|\|", rad) if c.strip()]
        if not celler or not (uf := en.get(slug(celler[0]))):
            continue
        tallene = [tall(c) for c in celler[1::2]]
        assert len(tallene) >= len(nokler), (fil, uf, celler)
        ut[uf] = {k: v for k, v in zip(nokler, tallene) if v}
    assert len(ut) == 27, (fil, overskrift, len(ut), set(STATER) - set(ut))
    return ut


def bygg_president():
    ut = []
    for i, (dato, fil, kand) in WIKI.items():
        f = maler(RAW / f"wiki/en/{fil}.txt")[0]
        v, v2 = stemmer(f), stemmer(f, "_2")
        cands = [{"k": slug(n), "n": n, "p": p, "l": l, "v": v[nr], **({"v2": v2[nr]} if nr in v2 else {})} for nr, (n, p, l) in kand.items()]
        r2 = (sum(v2.values()), tall(f.get("invalid2")), tall(f.get("electorate2"))) if v2 else None
        e = valgpost(i, dato, cands, sum(v.values()), tall(f["invalid"]), tall(f["electorate"]), r2)
        if i == "1989":
            e["prov"] = wikitabell(fil, "==== First round ====", [c["k"] for c in cands] + ["andre"])
            e["prov2"] = wikitabell(fil, "==== Second round ====", ["collor", "lula"])
        if i == "1998":
            e["prov"] = wikitabell(fil, "====Results by federative unit====", [c["k"] for c in cands] + ["andre"])
        ut.append(e)
    for i, (dato, kand) in TSE.items():
        d = json.loads((RAW / f"uttrekk/{i}.json").read_text())
        tot = {t: defaultdict(int) for t in "12"}
        for t in "12":
            for v in d["president"][t].values():
                for nr, n in v.items():
                    tot[t][nr] += n
        cands = [{"k": slug(n), "n": n, "p": p, "l": l, "v": tot["1"][nr], **({"v2": tot["2"][nr]} if tot["2"].get(nr) else {})} for nr, (n, p, l) in kand.items()]
        sumt = {t: [sum(q[k] for q in d["presidentsum"][t].values()) for k in ("vo", "el")] for t in "12"}
        g1, g2 = sum(tot["1"].values()), sum(tot["2"].values())
        if i == "1994":  # filen mangler blanke, ugyldige og manntall
            f = maler(RAW / "wiki/en/g1994.txt")[0]
            e = valgpost(i, dato, cands, g1, tall(f["invalid"]), tall(f["electorate"]))
        else:
            e = valgpost(i, dato, cands, g1, sumt["1"][0] - g1, sumt["1"][1], (g2, sumt["2"][0] - g2, sumt["2"][1]) if g2 else None)
        for t, felt in (("1", "prov"), ("2", "prov2")):
            if tot[t]:
                e[felt] = {}
                for uf in STATER:
                    q = defaultdict(int)
                    for nr, n in d["president"][t][uf].items():
                        q[slug(kand[nr][0]) if nr in kand else "andre"] += n
                    e[felt][uf] = dict(q)
        ut.append(e)
    return sorted(ut, key=lambda e: e["date"])


def bygg_blanke(kammer, pres):
    ut = [{"id": f"p{e['id']}", "t": "president", "date": e["date"], "b": round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 2)} for e in pres]
    # Kongressvalgene før 1998. Malen for Deputertkammeret er den første med partier (1945 og 1950 har presidentvalget først).
    for y, dato in {1945: "1945-12-02", 1950: "1950-10-03", 1954: "1954-10-03", 1958: "1958-10-03", 1962: "1962-10-07", 1966: "1966-11-15", 1970: "1970-11-15", 1974: "1974-11-15",
                    1978: "1978-11-15", 1982: "1982-11-15", 1986: "1986-11-15", 1990: "1990-10-03", 1994: "1994-10-03"}.items():
        f = next(m for m in maler(RAW / f"wiki/en/{'g' if y in (1945, 1950, 1994) else 'l'}{y}.txt") if any(k.startswith("seats") for k in m))
        g, u = sum(stemmer(f).values()), tall(f["invalid"])
        ut.append({"id": f"d{y}", "t": "deputert", "date": dato, "b": round(u / (g + u) * 100, 2)})
    ut += [{"id": f"d{e['id']}", "t": "deputert", "date": e["date"], "b": round(e["blank"] / e["voters"] * 100, 2)} for e in kammer]
    return sorted(ut, key=lambda q: (q["date"], q["id"]))


if __name__ == "__main__":
    valg, bd, omr = bygg_kammer()
    pres = bygg_president()
    skriv(UT, "brasil.json", {"parties": {k: {"name": n, "short": s, "color": c} for k, (n, s, c) in GRUPPER.items()}, "order": list(GRUPPER), "circles": {y: dict(STATER) for y in bd}, "elections": valg, "byDistrict": bd})
    skriv(UT, "omrader.json", omr)
    skriv(UT, "president.json", {"parties": {k: {"name": n, "color": c} for k, (n, c) in PPARTI.items()}, "prov": STATER, "elections": pres, "blank": bygg_blanke(valg, pres), "vdem": bygg_vdem(RAW, 1889)})
    for e in valg:
        print(e["id"], e["valid"], e["turnout"], round(e["blank"] / e["voters"] * 100, 1), e["seats"])
    for e in pres:
        print(e["id"], e["turnout"], round(e["invalid"] / (e["valid"] + e["invalid"]) * 100, 1), [(c["n"], round(c["v"] / e["valid"] * 100, 1), c.get("v2")) for c in e["cands"]], e["other"], len(e["prov"]),
              [round(sum(p.get(c["k"], 0) for p in e["prov"].values()) / c["v"], 4) for c in e["cands"]] if e["prov"] else "")
    print([(q["id"], q["b"]) for q in bygg_blanke(valg, pres)])
