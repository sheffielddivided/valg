#!/usr/bin/env python3
"""Bygger land/sverige/data/sverige.json og kommuner.json fra SCB-rådata.

* Riksdagsvalg 1973–2026: röster og mandat per valkrets, röstberättigade.
* SCB fører alle småpartier samlet som «övriga». I 1991 inneholdt «övriga» Ny demokrati
  (368 281 stemmer, 6,7 %). Ny demokratis andel av «övriga» i hver valkrets settes da lik
  den nasjonale andelen, slik at partiet kan delta i mandatfordelingen.
* Hvilken valkrets hver kommune hørte til, utledes av SCB-tallene: Kommunenes stemmer må
  summere seg eksakt til valkretsens. Medlemskapet løses med minste kvadraters metode innen
  hver periode med uendret inndeling og kontrolleres eksakt etterpå.

Kjør: python3 scripts/sverige/hent_scb.py && python3 scripts/sverige/bygg_data.py
"""
import json
import pathlib
import sys
from collections import defaultdict

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "norge"))
from jsonstat import load  # noqa: E402

RAW = ROOT / "data" / "sverige" / "raw"
OUT = ROOT / "land" / "sverige" / "data"

PARTIES = {
    # kode: (navn, kort, farge)
    "V": ("Vänsterpartiet (VPK til 1990)", "V", "#b0141c"),
    "S": ("Socialdemokraterna", "S", "#e8112d"),
    "MP": ("Miljöpartiet", "MP", "#53a045"),
    "C": ("Centerpartiet", "C", "#009933"),
    "FP": ("Liberalerna (Folkpartiet til 2015)", "L", "#2f6eba"),
    "KD": ("Kristdemokraterna (KDS til 1996)", "KD", "#00519e"),
    "M": ("Moderaterna", "M", "#52bdec"),
    "NYD": ("Ny demokrati", "NyD", "#f2c400"),
    "SD": ("Sverigedemokraterna", "SD", "#dddd00"),
    "ÖVRIGA": ("Övriga partier", "Övr.", "#9a9a9a"),
}
ORDER = ["V", "S", "MP", "C", "FP", "KD", "M", "NYD", "SD", "ÖVRIGA"]
VOTE_PARTIES = ["M", "C", "FP", "KD", "MP", "S", "V", "SD", "ÖVRIGA"]
NYD_1991 = 368281


def rules(year):
    return {
        "fixed": 310,
        "levelling": 40 if year == 1973 else 39,
        "firstDivisor": 1.2 if year >= 2018 else 1.4,
        "threshold": 0.04,
        "districtThreshold": 0.12,
    }


LAN = {"03": "VR3", "04": "VR4", "05": "VR5", "06": "VR6", "07": "VR7", "08": "VR8", "09": "VR9", "10": "VR10",
       "13": "VR15", "17": "VR21", "18": "VR22", "19": "VR23", "20": "VR24", "21": "VR25", "22": "VR26",
       "23": "VR27", "24": "VR28", "25": "VR29"}


def main():
    _, votes_raw, L = load(RAW / "ME0104T3_roster.json")
    _, seats_raw, _ = load(RAW / "Riksdagsmandat.json")
    _, elig_raw, _ = load(RAW / "rostberattigade.json")
    names = L["Region"]
    years = sorted({int(k[3]) for k in votes_raw})
    V = lambda r, p, y: votes_raw.get((r, p, "ME0104B6", str(y))) or 0  # noqa: E731
    S = lambda r, p, y: seats_raw.get((r, p, "ME0104C3", str(y))) or 0  # noqa: E731
    EL = lambda r, y: elig_raw.get((r, "ME0104B3", str(y))) or 0  # noqa: E731
    vr_all = [r for r in names if r.startswith("VR") and r != "VR00"]
    kom = sorted(r for r in names if not r.startswith("VR") and r != "00")

    elections = []
    dists = {}
    for y in years:
        dist = [r for r in vr_all if sum(S(r, p, y) for p in ORDER if p != "ÖVRIGA") > 0]
        votes, result = {}, {}
        for r in dist:
            vv = {p: V(r, p, y) for p in VOTE_PARTIES if V(r, p, y)}
            if y == 1991:
                share = NYD_1991 / sum(V(x, "ÖVRIGA", y) for x in dist)
                vv["NYD"] = round(vv["ÖVRIGA"] * share)
                vv["ÖVRIGA"] -= vv["NYD"]
            votes[r] = vv
            result[r] = {p: S(r, p, y) for p in ORDER if S(r, p, y)}
        national = {p: S("VR00", p, y) for p in ORDER if S("VR00", p, y)}
        e = {
            "year": y, "seats": sum(national.values()), "rules": rules(y), "districts": dist,
            "eligible": {r: EL(r, y) for r in dist} | {"00": EL("00", y)},
            "invalid": sum(V(r, "OGILTIGA", y) for r in dist),
            "nonvoters": sum(V(r, "VALSKOLKARE", y) for r in dist),
            "votes": votes, "result": result, "nationalResult": national,
        }
        assert sum(sum(x.values()) for x in result.values()) == e["seats"], y
        elections.append(e)
        dists[y] = dist
    membership_by_year = assign_all(years, dists, kom, V, EL)

    # Kommuner: stemmer per parti, stemmeberettigede, valkrets.
    kom_out = {"kolonner": ["stemmeberettigede", "godkjente"] + VOTE_PARTIES, "valg": {}, "valkrets": {}}
    for y in years:
        rows = {}
        for k in kom:
            vals = [V(k, p, y) for p in VOTE_PARTIES]
            if sum(vals) == 0:
                continue
            rows[k] = [EL(k, y), sum(vals)] + vals
        kom_out["valg"][str(y)] = rows
        kom_out["valkrets"][str(y)] = membership_by_year[y]
    kom_out["kommuner"] = {k: names[k] for k in kom}

    out = {
        "source": "SCB Statistikdatabasen, tabell ME0104T3, Riksdagsmandat og RiksdagsvalRostb7698.",
        "parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIES.items()},
        "order": ORDER,
        "districts": {r: names[r].replace(" valkrets", "") for r in vr_all},
        "elections": elections,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "sverige.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kom_out, ensure_ascii=False, separators=(",", ":")))
    for e in elections:
        print(e["year"], e["seats"], len(e["districts"]), e["nationalResult"])
    print(f"Skrev sverige.json ({(OUT / 'sverige.json').stat().st_size // 1024} kB) og kommuner.json "
          f"({(OUT / 'kommuner.json').stat().st_size // 1024} kB)")


SKANE = {"VR11", "VR12", "VR13", "VR14", "VR12G", "VR13G"}
VG = {"VR16", "VR17", "VR18", "VR19", "VR20"}


def candidates(k, dist):
    """Mulige valkretser for kommuner som ikke kan bestemmes fra länskoden alene."""
    if k[:2] == "12":
        return [r for r in dist if r in SKANE]
    if k[:2] == "14" or k in ("0642", "0643"):  # Västra Götaland, Mullsjö og Habo (fra Skaraborg 1998)
        return [r for r in dist if r in VG or (k in ("0642", "0643") and r == "VR6")]
    return None


def fixed_district(k, y):
    if k == "0180":
        return "VR1"
    if k[:2] == "01":
        return "VR2"
    if k == "0331":  # Heby: Västmanlands valkrets til og med 2002, deretter Uppsala
        return "VR23" if y <= 2002 else "VR3"
    if k in ("0642", "0643") and y >= 1998:  # Mullsjö og Habo: Jönköping fra 1998
        return "VR6"
    if candidates(k, []) is None:
        return LAN[k[:2]]
    return None


def period(k, y):
    """Skåne fikk nye valkretser i 1994. Västra Götaland fikk nye valkretser i 1998 og ble
    omfordelt igjen i 2018, under de samme kodene (VR16–VR20)."""
    if k[:2] == "12":
        return "gammel" if y <= 1991 else "ny"
    if k[:2] == "14" or k in ("0642", "0643"):
        return "gammel" if y <= 1994 else "1998" if y <= 2014 else "2018"
    return ""


def assign_all(years, dists, kom, V, EL):
    """Valkrets for hver kommune ved hvert valg.

    De fleste kommuner følger länskoden. I Skåne og Västra Götaland løses medlemskapet for
    hver periode med uendret inndeling: Først beholdes forrige periodes sammensetning der den
    fortsatt stemmer eksakt. Deretter løses én valkrets av gangen med minste kvadrater på
    stemmetallene for alle valgene i perioden. Til slutt kontrolleres alt eksakt.
    """
    cols = VOTE_PARTIES + ["OGILTIGA", "VALSKOLKARE"]
    cache = {}

    def vec(r, y):
        if (r, y) not in cache:
            cache[(r, y)] = np.array([V(r, p, y) for p in cols] + [EL(r, y)], float)
        return cache[(r, y)]

    present = {y: [k for k in kom if vec(k, y).sum() > 0] for y in years}
    group = lambda k: "12" if k[:2] == "12" else "14"  # noqa: E731
    # Perioder per gruppe: (gruppe, periode) -> valgår
    periods = defaultdict(list)
    for y in years:
        for g in ("12", "14"):
            k0 = "1214" if g == "12" else "1401"
            periods[(g, period(k0, y))].append(y)
    chosen = {}  # (kommune, periode) -> valkrets
    previous = {}  # gruppe -> {valkrets: set(kommuner)} fra forrige periode
    for (g, per), ys in sorted(periods.items(), key=lambda kv: kv[1][0]):
        pool = sorted({k for y in ys for k in present[y] if fixed_district(k, y) is None and group(k) == g})
        vrs = sorted({r for y in ys for r in dists[y] if candidates(pool[0], dists[y]) and r in candidates(pool[0], dists[y])})
        stacked = lambda ks: np.concatenate([sum((vec(k, y) for k in ks if k in present[y] and fixed_district(k, y) is None),  # noqa: E731
                                                 np.zeros(len(cols) + 1)) for y in ys])

        def target(r):
            out = []
            for y in ys:
                t = vec(r, y).copy()
                for k in present[y]:
                    if fixed_district(k, y) == r:
                        t -= vec(k, y)
                out.append(t)
            return np.concatenate(out)

        assigned = {}
        for r, ks in previous.get(g, {}).items():
            ks = [k for k in ks if k in pool]
            if r in vrs and ks and np.allclose(stacked(ks), target(r)):
                assigned[r] = set(ks)
        while True:
            left = [k for k in pool if not any(k in v for v in assigned.values())]
            todo = [r for r in vrs if r not in assigned]
            if not todo:
                break
            if len(todo) == 1:
                assigned[todo[0]] = set(left)
                break
            A = np.column_stack([stacked([k]) for k in left])
            progress = False
            for r in todo:
                x, *_ = np.linalg.lstsq(A, target(r), rcond=None)
                ks = {k for k, xi in zip(left, x) if round(xi) == 1}
                if ks and np.allclose(stacked(ks), target(r)):
                    assigned[r] = ks
                    progress = True
                    break
            if not progress:
                raise SystemExit(f"Klarte ikke å bestemme valkretsene i gruppe {g}, periode {per} ({ys})")
        for r, ks in assigned.items():
            for k in ks:
                chosen[(k, per)] = r
        previous[g] = assigned

    out = {}
    for y in years:
        res = {k: fixed_district(k, y) or chosen[(k, period(k, y))] for k in present[y]}
        for r in dists[y]:
            total = sum((vec(k, y) for k, rr in res.items() if rr == r), np.zeros(len(cols) + 1))
            if not np.allclose(total, vec(r, y)):
                raise SystemExit(f"{y}: kommunene summerer ikke til {r}")
        out[y] = res
    return out


if __name__ == "__main__":
    main()
