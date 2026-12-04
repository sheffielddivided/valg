#!/usr/bin/env python3
"""Bygger prognose/frankrike-2027/data/frankrike2027.json fra rådataene som hent_data.py har lagret.

Målingene leses fra Wikipedia-tabellene. Hver måling kan ha flere hypoteser (kandidatoppsett), som beholdes.
Markedene leses fra Polymarket. Plassholdere («Candidate A» …) og «Other» tas ut.
"""
import datetime
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import wikitabell  # noqa: E402
from hent_data import EVENTS, price  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[3]
RAW = ROOT / "data" / "prognose" / "frankrike-2027" / "raw"
OUT = ROOT / "prognose" / "frankrike-2027" / "data" / "frankrike2027.json"

FORSTE_RUNDE = "2027-04-18"
MONTHS = {m: i + 1 for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}

# Parti og farge for kandidatene som er mest aktuelle. Andre får fargen Wikipedia bruker for partiet.
KANDIDATER = {
    "Marine Le Pen": ("RN", "#1f3a93"),
    "Jordan Bardella": ("RN", "#4a63b8"),
    "Jean-Luc Mélenchon": ("LFI", "#c63b2a"),
    "David Lisnard": ("Nouvelle Énergie", "#0b8fa8"),
    "Édouard Philippe": ("Horizons", "#5fb3d9"),
    "Raphaël Glucksmann": ("Place publique / PS", "#e0457b"),
    "Gabriel Attal": ("Renaissance", "#e8a200"),
    "Bruno Retailleau": ("LR", "#2b5fd9"),
    "Éric Zemmour": ("Reconquête", "#5a3d2b"),
    "François Hollande": ("PS", "#f08aa0"),
    "Fabien Roussel": ("PCF", "#8c0f1d"),
    "Marine Tondelier": ("Les Écologistes", "#3d9a3d"),
    "Dominique de Villepin": ("La France humaniste", "#8b7f4a"),
    "Nathalie Arthaud": ("LO", "#6b0000"),
    "Nicolas Dupont-Aignan": ("DLF", "#6c7bb0"),
    "François Ruffin": ("Debout !", "#d9822b"),
    "Teddy Riner": ("uavhengig", "#9a9a9a"),
    "Christine Lagarde": ("uavhengig", "#7d8a99"),
    "Natacha Polony": ("uavhengig", "#a07a9a"),
    "François Asselineau": ("UPR", "#4d6b5a"),
    "Florian Philippot": ("Les Patriotes", "#3c5b8c"),
    "Karim Bouamrane": ("PS", "#f4a6b8"),
}
NOT_CANDIDATES = {"Abs.", "Abstention", "Others", "Blank", "Undecided"}


def clean_name(s):
    return re.sub(r"\s*\(.*?\)\s*$", "", s).strip()


def parse_date(s):
    """'27–30 Nov 2026', '31 Aug – 1 Sep 2026', '9 Nov 2026' -> (start, slutt) som ISO-datoer."""
    s = s.replace("–", "-").replace("—", "-")
    years = re.findall(r"\b(20\d\d)\b", s)
    pairs = re.findall(r"(\d{1,2})\s*([A-Z][a-z]{2})", s)
    if not years or not pairs:
        return None
    y = int(years[-1])
    d2, m2 = int(pairs[-1][0]), MONTHS.get(pairs[-1][1])
    if not m2:
        return None
    first = re.match(r"\s*(\d{1,2})", s)
    d1 = int(first.group(1)) if first else d2
    m1 = MONTHS.get(pairs[0][1], m2) if len(pairs) > 1 else m2
    y1 = int(years[0]) if len(years) > 1 else (y - 1 if m1 > m2 else y)
    try:
        return datetime.date(y1, m1, d1).isoformat(), datetime.date(y, m2, d2).isoformat()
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


def parse_n(s):
    s = re.sub(r"[^\d]", "", s)
    return int(s) if s else None


def first_round(tables, colors, events):
    polls = []
    for t in tables:
        if t["heads"][0] != "First round" or not t["grid"]:
            continue
        head = t["grid"][0]
        cols = {}
        for i, c in enumerate(head[3:], start=3):
            name = clean_name(c["text"])
            if name and name not in NOT_CANDIDATES:
                cols[i] = name
                if len(t["grid"]) > 1 and i < len(t["grid"][1]):
                    m = re.search(r"background:\s*(#[0-9A-Fa-f]{6})", t["grid"][1][i]["style"])
                    if m:
                        colors.setdefault(name, m.group(1))
        cur = None
        for row in t["grid"][1:]:
            if len(row) >= 3 and not row[0]["text"] and parse_date(row[1]["text"]) and row[2]["text"]:
                events.append({"dato": parse_date(row[1]["text"])[1], "tekst": row[2]["text"]})  # hendelser i tabellen
                continue
            if len(row) < 4 or not row[0]["text"] or "election" in row[0]["text"].lower():
                continue
            dates = parse_date(row[1]["text"])
            vals = {cols[i]: parse_pct(row[i]["text"]) for i in cols if i < len(row)}
            vals = {k: v for k, v in vals.items() if v is not None}
            if not dates or len(vals) < 3:
                continue
            key = (row[0]["text"], dates, row[2]["text"])  # samme institutt, felt og utvalg = samme måling
            if not cur or cur["_key"] != key:
                cur = {"_key": key, "firma": row[0]["text"], "url": row[0]["href"], "start": dates[0], "slutt": dates[1], "n": parse_n(row[2]["text"]), "hyp": []}
                polls.append(cur)
            cur["hyp"].append(vals)
    for p in polls:
        del p["_key"]
    polls.sort(key=lambda p: (p["slutt"], p["firma"]), reverse=True)
    return polls


def second_round(tables, names):
    def full(surname):
        hits = [n for n in names if n.endswith(" " + surname) or n == surname]
        return hits[0] if hits else surname

    polls = []
    for t in tables:
        h = t["heads"]
        if h[0] != "Second round" or not t["grid"]:
            continue
        title = h[2] or h[1]
        if " vs. " not in title:
            continue
        a, b = (full(x.strip()) for x in title.split(" vs. "))
        hdr = next((r for r in t["grid"] if len(r) >= 5 and r[3]["text"] and not parse_date(r[1]["text"])), None)
        if hdr and hdr[3]["text"].startswith(b.split()[-1]) and not hdr[3]["text"].startswith(a.split()[-1]):
            a, b = b, a
        for row in t["grid"]:
            if len(row) < 5 or not row[0]["text"]:
                continue
            dates = parse_date(row[1]["text"])
            va, vb = parse_pct(row[3]["text"]), parse_pct(row[4]["text"])
            if not dates or va is None or vb is None:
                continue
            polls.append({"par": [a, b], "firma": row[0]["text"], "url": row[0]["href"], "start": dates[0], "slutt": dates[1],
                          "n": parse_n(row[2]["text"]), "a": va, "b": vb, "aktuell": h[1] != "No longer candidates"})
    polls.sort(key=lambda p: (p["slutt"], p["firma"]), reverse=True)
    return polls


def markets():
    out = {}
    for key, slug in EVENTS.items():
        ev = json.loads((RAW / "polymarket" / f"{slug}.json").read_text())[0]
        hist = json.loads((RAW / "polymarket" / f"historikk_{slug}.json").read_text())
        rows = []
        for m in ev["markets"]:
            name = m.get("groupItemTitle") or ""
            if m.get("closed") or re.fullmatch(r"Candidate [A-Z]+", name) or name == "Other" or float(m.get("volume") or 0) <= 0:
                continue
            rows.append({"navn": name, "p": round(price(m), 4), "bud": float(m.get("bestBid") or 0), "salg": float(m.get("bestAsk") or 0),
                         "volum": round(float(m.get("volume") or 0)), "uke": round(float(m.get("oneWeekPriceChange") or 0), 4)})
        rows.sort(key=lambda r: -r["p"])
        hh = {}
        for name, pts in hist.items():
            if name == "Other" or re.fullmatch(r"Candidate [A-Z]+", name):
                continue
            hh[name] = [[datetime.datetime.fromtimestamp(p["t"], datetime.timezone.utc).date().isoformat(), round(p["p"], 4)] for p in pts]
        out[key] = {"tittel": ev["title"], "slug": slug, "url": f"https://polymarket.com/event/{slug}", "volum": round(float(ev.get("volume") or 0)),
                    "likviditet": round(float(ev.get("liquidity") or 0)), "kurser": rows, "historikk": hh}
    return out


def main():
    tables = wikitabell.tables((RAW / "wikipedia.html").read_text(encoding="utf-8"))
    colors = {}
    events = []
    forste = first_round(tables, colors, events)
    events = sorted({(e["dato"], e["tekst"]) for e in events}, reverse=True)
    names = sorted({n for p in forste for h in p["hyp"] for n in h})
    andre = second_round(tables, names)
    marked = markets()
    alle = set(names) | {n for p in andre for n in p["par"]} | {r["navn"] for m in marked.values() for r in m["kurser"]}
    kandidater = {n: {"parti": KANDIDATER.get(n, ("", None))[0], "farge": KANDIDATER.get(n, (None, None))[1] or colors.get(n, "#9a9a9a")} for n in sorted(alle)}
    kilder = json.loads((RAW / "kilder.json").read_text())
    data = {
        "meta": {"hentet": kilder["hentet"], "forsteRunde": FORSTE_RUNDE,
                 "kilder": [{"fil": k, "url": v["url"], "sha256": v["sha256"]} for k, v in kilder["filer"].items()]},
        "kandidater": kandidater, "forste": forste, "andre": andre, "marked": marked,
        "hendelser": [{"dato": d, "tekst": t} for d, t in events],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(forste)} målinger av første runde ({sum(len(p['hyp']) for p in forste)} hypoteser), {len(andre)} av andre runde, "
          f"{len(kandidater)} kandidater, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
