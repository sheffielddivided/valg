#!/usr/bin/env python3
"""Bygger land/norge/data/norge.json fra SSB-rådata i data/norge/raw/.

Kjør først hent_ssb.py, deretter dette skriptet:
    python3 scripts/norge/hent_ssb.py
    python3 scripts/norge/bygg_data.py
"""
import json
import pathlib
import sys
from collections import defaultdict

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from jsonstat import load  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "norge" / "raw"
OUT = ROOT / "land" / "norge" / "data" / "norge.json"

DISTRICTS = [f"v{i:02d}" for i in range(1, 21)]

# Partifamilier: binder sammen partier som har skiftet navn eller er forløpere.
# (kode i SSB -> familie). Alt som ikke står her havner i "andre".
FAMILY = {
    "01": "A", "03": "H", "02": "FRP", "75": "FRP", "04": "KRF",
    "05": "SP", "71": "SP", "07": "V", "06": "SV", "70": "SV", "79": "SV",
    "09": "NKP", "08": "MDG", "55": "R", "11": "R", "10": "PP",
    "74": "DLF", "12": "DLF", "44": "KYST", "122": "DEM",
    "123": "KONS", "152": "INP",
    # Felleslister med ett navngitt hovedparti føres på det partiet i nasjonale analyser.
    "90a": "V", "90b": "SP", "90c": "KRF", "90d": "H", "90e": "SP",
    "90f": "SV", "90g": "DLF",
}

FAMILIES = {
    # id: (navn, kort, farge)
    "R": ("Rødt / RV", "R", "#8b1a1a"),
    "NKP": ("Norges Kommunistiske Parti", "NKP", "#5c1010"),
    "SV": ("SV / SF", "SV", "#d1436b"),
    "A": ("Arbeiderpartiet", "Ap", "#e4202c"),
    "MDG": ("Miljøpartiet De Grønne", "MDG", "#5e8f2b"),
    "SP": ("Senterpartiet / Bondepartiet", "Sp", "#0b7a3e"),
    "V": ("Venstre", "V", "#009a8f"),
    "KRF": ("Kristelig Folkeparti", "KrF", "#f2b200"),
    "DLF": ("Det Liberale Folkepartiet / Det nye Folkepartiet", "DLF", "#7fb7a8"),
    "H": ("Høyre", "H", "#3a7fd5"),
    "FRP": ("Fremskrittspartiet / Anders Langes parti", "FrP", "#0b2f6b"),
    "PP": ("Pensjonistpartiet", "PP", "#8a7aa8"),
    "KYST": ("Kystpartiet", "Kyst", "#4f8fa8"),
    "DEM": ("Demokratene", "Dem", "#6c5a3c"),
    "KONS": ("Konservativt", "Kons", "#3c4a6c"),
    "INP": ("Industri- og Næringspartiet", "INP", "#7a6a5a"),
    "FL": ("Borgerlige felleslister (1981)", "Fellesl.", "#9aa0a6"),
    "andre": ("Andre", "Andre", "#9a9a9a"),
}
FAMILY["90h"] = "FL"
FAMILY_ORDER = ["R", "NKP", "SV", "A", "MDG", "SP", "V", "KRF", "DLF", "H", "FRP",
                "PP", "KYST", "DEM", "KONS", "INP", "FL", "andre"]

# Fordelingsregler slik de faktisk var (forenklet, se metodenotat på siden).
def rules_for(year):
    if year <= 1949:
        return {"method": "dhondt", "firstDivisor": 1, "levelling": 0, "threshold": 0}
    if year <= 1985:
        return {"method": "sainte-lague", "firstDivisor": 1.4, "levelling": 0, "threshold": 0}
    if year <= 2001:
        return {"method": "sainte-lague", "firstDivisor": 1.4, "levelling": 8, "threshold": 0.04,
                "levellingPerDistrictCap": None}
    return {"method": "sainte-lague", "firstDivisor": 1.4, "levelling": 19, "threshold": 0.04,
            "levellingPerDistrictCap": 1}


VR_DISTRICT = {"31": "v01", "32": "v02", "33": "v06", "39": "v07", "40": "v08", "55": "v19", "56": "v20"}
VR_PARTY = {"A": "01", "FRP": "02", "H": "03", "KRF": "04", "SP": "05", "SV": "06", "V": "07",
            "MDG": "08", "RØDT": "55", "PF": "155", "KYST": "44"}


def load_valgresultat(year, ssb_seats):
    """Offisielle mandater per distrikt fra valgresultat.no: {distrikt: ({parti: mandater}, utjevning)}.

    På distriktsnivå grupperer valgresultat.no enkelte småpartier som «Andre» (f.eks. MDG i
    Oslo 2013). Slike mandater knyttes til partiet SSB oppgir for samme distrikt.
    """
    path = RAW / f"valgresultat_{year}.json"
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    out = {}
    for d in data["distrikter"]:
        code = VR_DISTRICT.get(d["nr"], "v" + d["nr"])
        seats, lev, andre = {}, 0, 0
        for p in d["partier"]:
            if p["mandater"] and p["kode"] == "Andre":
                andre += p["mandater"]
                lev += p["utjevning"]
            elif p["mandater"]:
                if p["kode"] not in VR_PARTY:
                    raise SystemExit(f"Ukjent partikode fra valgresultat.no: {p['kode']} ({p['navn']}) {year}")
                seats[VR_PARTY[p["kode"]]] = p["mandater"]
                lev += p["utjevning"]
        missing = d["mandater"] - sum(seats.values())
        if missing:
            ssb = ssb_seats[code]
            for k, n in ssb.items():
                extra = n - seats.get(k, 0)
                if extra > 0 and k not in VR_PARTY.values():
                    seats[k] = seats.get(k, 0) + min(extra, missing)
                    missing -= min(extra, missing)
            for k, n in ssb.items():  # f.eks. MDG i 2013, som valgresultat.no førte som «Andre»
                extra = n - seats.get(k, 0)
                if extra > 0 and missing > 0:
                    seats[k] = seats.get(k, 0) + min(extra, missing)
                    missing -= min(extra, missing)
            if missing:
                raise SystemExit(f"Klarte ikke å plassere {missing} mandat(er) i {d['navn']} {year}")
        out[code] = (seats, lev)
    return out


def main():
    _, votes_raw, L = load(RAW / "08092_stemmer.json")
    _, seats_raw, _ = load(RAW / "08219_representanter.json")
    _, elig_raw, _ = load(RAW / "08093_stemmeberettigede.json")
    _, turnout_raw, _ = load(RAW / "08243_valgdeltakelse.json")
    party_label = L["PolitParti"]
    region_label = L["Region"]

    years = sorted({int(k[-1]) for k in votes_raw})
    votes = defaultdict(lambda: defaultdict(dict))   # year -> region -> party -> n
    for (reg, party, _c, yr), n in votes_raw.items():
        if n:
            votes[int(yr)][reg][party] = n
    seats = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
    women = defaultdict(lambda: defaultdict(int))
    for (reg, sex, party, _c, yr), n in seats_raw.items():
        if n:
            seats[int(yr)][reg][party] += n
            if sex == "2":
                women[int(yr)][reg] += n
    elig = {(r, int(y)): n for (r, _c, y), n in elig_raw.items()}
    turnout = {(r, int(y)): n for (r, _c, y), n in turnout_raw.items()}

    # Første valg med komplette distriktsmandater, brukt som tilnærming for 1945–49.
    next_complete = None
    for y in years:
        t = {d: sum(seats[y][d].values()) for d in DISTRICTS if sum(seats[y][d].values())}
        if sum(t.values()) == sum(seats[y]["0"].values()):
            next_complete = t
            break
    used_parties = set()
    elections = []
    base_1985 = None
    for y in years:
        official = load_valgresultat(y, seats[y])
        levelling_by_district = None
        if official:
            for d in DISTRICTS:
                if d in official:
                    ssb = {k: v for k, v in seats[y][d].items() if v}
                    if ssb != official[d][0]:
                        print(f"  {y} {region_label[d]}: SSB {ssb} != valgresultat.no {official[d][0]} -> bruker valgresultat.no")
                    seats[y][d] = defaultdict(int, official[d][0])
            levelling_by_district = {d: official[d][1] for d in official}
        dist = [d for d in DISTRICTS if sum(votes[y][d].values()) > 0]
        totals = {d: sum(seats[y][d].values()) for d in dist}
        # 1945 og 1949 var byene egne valgdistrikter. SSB fører stemmene på fylket, men de
        # 38 bymandatene mangler i distriktstabellen. Vi bruker 1953-fordelingen (150 mandater,
        # etter sammenslåingen) som tilnærming for distriktenes størrelse i simuleringene.
        district_complete = sum(totals.values()) == sum(seats[y]["0"].values())
        if not district_complete:
            totals = {d: next_complete[d] for d in dist}
        r = rules_for(y)
        if levelling_by_district:
            base = {d: totals[d] - levelling_by_district[d] for d in dist}
        elif y <= 1985:
            base = dict(totals)
            if y == 1985:
                base_1985 = dict(totals)
        elif y <= 2001:
            base = {d: base_1985.get(d, 0) for d in dist}
        else:
            base = {d: totals[d] - 1 for d in dist}
        e = {
            "year": y,
            "seats": sum(totals.values()),
            "rules": r,
            "districts": dist,
            "baseSeats": base,
            "totalSeats": totals,
            "eligible": {d: elig.get((d, y)) for d in ["0"] + dist},
            "turnout": {d: turnout.get((d, y)) for d in ["0"] + dist},
            "women": women[y].get("0", 0),
            "votes": {d: votes[y][d] for d in dist},
            "result": {d: dict(seats[y][d]) for d in dist},
            "districtResultComplete": district_complete,
            "nationalResult": dict(seats[y]["0"]) if not official else
                {k: sum(seats[y][d].get(k, 0) for d in dist) for k in {k for d in dist for k in seats[y][d]}},
            "levellingByDistrict": levelling_by_district,
        }
        for d in dist:
            used_parties.update(votes[y][d])
            used_parties.update(seats[y][d])
        elections.append(e)

    parties = {}
    for p in sorted(used_parties):
        fam = FAMILY.get(p, "andre")
        parties[p] = {"name": party_label[p], "family": fam}

    out = {
        "source": "Statistisk sentralbyrå (SSB), tabell 08092, 08219, 08093 og 08243. Hentet via PxWebApi.",
        "districts": {d: region_label[d] for d in DISTRICTS},
        "families": {f: {"name": FAMILIES[f][0], "short": FAMILIES[f][1], "color": FAMILIES[f][2]}
                     for f in FAMILY_ORDER},
        "familyOrder": FAMILY_ORDER,
        "parties": parties,
        "elections": elections,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} kB, {len(elections)} valg)")


if __name__ == "__main__":
    main()
