#!/usr/bin/env python3
"""Bygger land/norge/data/kommuner.json: stemmer per partifamilie for hver av dagens
357 kommuner (inndelingen fra 2024) ved alle stortingsvalg 1945–2025.

SSB oppgir kommunetallene slik kommunene var ved hvert valg (744 kommuner i 1945, 357 i
2025). For å kunne vise utviklingen på ett kart regnes alle tall om til dagens kommuner
ved hjelp av SSBs register over kommuneendringer (Klass 131):

  * Sammenslåinger og nye kommunenummer: tallene følger kommunen til den nye koden.
  * Delinger der den gamle koden lever videre (typisk grensejusteringer der en krets
    flyttes): hele kommunen beholdes på den gamle koden.
  * Delinger der den gamle kommunen opphører og fordeles på flere: stemmene fordeles
    etter antall stemmeberettigede i etterfølgerne ved første valg etter delingen
    (likt hvis det ikke finnes). Kommuner som får slike bidrag, markeres som tilnærmet
    for det valget.

Summen av stemmer er den samme før og etter omregningen (kontrolleres).
"""
import csv
import json
import pathlib
import sys
from collections import defaultdict

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from bygg_data import FAMILY, FAMILY_ORDER, VR_DISTRICT  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "norge" / "raw" / "kommuner"
OUT = ROOT / "land" / "norge" / "data" / "kommuner.json"
YEARS = [1945, 1949] + list(range(1953, 2026, 4))
COLUMNS = [f for f in FAMILY_ORDER]  # inkl. FL (1981) og «andre»


def norm(code):
    """SSB merker gjenbrukte koder med «u»/«ut» (f.eks. 0119u Øymark). Klass bruker bare tallet."""
    return "".join(ch for ch in code if ch.isdigit())


def load_votes():
    rows = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))  # år -> kode -> familie -> n
    labels = {}
    with open(RAW / "08092_kommuner.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            fam = FAMILY.get(r["parti"], "andre")
            rows[int(r["aar"])][norm(r["kode"])][fam] += int(r["stemmer"])
    with open(RAW / "regioner.json", encoding="utf-8") as f:
        labels = json.load(f)
    return rows, labels


def load_eligible():
    out = defaultdict(dict)
    with open(RAW / "08093_kommuner.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            out[int(r["aar"])][norm(r["kode"])] = int(r["stemmeberettigede"])
    return out


def load_changes():
    data = json.loads((RAW / "klass131_endringer.json").read_text(encoding="utf-8"))
    by_date = defaultdict(lambda: defaultdict(set))
    for c in data["codeChanges"]:
        if c["newCode"]:
            by_date[c["changeOccurred"]][c["oldCode"]].add(c["newCode"])
    return sorted(by_date.items())


def split_weights(succ, date, eligible):
    """Vekter for en deling: stemmeberettigede i etterfølgerne ved første valg etter datoen."""
    for y in YEARS:
        if f"{y}-09-01" > date:
            w = {s: eligible[y].get(s, 0) for s in succ}
            if all(w.values()):
                tot = sum(w.values())
                return {s: n / tot for s, n in w.items()}
    return {s: 1 / len(succ) for s in succ}


def remap(values, year, changes, eligible):
    """values: {kode: {nøkkel: n}} for kommunene ved valget. Returnerer tall på 2024-koder
    og mengden 2024-koder som har fått likt fordelte bidrag."""
    cutoff = f"{year}-09-01"
    state = {k: (dict(v), False) for k, v in values.items()}
    for date, mapping in changes:
        if date <= cutoff:
            continue
        nxt = {}

        def add(code, vec, approx):
            cur, a = nxt.get(code, ({}, False))
            for kk, n in vec.items():
                cur[kk] = cur.get(kk, 0) + n
            nxt[code] = (cur, a or approx)

        for code, (vec, approx) in state.items():
            succ = mapping.get(code)
            if not succ:
                add(code, vec, approx)
            elif len(succ) == 1:
                add(next(iter(succ)), vec, approx)
            elif code in succ:
                add(code, vec, approx)
            else:
                weights = split_weights(succ, date, eligible)
                for s in sorted(succ):
                    add(s, {kk: n * weights[s] for kk, n in vec.items()}, True)
        state = nxt
    return {k: v for k, (v, _) in state.items()}, {k for k, (_, a) in state.items() if a}


def main():
    votes, labels = load_votes()
    eligible = load_eligible()
    changes = load_changes()
    membership = json.loads((RAW / "valgdistrikt_kommuner_2025.json").read_text(encoding="utf-8"))
    current = sorted(membership)

    kommuner = {}
    for code in current:
        m = membership[code]
        kommuner[code] = {
            "navn": labels.get(code, m["navn"]),
            "distrikt": VR_DISTRICT.get(m["distrikt_nr"], "v" + m["distrikt_nr"]),
        }

    out_years, approx_years = {}, {}
    for y in YEARS:
        combined = {}
        for code, fams in votes[y].items():
            vec = dict(fams)
            vec["_stb"] = eligible[y].get(code, 0)
            combined[code] = vec
        for code, n in eligible[y].items():  # kommuner med stemmeberettigede, men uten stemmer
            combined.setdefault(code, {"_stb": n})
        mapped, approx = remap(combined, y, changes, eligible)
        unknown = set(mapped) - set(current)
        if unknown:
            raise SystemExit(f"{y}: koder uten plass i 2024-inndelingen: {sorted(unknown)}")
        before = sum(sum(v for k, v in vec.items() if k != "_stb") for vec in combined.values())
        after = sum(sum(v for k, v in vec.items() if k != "_stb") for vec in mapped.values())
        assert abs(before - after) < 0.5, (y, before, after)
        rows = {}
        for code in current:
            vec = mapped.get(code, {})
            valid = sum(v for k, v in vec.items() if k != "_stb")
            rows[code] = [round(vec.get("_stb", 0)), round(valid)] + [round(vec.get(f, 0)) for f in COLUMNS]
        out_years[str(y)] = rows
        approx_years[str(y)] = sorted(approx)
        print(f"{y}: {len(combined)} kommuner -> {len(mapped)} av {len(current)}, {len(approx)} tilnærmet, {before:.0f} stemmer")

    out = {
        "kilde": "SSB tabell 08092 og 08093 (kommunetall), SSB Klass 131 (kommuneendringer), valgresultat.no (valgdistrikt).",
        "kolonner": ["stemmeberettigede", "godkjente"] + COLUMNS,
        "kommuner": kommuner,
        "valg": out_years,
        "tilnaermet": approx_years,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"Skrev {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
