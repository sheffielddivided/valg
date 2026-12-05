#!/usr/bin/env python3
"""Bygger land/danmark/data/danmark.json og kommuner.json.

* Landstall 1953–2026: ParlGov (stemmeandeler med én desimal og mandater, inkludert de fire
  nordatlantiske mandatene) for 1953–2005. Fra 2007 brukes Danmarks Statistiks eksakte
  stemmetall og mandater (FVxxTOT og FVKAND). ParlGovs mandattall for 1990–2005 kontrolleres
  mot FVKAND.
* Nordatlantiske mandater 2026: Færøyene fra Hagstova (to mandater fordelt med d'Hondt).
  Grønland mangler foreløpig hos Grønlands Statistik og føres som ukjent.
* 2007–2026: stemmer per landsdel, storkreds, opstillingskreds og kommune. Kommunenes
  storkreds utledes ved at kommunene, i Danmarks Statistiks rekkefølge, må summere seg
  eksakt til storkredsene.

Kjør: python3 scripts/danmark/hent_data.py && python3 scripts/danmark/bygg_data.py
"""
import csv
import json
import pathlib
import sys
from collections import defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "norge"))
from jsonstat import load  # noqa: E402

RAW = ROOT / "data" / "danmark" / "raw"
OUT = ROOT / "land" / "danmark" / "data"

PARTIES = {
    # nøkkel: (navn, kort, farge)
    "OE": ("Enhedslisten", "Ø", "#e2263b"),
    "VS": ("Venstresocialisterne", "VS", "#a8323a"),
    "DKP": ("Danmarks Kommunistiske Parti", "DKP", "#7a1212"),
    "F": ("SF – Socialistisk Folkeparti", "SF", "#e07ea8"),
    "AA": ("Alternativet", "Å", "#2b8738"),
    "A": ("Socialdemokratiet", "S", "#a82721"),
    "B": ("Radikale Venstre", "RV", "#733280"),
    "M": ("Moderaterne", "M", "#7d4fb4"),
    "CD": ("Centrum-Demokraterne", "CD", "#d4a017"),
    "K": ("Kristendemokraterne (KrF)", "KD", "#8b8b3a"),
    "E": ("Retsforbundet", "RF", "#7a5c3a"),
    "SP": ("Slesvigsk Parti", "SP", "#3a6e8b"),
    "V": ("Venstre", "V", "#254264"),
    "C": ("Det Konservative Folkeparti", "KF", "#00583c"),
    "I": ("Liberal Alliance (Ny Alliance)", "LA", "#20b3c6"),
    "LC": ("Liberalt Centrum", "LC", "#5a9bd4"),
    "DU": ("De Uafhængige", "DU", "#8c7b6b"),
    "Z": ("Fremskridtspartiet", "FrP", "#4f6fa8"),
    "O": ("Dansk Folkeparti", "DF", "#eac73e"),
    "NB": ("Nye Borgerlige", "NB", "#127b7f"),
    "AE": ("Danmarksdemokraterne", "DD", "#4a9fd4"),
    "H": ("Borgernes Parti", "BP", "#3d5a80"),
    "FK": ("Fælles Kurs", "FK", "#9a6a4a"),
    "G": ("De Grønne", "G", "#5aa02c"),
    "Q": ("Frie Grønne", "FG", "#6bbf59"),
    "P": ("Stram Kurs", "SK", "#59595b"),
    "andre": ("Andre", "Andre", "#9a9a9a"),
    # Nordatlantiske partier
    "NA_SI": ("Siumut (Grønland)", "Siumut", "#d7322e"),
    "NA_IA": ("Inuit Ataqatigiit (Grønland)", "IA", "#c03a6b"),
    "NA_AT": ("Atassut (Grønland)", "Atassut", "#3f7fbf"),
    "NA_NAL": ("Naleraq (Grønland)", "Naleraq", "#b27a2e"),
    "NA_JF": ("Javnaðarflokkurin (Færøyene)", "Jf", "#c0392b"),
    "NA_SBF": ("Sambandsflokkurin (Færøyene)", "Sb", "#2e5c99"),
    "NA_FF": ("Fólkaflokkurin (Færøyene)", "Ff", "#2f8f5b"),
    "NA_T": ("Tjóðveldi (Færøyene)", "T", "#6aa84f"),
    "NA_X": ("Andre nordatlantiske", "NA andre", "#7a8b8f"),
}
ORDER = list(PARTIES)

PARLGOV = {
    "Sd": "A", "RV": "B", "KF": "C", "CD": "CD", "NB": "NB", "RF": "E", "SF": "F", "Gron": "G",
    "NLA": "I", "KrF": "K", "M": "M", "DF": "O", "SK": "P", "VS": "VS", "DKP": "DKP", "FK": "FK",
    "DU": "DU", "LC": "LC", "SP": "SP", "V": "V", "FrP": "Z", "AE": "AE", "En-O": "OE", "A": "AA",
    "Si": "NA_SI", "IA": "NA_IA", "At": "NA_AT", "Sbf": "NA_SBF", "FF": "NA_FF", "Jf": "NA_JF",
    "T": "NA_T", "GrFa": "NA_X",
}
# Rettelser av ParlGovs mandattall 1953–1987 (kontrollert mot Nohlen & Stöver 2010 via Wikipedia).
# 1973: ParlGov gir De Uafhængige ett mandat; det tilhørte Fremskridtspartiet (28 mandater).
# 1973–1977: Slesvigsk Partis mandat ble vunnet på Centrum-Demokraternes liste, og stemmene står hos CD.
RETTELSER = {
    "1973-12-04": [("DU", "Z", 1), ("SP", "CD", 1)],
    "1975-01-09": [("SP", "CD", 1)],
    "1977-02-15": [("SP", "CD", 1)],
}
DST_LETTER = {"A": "A", "B": "B", "C": "C", "F": "F", "H": "H", "I": "I", "K": "K", "M": "M", "O": "O",
              "P": "P", "Q": "Q", "V": "V", "Z": "Z", "Æ": "AE", "Ø": "OE", "Å": "AA"}
FAROE = {"C": "NA_JF", "B": "NA_SBF", "A": "NA_FF", "E": "NA_T"}
STORKREDSE = [str(i) for i in range(10, 20)]
LANDSDEL = {"10": "7", "11": "7", "12": "7", "13": "7", "14": "8", "15": "8", "16": "8", "17": "9", "18": "9", "19": "9"}
DST_YEARS = {"2007": "FV07TOT", "2011": "FV11TOT", "2015": "FV15TOT", "2019": "FV19TOT", "2022": "FV22TOT", "2026": "FV26TOT"}
DATES_DST = {"2007": "2007-11-13", "2011": "2011-09-15", "2015": "2015-06-18", "2019": "2019-06-05",
             "2022": "2022-11-01", "2026": "2026-03-24"}


def dst_party(text):
    """«A. Socialdemokratiet» -> nøkkel. Ukjente bokstaver og enkeltpersoner -> andre."""
    if text.startswith("D. Centrum"):
        return "CD"
    if text.startswith("D. Nye Borgerlige"):
        return "NB"
    if text.startswith("E. Retsforbundet"):
        return "E"
    if text.startswith("M. Minoritet"):
        return "andre"
    if "Ny Alliance" in text:  # Liberal Alliance stilte som Ny Alliance (Y) i 2007
        return "I"
    letter = text.split(".")[0].strip()
    return DST_LETTER.get(letter, "andre") if len(letter) == 1 else "andre"


def read_dst(table):
    info = json.loads((RAW / f"{table}_info.json").read_text(encoding="utf-8"))
    labels = {v["id"]: {x["id"]: x["text"] for x in v["values"]} for v in info["variables"]}
    rows = []
    with open(RAW / f"{table}.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            v = r["INDHOLD"].strip()
            if v in ("..", "", "-"):
                continue
            r["INDHOLD"] = int(float(v))
            rows.append(r)
    return rows, labels


def party_votes(rows, labels, area_key):
    """{område: {parti: stemmer}} pluss {område: (gyldige, vælgere)}."""
    votes = defaultdict(lambda: defaultdict(int))
    meta = defaultdict(dict)
    for r in rows:
        res, area = r["VALRES"], r[area_key]
        if res == "GYLD_IALT":
            meta[area]["valid"] = r["INDHOLD"]
        elif res == "VAELG":
            meta[area]["electorate"] = r["INDHOLD"]
        elif res.isdigit() and int(res) > 100:
            votes[area][dst_party(labels["VALRES"][res])] += r["INDHOLD"]
        elif res == "UDENFOR_IALT":
            votes[area]["andre"] += r["INDHOLD"]
    return votes, meta


def main():
    # --- ParlGov ------------------------------------------------------------------------
    pg = defaultdict(list)
    with open(RAW / "parlgov_dnk.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["election_type"] == "parliament" and r["election_date"] >= "1953-09-01":
                pg[r["election_date"]].append(r)

    # --- FVKAND (mandater 1990–2026) ----------------------------------------------------
    rows, lab = read_dst("FVKAND")
    kand = defaultdict(lambda: defaultdict(int))
    for r in rows:
        if r["KANDIDAT"] in ("MVALGT", "KVALGT"):
            kand[r["TID"]][dst_party(lab["PARTI"][r["PARTI"]])] += r["INDHOLD"]

    # --- Færøyene 2026 ------------------------------------------------------------------
    _, fo, fol = load(RAW / "faeroeyene.json")
    faroe = defaultdict(dict)
    for (yr, reg, kind, party), n in fo.items():
        if reg == "9999" and kind == "ATK" and party != "TOT" and n:
            faroe[yr[:4]][FAROE.get(party, "NA_X")] = faroe[yr[:4]].get(FAROE.get(party, "NA_X"), 0) + n

    elections = []
    for date in sorted(pg):
        year = date[:4]
        if year in DST_YEARS:
            continue  # erstattes av DST nedenfor
        e = {"id": date, "year": int(year), "label": label(date, pg), "date": date, "exact": False,
             "votesPct": {}, "seats": {}, "naSeats": {}}
        for r in pg[date]:
            key = PARLGOV.get(r["party_name_short"], "andre")
            seats = int(r["seats"] or 0)
            share = float(r["vote_share"]) if r["vote_share"] else 0.0
            if key.startswith("NA_"):
                e["naSeats"][key] = e["naSeats"].get(key, 0) + seats
            else:
                e["votesPct"][key] = round(e["votesPct"].get(key, 0) + share, 2)
                if seats:
                    e["seats"][key] = e["seats"].get(key, 0) + seats
        for fra, til, n in RETTELSER.get(date, []):
            assert e["seats"].get(fra, 0) >= n, (date, fra)
            e["seats"][fra] -= n
            e["seats"][til] = e["seats"].get(til, 0) + n
            if not e["seats"][fra]:
                del e["seats"][fra]
            if not e["votesPct"].get(fra):
                e["votesPct"].pop(fra, None)
        if year in kand:
            check = {k: v for k, v in kand[year].items() if v}
            if check != e["seats"]:
                print(f"  Merk {date}: ParlGov {e['seats']} ≠ DST {check} – bruker DST")
                e["seats"] = check
        missing = 4 - sum(e["naSeats"].values())
        if missing:  # ParlGov fører enkelte nordatlantiske mandater som «andre»
            e["naSeats"]["NA_X"] = e["naSeats"].get("NA_X", 0) + missing
        assert sum(e["seats"].values()) == 175 and sum(e["naSeats"].values()) == 4, (date, e["seats"], e["naSeats"])
        elections.append(e)

    # --- DST 2007–2026: eksakte stemmer per område --------------------------------------
    names = {}
    for year, table in DST_YEARS.items():
        rows, lab = read_dst(table)
        names.update(lab["OMRÅDE"])
        votes, meta = party_votes(rows, lab, "OMRÅDE")
        nat = {k: v for k, v in votes["0"].items() if v}
        e = {"id": DATES_DST[year], "year": int(year), "label": year, "date": DATES_DST[year], "exact": True,
             "votes": nat, "seats": {k: v for k, v in kand[year].items() if v},
             "valid": meta["0"]["valid"], "electorate": meta["0"].get("electorate"),
             "storkredse": {s: {k: v for k, v in votes[s].items() if v} for s in STORKREDSE},
             "storkredsMeta": {s: meta[s] for s in STORKREDSE},
             "kredse": {a: {k: v for k, v in votes[a].items() if v} for a in votes if a.isdigit() and int(a) >= 20},
             "kredsMeta": {a: meta[a] for a in meta if a.isdigit() and int(a) >= 20}}
        tot = sum(nat.values())
        e["votesPct"] = {k: round(v / tot * 100, 3) for k, v in nat.items()}
        pgdate = next((d for d in pg if d.startswith(year)), None)
        if pgdate:
            e["naSeats"] = {}
            for r in pg[pgdate]:
                key = PARLGOV.get(r["party_name_short"], "andre")
                if key.startswith("NA_") and int(r["seats"] or 0):
                    e["naSeats"][key] = e["naSeats"].get(key, 0) + int(r["seats"])
        else:
            # 2026: Færøyene fra Hagstova (d'Hondt, 2 mandater), Grønland ukjent.
            fv = faroe[year]
            won = defaultdict(int)
            for _ in range(2):
                best = max(fv, key=lambda k: fv[k] / (won[k] + 1))
                won[best] += 1
            e["naSeats"] = {k: n for k, n in won.items() if n}
            e["naVotesFaroe"] = fv
            e["naUnknown"] = 2
        assert sum(e["seats"].values()) == 175, (year, e["seats"])
        elections.append(e)
    elections.sort(key=lambda e: e["date"])
    turnout = {}
    with open(RAW / "FVPCT.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["VALRES"] == "STEMPCT":
                turnout[r["TID"]] = float(r["INDHOLD"].replace(",", "."))
    for e in elections:
        same_year = [x for x in elections if x["year"] == e["year"]]
        if str(e["year"]) in turnout and len(same_year) == 1:
            e["turnout"] = turnout[str(e["year"])]

    # --- Kommuner -----------------------------------------------------------------------
    rows, lab = read_dst("FVKOM")
    order = [x for x in json.loads((RAW / "FVKOM_info.json").read_text(encoding="utf-8"))["variables"][1]["values"]]
    kom_votes = {}
    for year in DST_YEARS:
        yrows = [r for r in rows if r["TID"] == year]
        v, m = party_votes(yrows, lab, "OMRÅDE")
        kom_votes[year] = (v, m)
    membership = assign_storkredse([x["id"] for x in order], kom_votes, elections)
    cols = [p for p in ORDER if not p.startswith("NA_")]
    kom_out = {"kolonner": ["velgere", "gyldige"] + cols,
               "kommuner": {x["id"]: {"navn": x["text"], "storkreds": membership[x["id"]]} for x in order},
               "valg": {}}
    for year, (v, m) in kom_votes.items():
        kom_out["valg"][year] = {k: [m[k].get("electorate", 0), m[k].get("valid", 0)] + [v[k].get(p, 0) for p in cols]
                                 for k in kom_out["kommuner"] if m.get(k, {}).get("valid")}

    out = {
        "source": "ParlGov (1953–2005), Danmarks Statistik (2007–2026), Hagstova Føroya og Grønlands Statistik.",
        "parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIES.items()},
        "order": ORDER,
        "areas": {k: names[k].title().replace("Storkreds", "storkreds") for k in names},
        "storkredse": STORKREDSE,
        "landsdel": LANDSDEL,
        "elections": elections,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "danmark.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kom_out, ensure_ascii=False, separators=(",", ":")))
    for e in elections:
        print(e["label"], sum(e["seats"].values()), e.get("naSeats"), "eksakt" if e["exact"] else "ParlGov")
    print(f"Skrev danmark.json ({(OUT / 'danmark.json').stat().st_size // 1024} kB) og kommuner.json "
          f"({(OUT / 'kommuner.json').stat().st_size // 1024} kB)")


def label(date, pg):
    year = date[:4]
    same = sorted(d for d in pg if d[:4] == year)
    if len(same) > 1:
        months = {"01": "jan.", "02": "feb.", "03": "mars", "04": "apr.", "05": "mai", "06": "juni", "07": "juli",
                  "08": "aug.", "09": "sep.", "10": "okt.", "11": "nov.", "12": "des."}
        return f"{months[date[5:7]]} {year}"
    return year


def assign_storkredse(kom_order, kom_votes, elections):
    """Finn storkreds for hver kommune. Kommunenes stemmer (alle partier, gyldige stemmer og
    vælgere, alle seks valg) må summere seg eksakt til storkredsens. Løses med minste
    kvadrater én storkreds av gangen, og hver løsning kontrolleres eksakt."""
    import numpy as np
    ex = [e for e in elections if e["exact"]]
    years = [str(e["year"]) for e in ex]

    def kvec(k):
        out = []
        for y in years:
            v, m = kom_votes[y]
            out += [v.get(k, {}).get(p, 0) for p in ORDER] + [m.get(k, {}).get("valid", 0), m.get(k, {}).get("electorate", 0)]
        return np.array(out, float)

    def svec(s):
        out = []
        for e in ex:
            out += [e["storkredse"][s].get(p, 0) for p in ORDER] + [e["storkredsMeta"][s]["valid"], e["storkredsMeta"][s].get("electorate", 0)]
        return np.array(out, float)

    left = list(kom_order)
    todo = list(STORKREDSE)
    membership = {}
    while todo:
        progress = False
        A = np.column_stack([kvec(k) for k in left])
        for s in list(todo):
            t = svec(s)
            x, *_ = np.linalg.lstsq(A, t, rcond=None)
            chosen = [k for k, xi in zip(left, x) if round(xi) == 1]
            if chosen and np.allclose(sum(kvec(k) for k in chosen), t):
                for k in chosen:
                    membership[k] = s
                left = [k for k in left if k not in chosen]
                todo.remove(s)
                progress = True
                break
        if not progress:
            raise SystemExit(f"Klarte ikke å bestemme storkredsene {todo}")
    for k in left:  # kommuner uten stemmer (Christiansø stemmer på Bornholm)
        membership[k] = "13"
    return membership


if __name__ == "__main__":
    main()
