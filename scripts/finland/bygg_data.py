#!/usr/bin/env python3
"""Bygger land/finland/data/*.json fra rådataene i data/finland/raw (se hent_data.py).

Nasjonalt 1919–2023: ParlGov (parlgov.org, CC BY-SA), stemmeandel og seter per parti. Ålands sete i 2023
mangler i ParlGov og er lagt inn (Ålands koalition).
Valgdeltakelse 1908–2023: Tilastokeskus 12i9 (finske statsborgere bosatt i Finland).
Valgkretser og kommuner 1983–2023: Tilastokeskus 13sw (stemmer per parti, valgkrets og kommune) og 13sv
(stemmeberettigede og stemmegivende). Seter per valgkrets 2003–2023: Tilastokeskus 13t4.
Valgkretsene er slått sammen til inndelingen fra 2015 (Kymi + Sør-Savo = Sørøst-Finland,
Nord-Savo + Nord-Karelen = Savo-Karelen) for hele perioden.

Utdata:
  land/finland/data/finland.json    nasjonale tall per valg og valgkretser 1983–2023
  land/finland/data/kommuner.json   stemmer per parti per kommune 2015, 2019 og 2023
"""
import collections
import csv
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "finland" / "raw"
OUT = ROOT / "land" / "finland" / "data"

PARTIES = {
    "VAS": {"name": "Vasemmistoliitto (SKDL til 1987)", "short": "VAS", "color": "#f00a64"},
    "SDP": {"name": "Sosialdemokratene (SDP)", "short": "SDP", "color": "#e11931"},
    "VIHR": {"name": "De grønne (Vihreät)", "short": "VIHR", "color": "#61bf1a"},
    "KESK": {"name": "Sentrumspartiet (Agrarforbundet til 1965)", "short": "KESK", "color": "#01954b"},
    "LIB": {"name": "Liberale (Edistyspuolue, LKP)", "short": "Liberale", "color": "#f2a300"},
    "RKP": {"name": "Svenska folkpartiet (RKP) og Åland", "short": "SFP", "color": "#ffc72c"},
    "KD": {"name": "Kristendemokratene (KD)", "short": "KD", "color": "#2b67c9"},
    "KOK": {"name": "Samlingspartiet (Kokoomus)", "short": "KOK", "color": "#006288"},
    "PS": {"name": "Perussuomalaiset (SMP til 1995)", "short": "PS", "color": "#0a1f44"},
    "IKL": {"name": "Ytre høyre (IKL, 1933–1939)", "short": "IKL", "color": "#5c3317"},
    "LIIKE": {"name": "Liike Nyt", "short": "Liike", "color": "#b0257f"},
    "OTH": {"name": "Andre", "short": "Andre", "color": "#a3a3a3"},
}
ORDER = ["VAS", "SDP", "VIHR", "OTH", "KESK", "LIB", "RKP", "KD", "LIIKE", "KOK", "PS", "IKL"]
PG = {"DL|VAS": "VAS", "Deva": "VAS", "SV": "VAS", "SSDP": "SDP", "TPSL": "SDP", "VIHR": "VIHR", "Eko": "VIHR", "KESK": "KESK",
      "SPP": "KESK", "PMP": "KESK", "KE|SLK": "LIB", "NSP": "LIB", "VL": "LIB", "RKP-SFP": "RKP", "AS": "RKP", "KD": "KD", "SKrTL": "KD",
      "KOK": "KOK", "SP|P": "PS", "SKYP": "PS", "IK": "IKL", "LN": "LIIKE"}
SF = {"KOK": "KOK", "PS": "PS", "SDP": "SDP", "KESK": "KESK", "VIHR": "VIHR", "VAS": "VAS", "RKP": "RKP", "KD": "KD", "LIBE": "LIB", "LIIKE": "LIIKE"}
DISTRICTS = {"01": "Helsinki", "02": "Uusimaa", "03": "Egentliga Finland", "04": "Satakunta", "05": "Åland", "06": "Tavastland", "07": "Birkaland",
             "08": "Sydöstra Finland", "09": "Savolax-Karelen", "10": "Vasa", "11": "Mellersta Finland", "12": "Uleåborg", "13": "Lappland"}
DISTRICTS_FI = {"01": "Helsinki", "02": "Uusimaa", "03": "Varsinais-Suomi", "04": "Satakunta", "05": "Ahvenanmaa", "06": "Häme", "07": "Pirkanmaa",
                "08": "Kaakkois-Suomi", "09": "Savo-Karjala", "10": "Vaasa", "11": "Keski-Suomi", "12": "Oulu", "13": "Lappi"}
MERGE = {"81": "08", "82": "08", "91": "09", "92": "09"}


def jstat(path):
    d = json.load(open(path, encoding="utf-8"))
    ids, sizes, vals = d["id"], d["size"], d["value"]
    cats = [d["dimension"][k]["category"] for k in ids]
    idx = [sorted(c["index"].items(), key=lambda kv: kv[1]) for c in cats]
    labels = [c["label"] for c in cats]
    out = []
    import itertools
    for n, combo in enumerate(itertools.product(*[range(s) for s in sizes])):
        v = vals[n] if isinstance(vals, list) else vals.get(str(n))
        out.append(({ids[i]: idx[i][j][0] for i, j in enumerate(combo)}, v))
    return out, labels, ids


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # valgdeltakelse
    rows, _, _ = jstat(RAW / "px_12i9.json")
    turnout = {}
    for k, v in rows:
        if k["contentscode"] == "evaa_aanpros_suom_as_skans" and v is not None:
            turnout[int(k["timeperiod_y"])] = v
    # nasjonalt fra ParlGov
    pg = collections.defaultdict(list)
    for r in csv.DictReader(open(RAW / "parlgov_fin.csv", encoding="utf-8")):
        y = int(r["election_date"][:4])
        if y >= 1919:
            pg[y].append(r)
    pg[2023].append({"party_name_short": "AS", "party_name_english": "Aland Coalition", "vote_share": "0.4", "seats": "1"})
    elections = []
    for y in sorted(pg):
        votes = collections.Counter()
        seats = collections.Counter()
        parties = []
        for r in pg[y]:
            # 1933: IKL stilte på felleslister med Kokoomus; stemmene står hos KOK, så setene regnes dit også
            f = "KOK" if (y == 1933 and r["party_name_short"] == "IK") else PG.get(r["party_name_short"], "OTH")
            share = float(r["vote_share"] or 0)
            s = int(r["seats"] or 0)
            votes[f] += share
            seats[f] += s
            if s or share >= 0.5:
                parties.append([r["party_name_short"], r["party_name_english"], share, s])
        rest = max(0.0, 100 - sum(votes.values()))
        votes["OTH"] += rest
        elections.append({"year": y, "votes": {k: round(v, 2) for k, v in votes.items()}, "seats": dict(seats), "seatsTotal": 200,
                          "turnout": turnout.get(y), "parties": sorted(parties, key=lambda p: -p[3])})
        assert sum(seats.values()) == 200, (y, sum(seats.values()))
    # valgkretser 1983–2023
    seats_d = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    rows, labels, _ = jstat(RAW / "px_13t4.json")
    plab = labels[2]
    for k, v in rows:
        if not v or k["puolue_4_20230303"] == "SSS" or k["aanestysalue_26_20230101"] == "SSS":
            continue
        lab = plab[k["puolue_4_20230303"]]
        seats_d[int(k["timeperiod_y"])][k["aanestysalue_26_20230101"][2:]][SF.get(lab, "OTH")] += int(v)
    districts = {}
    kommuner = {}
    for y in range(1983, 2024, 4):
        if y > 2023:
            break
        rows, labels, _ = jstat(RAW / f"px_13sw_{y}.json")
        plab, klab = labels[2], labels[3]
        dv = collections.defaultdict(collections.Counter)
        mv = collections.defaultdict(collections.Counter)
        for k, v in rows:
            p = k["puolue_19_20230101"]
            if not v or p == "SSS":
                continue
            area = k["kunta_109_20230101"]
            f = SF.get(plab[p], "OTH")
            if area.endswith("0000") and area != "SSS":
                code = MERGE.get(area[:2], area[:2])
                dv[code][f] += int(v)
            elif area != "SSS" and len(area) == 6 and not area.endswith("0000"):
                mv[area[3:]][f] += int(v)
        # stemmeberettigede per krets og kommune
        rows2, labels2, _ = jstat(RAW / f"px_13sv_{y}.json")
        klab2 = labels2[2]
        el = collections.Counter()
        vo = collections.Counter()
        mel = collections.Counter()
        mvo = collections.Counter()
        for k, v in rows2:
            area = k["kunta_109_20230101"]
            if v is None or not area[:6].isdigit():
                continue
            target = (el, vo) if area.endswith("0000") else (mel, mvo)
            code = MERGE.get(area[:2], area[:2]) if area.endswith("0000") else area[3:]
            if k["contentscode"] == "evaa_ao":
                target[0][code] += int(v)
            elif k["contentscode"] == "evaa_aanest":
                target[1][code] += int(v)
        # Åland: lokale lister (Ålands koalition) regnes til samme familie som i den nasjonale serien
        if "05" in dv:
            dv["05"]["RKP"] += dv["05"].pop("OTH", 0)
            if "OTH" in seats_d[y].get("05", {}):
                seats_d[y]["05"]["RKP"] += seats_d[y]["05"].pop("OTH")
        yy = {}
        for code, v in sorted(dv.items()):
            yy[code] = {"votes": dict(v), "seats": dict(seats_d[y].get(code, {})), "eligible": el[code], "voters": vo[code]}
        districts[str(y)] = yy
        tot_seats = sum(sum(d["seats"].values()) for d in yy.values())
        print(y, "kretser", len(yy), "seter", tot_seats, "kommuner", len(mv))
        if y in (2015, 2019, 2023):
            names = {k[3:]: lab.split(" ", 1)[1] for k, lab in klab.items() if len(k) == 6 and not k.endswith("0000") and " " in lab}
            dist_of = {}
            cur = None
            for k in klab:
                if k.endswith("0000") and k != "SSS":
                    cur = MERGE.get(k[:2], k[:2])
                elif len(k) == 6:
                    dist_of[k[3:]] = cur
            for c, v in mv.items():
                if dist_of.get(c) == "05":  # Åland: lokale lister
                    v["RKP"] += v.pop("OTH", 0)
            kommuner[str(y)] = {c: {"n": names.get(c, c), "d": dist_of.get(c), "v": dict(v), "el": mel[c], "vo": mvo[c]} for c, v in mv.items()}
    data = {"parties": PARTIES, "order": ORDER, "districts": DISTRICTS, "districtsFi": DISTRICTS_FI, "elections": elections, "byDistrict": districts}
    (OUT / "finland.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    (OUT / "kommuner.json").write_text(json.dumps(kommuner, ensure_ascii=False, separators=(",", ":")))
    print("skrev", OUT, len(elections), "valg")


if __name__ == "__main__":
    main()
