#!/usr/bin/env python3
"""Bygger prognose/usa-2028/data/usa2028.json fra rådataene som hent_data.py har lagret.

* Oppgjør (hode mot hode): alle nasjonale målinger av en republikaner mot en demokrat, også med tredjekandidat.
* Delstatsmålinger: de få som finnes, vises, men brukes ikke i modellen ennå.
* Nominasjonene: nasjonale målinger av primærvalgene i begge partier, med alle kandidater i hver måling.
* Markedene: Polymarket-hendelsene for vinner, parti og nominasjonene i begge partier.
* Grunnlaget for modellen: resultatet per delstat i 2020 og 2024 (land/usa/data/usa.json) og per kongressdistrikt i
  Maine og Nebraska, som fordeler valgmenn etter distrikt (Wikipedia, sidene om valget i delstatene).
"""
import datetime
import importlib.util
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "frankrike_2027"))
import wikitabell  # noqa: E402
from hent_data import price  # noqa: E402

_spec = importlib.util.spec_from_file_location("hent_usa", pathlib.Path(__file__).parent / "hent_data.py")
_hent_usa = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_hent_usa)
EV_USA = _hent_usa.EVENTS

ROOT = pathlib.Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "prognose" / "usa-2028" / "raw"
OUT = ROOT / "prognose" / "usa-2028" / "data" / "usa2028.json"
VALGDAG = "2028-11-07"
MONTHS = {m: i + 1 for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August",
                                          "September", "October", "November", "December"])}

# Fullt navn, parti og farge. Etternavnene er slik Wikipedia skriver dem i oppgjørstabellene, og navnene i
# Polymarket som skrives annerledes, er lagt inn som alias.
KANDIDATER = {
    "JD Vance": ("R", "#c8102e"), "Marco Rubio": ("R", "#e8743b"), "Ron DeSantis": ("R", "#8c2d19"),
    "Donald Trump Jr.": ("R", "#a35d6a"), "Donald Trump": ("R", "#7a1f1f"), "Robert F. Kennedy Jr.": ("R", "#b08a3a"),
    "Ted Cruz": ("R", "#9c6b5a"), "Nikki Haley": ("R", "#d99a8a"), "Vivek Ramaswamy": ("R", "#c4a484"),
    "Tucker Carlson": ("R", "#6f4e37"),
    "Kamala Harris": ("D", "#1f4e9c"), "Gavin Newsom": ("D", "#2b8fc0"), "Jon Ossoff": ("D", "#2a9d8f"),
    "Pete Buttigieg": ("D", "#6a51a3"), "Josh Shapiro": ("D", "#3d6fd1"), "Alexandria Ocasio-Cortez": ("D", "#b5338a"),
    "JB Pritzker": ("D", "#5b8bb5"), "Gretchen Whitmer": ("D", "#7fa7d9"), "Andy Beshear": ("D", "#4a7c59"),
    "Mark Kelly": ("D", "#4c6a92"), "Cory Booker": ("D", "#8a7fc2"), "Tim Walz": ("D", "#7d9cb0"),
    "Raphael Warnock": ("D", "#5f7ea6"), "Mark Cuban": ("D", "#5e7a87"), "Joe Biden": ("D", "#2f4f7f"),
    "Stephen A. Smith": ("D", "#7a8794"), "Aaron Rodgers": ("I", "#9a9a9a"),
}
# Etternavn -> fullt navn for alle i KANDIDATER. Navn på «Jr.» føres opp for hånd.
ETTERNAVN = {n.split()[-1]: n for n in KANDIDATER if not n.endswith("Jr.")}
ETTERNAVN |= {"Trump Jr.": "Donald Trump Jr.", "Kennedy Jr.": "Robert F. Kennedy Jr.", "Kennedy": "Robert F. Kennedy Jr."}
ALIAS = {"J.D. Vance": "JD Vance", "J.B. Pritzker": "JB Pritzker", "Robert F. Kennedy Jr": "Robert F. Kennedy Jr.",
         "Alexandria Ocasio Cortez": "Alexandria Ocasio-Cortez", "AOC": "Alexandria Ocasio-Cortez"}
NOT_CANDIDATES = {"Other", "Others", "Undecided", "Lead", "", "Margin"}

# Presidentvalget per kongressdistrikt i Maine og Nebraska (D, R), fra Wikipedia-sidene om valget i delstatene.
DISTRIKTER = {
    "ME-1": {"2024": (258863, 165214), "2020": (266376, 164045)},
    "ME-2": {"2024": (176789, 212763), "2020": (168696, 196692)},
    "NE-1": {"2024": (136153, 177666), "2020": (132261, 180290)},
    "NE-2": {"2024": (163541, 148905), "2020": (176468, 154377)},
    "NE-3": {"2024": (70301, 238245), "2020": (65854, 222179)},
}


def name(s):
    s = ALIAS.get(s.strip(), s.strip())
    return ETTERNAVN.get(s, s)


def parse_date(s):
    """'December 6–7, 2026', 'November 30 – December 2, 2026', 'November 16, 2026' -> (start, slutt)."""
    years = [int(y) for y in re.findall(r"\b(20\d\d)\b", s)]
    days = []
    month = None
    for tok in re.findall(r"[A-Z][a-z]+|\d+", re.sub(r"\b20\d\d\b", "", s)):
        if tok in MONTHS:
            month = MONTHS[tok]
        elif tok.isdigit() and month:
            days.append((month, int(tok)))
    if not years or not days:
        return None
    (m1, d1), (m2, d2) = days[0], days[-1]
    y2 = years[-1]
    y1 = years[0] if len(years) > 1 else (y2 - 1 if m1 > m2 else y2)
    try:
        return datetime.date(y1, m1, d1).isoformat(), datetime.date(y2, m2, d2).isoformat()
    except ValueError:
        return None


def parse_pct(s):
    s = s.replace("%", "").replace(",", ".").strip()
    if s.startswith("<"):
        return 0.5
    try:
        return float(s)
    except ValueError:
        return None


def parse_sample(s):
    n = re.sub(r"[^\d]", "", s.split("(")[0])
    pop = re.search(r"\((LV|RV|A)\)", s)
    return (int(n) if n else None), (pop.group(1) if pop else None)


def read(key):
    return wikitabell.tables((RAW / f"wiki_{key}.html").read_text(encoding="utf-8"))


def rows(t, events):
    """Rader med måling: (rad, datoer). Hendelsesrader (uten institutt) legges i events."""
    for row in t["grid"][1:]:
        if len(row) >= 3 and not row[0]["text"] and parse_date(row[1]["text"]) and row[2]["text"]:
            events.append((parse_date(row[1]["text"])[1], row[2]["text"]))
            continue
        if len(row) < 4 or not row[0]["text"] or row[0]["text"] in ("Poll source", "Polling firm", "Aggregator"):
            continue
        d = parse_date(row[1]["text"])
        if d:
            yield row, d


def oppgjor(events):
    """Nasjonale oppgjør: {par: [R, D], tredje, firma, url, start, slutt, n, pop, r, d, tredjeV, aktuell}."""
    out = []
    for t in read("nasjonal"):
        if t["heads"][0] != "Hypothetical polling" or not t["grid"]:
            continue
        cols = {}
        for i, c in enumerate(t["grid"][0][3:], start=3):
            m = re.match(r"(.+?)\s*\(([RDI])\)", c["text"])
            if m:
                cols[i] = (name(m.group(1)), m.group(2))
        r = [i for i, (_, p) in cols.items() if p == "R"]
        d = [i for i, (_, p) in cols.items() if p == "D"]
        third = [i for i, (_, p) in cols.items() if p == "I"]
        if len(r) != 1 or len(d) != 1:
            continue
        for row, dates in rows(t, events):
            vr, vd = parse_pct(row[r[0]]["text"]), parse_pct(row[d[0]]["text"])
            if vr is None or vd is None:
                continue
            n, pop = parse_sample(row[2]["text"])
            p = {"par": [cols[r[0]][0], cols[d[0]][0]], "firma": row[0]["text"], "url": row[0]["href"], "start": dates[0], "slutt": dates[1],
                 "n": n, "pop": pop, "r": vr, "d": vd, "aktuell": t["heads"][1] != "Declined candidates"}
            if third:
                p["tredje"] = cols[third[0]][0]
                p["tredjeV"] = parse_pct(row[third[0]]["text"])
            out.append(p)
    out.sort(key=lambda p: (p["slutt"], p["firma"]), reverse=True)
    return out


def delstater(events):
    out = []
    for t in read("delstater"):
        if "wikitable" not in t["cls"] or not t["grid"] or not t["heads"][0] or t["heads"][0] == "References":
            continue
        cols = {}
        for i, c in enumerate(t["grid"][0][3:], start=3):
            m = re.match(r"(.+?)\s*\(([RDI])\)", c["text"])
            if m:
                cols[m.group(2)] = (i, name(m.group(1)))
        if "R" not in cols or "D" not in cols:
            continue
        for row, dates in rows(t, events):
            vr, vd = parse_pct(row[cols["R"][0]]["text"]), parse_pct(row[cols["D"][0]]["text"])
            if vr is None or vd is None:
                continue
            n, pop = parse_sample(row[2]["text"])
            out.append({"stat": t["heads"][0], "par": [cols["R"][1], cols["D"][1]], "firma": row[0]["text"], "url": row[0]["href"],
                        "start": dates[0], "slutt": dates[1], "n": n, "pop": pop, "r": vr, "d": vd})
    out.sort(key=lambda p: (p["slutt"], p["firma"]), reverse=True)
    return out


def primaer(key, events):
    """Nominasjonsmålinger i samme form som første runde i Frankrike: {firma, url, start, slutt, n, pop, hyp: [{navn: %}]}."""
    polls = []
    for t in read(key):
        if not re.fullmatch(r"20\d\d", t["heads"][0]) or not t["grid"]:
            continue
        cols = {i: name(c["text"]) for i, c in enumerate(t["grid"][0][3:], start=3) if name(c["text"]) not in NOT_CANDIDATES}
        cur = None
        for row, dates in rows(t, events):
            vals = {cols[i]: parse_pct(row[i]["text"]) for i in cols if i < len(row)}
            vals = {k: v for k, v in vals.items() if v is not None}
            if len(vals) < 3:
                continue
            n, pop = parse_sample(row[2]["text"])
            k = (row[0]["text"], dates, row[2]["text"])
            if not cur or cur["_key"] != k:
                cur = {"_key": k, "firma": row[0]["text"], "url": row[0]["href"], "start": dates[0], "slutt": dates[1], "n": n, "pop": pop, "hyp": []}
                polls.append(cur)
            cur["hyp"].append(vals)
    for p in polls:
        del p["_key"]
    polls.sort(key=lambda p: (p["slutt"], p["firma"]), reverse=True)
    return polls


def markets():
    out = {}
    for key, slug in EV_USA.items():
        ev = json.loads((RAW / "polymarket" / f"{slug}.json").read_text())[0]
        hist = json.loads((RAW / "polymarket" / f"historikk_{slug}.json").read_text())
        rws = []
        for m in ev["markets"]:
            nm = m.get("groupItemTitle") or ""
            if m.get("closed") or re.fullmatch(r"(Candidate|Person|Party) [A-Z]+", nm) or nm in ("Other", "") or float(m.get("volume") or 0) <= 0:
                continue
            rws.append({"navn": name(nm), "p": round(price(m), 4), "bud": float(m.get("bestBid") or 0), "salg": float(m.get("bestAsk") or 0),
                        "volum": round(float(m.get("volume") or 0)), "uke": round(float(m.get("oneWeekPriceChange") or 0), 4)})
        rws.sort(key=lambda r: -r["p"])
        hh = {}
        for nm, pts in hist.items():
            if nm == "Other" or re.fullmatch(r"(Candidate|Person|Party) [A-Z]+", nm):
                continue
            hh[name(nm)] = [[datetime.datetime.fromtimestamp(p["t"], datetime.timezone.utc).date().isoformat(), round(p["p"], 4)] for p in pts]
        out[key] = {"tittel": ev["title"], "slug": slug, "url": f"https://polymarket.com/event/{slug}", "volum": round(float(ev.get("volume") or 0)),
                    "likviditet": round(float(ev.get("liquidity") or 0)), "kurser": rws, "historikk": hh}
    return out


def grunnlag():
    """Demokratenes andel av stemmene til de to store partiene i 2020 og 2024, per delstat og distrikt, og antall valgmenn."""
    U = json.loads((ROOT / "land" / "usa" / "data" / "usa.json").read_text())
    P = {str(p["year"]): p for p in U["president"]}
    two = lambda v: round(v["D"] / (v["D"] + v["R"]) * 100, 3)  # noqa: E731
    enheter = []
    for st, s in sorted(P["2024"]["states"].items()):
        el = s["electors"]
        enheter.append({"id": st, "navn": U["states"][st], "fips": U["fips"][st], "valgmenn": el - (el - 2 if st in ("ME", "NE") else 0),
                        "d2024": two(s["votes"]), "d2020": two(P["2020"]["states"][st]["votes"])})
    for cd, r in DISTRIKTER.items():
        st = cd[:2]
        enheter.append({"id": cd, "navn": f"{U['states'][st]} {cd[3:]}. distrikt", "fips": U["fips"][st] + f"{int(cd[3:]):02d}", "valgmenn": 1, "stat": st,
                        "d2024": round(r["2024"][0] / sum(r["2024"]) * 100, 3), "d2020": round(r["2020"][0] / sum(r["2020"]) * 100, 3)})
    nat = {y: two(P[y]["votes"]) for y in ("2020", "2024")}
    assert sum(e["valgmenn"] for e in enheter) == 538, sum(e["valgmenn"] for e in enheter)
    for st in ("ME", "NE"):
        assert sum(e["valgmenn"] for e in enheter if e["id"] == st or e.get("stat") == st) == P["2024"]["states"][st]["electors"]
    endring = [two(b["votes"]) - two(a["votes"]) for a, b in zip(U["president"], U["president"][1:])]
    return {"enheter": enheter, "nasjonalt": nat, "endringer": [round(x, 2) for x in endring],
            "valgaar": [p["year"] for p in U["president"]]}


def main():
    events = []
    data_opp = oppgjor(events)
    data_st = delstater(events)
    dem = primaer("demokratene", events)
    rep = primaer("republikanerne", events)
    marked = markets()
    alle = {n for p in data_opp for n in p["par"]} | {n for ps in (dem, rep) for p in ps for h in p["hyp"] for n in h} \
        | {r["navn"] for k in ("dem", "rep", "vinner") for r in marked[k]["kurser"]} | {p["tredje"] for p in data_opp if p.get("tredje")}
    rep_names = {r["navn"] for r in marked["rep"]["kurser"]} | {n for p in rep for h in p["hyp"] for n in h}
    # Ukjente navn får partiet fra kolonnen i oppgjørstabellen, ellers fra nominasjonen de er med i.
    partier = {n: "R" if n in rep_names else "D" for n in alle}
    for p in data_opp:
        partier.update(zip(p["par"], "RD"))
    kandidater = {}
    for n in sorted(alle):
        parti, farge = KANDIDATER.get(n, (partier[n], None))
        kandidater[n] = {"parti": parti, "farge": farge or ("#b9786e" if parti == "R" else "#7b93b8")}
    kilder = json.loads((RAW / "kilder.json").read_text())
    data = {
        "meta": {"hentet": kilder["hentet"], "valgdag": VALGDAG,
                 "kilder": [{"fil": k, "url": v["url"], "sha256": v["sha256"]} for k, v in kilder["filer"].items()]},
        "kandidater": kandidater, "oppgjor": data_opp, "delstater": data_st, "primaer": {"D": dem, "R": rep}, "marked": marked,
        "grunnlag": grunnlag(),
        "hendelser": [{"dato": d, "tekst": t} for d, t in sorted(set(events), reverse=True)],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(data_opp)} oppgjørsmålinger, {len(data_st)} delstatsmålinger, {len(dem)} + {len(rep)} nominasjonsmålinger, "
          f"{len(kandidater)} kandidater, {len(data['hendelser'])} hendelser, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
