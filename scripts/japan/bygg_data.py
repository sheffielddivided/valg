#!/usr/bin/env python3
"""Bygger land/japan/data/japan.json fra MIC-filene som hent_data.py har lagret.

Kretsvalget: én fane per krets med kandidatene (rad «候補者名»), partiene (rad «…政党名») og summen for kretsen
(raden som slutter på «合計» eller «計»). Vinneren er kandidaten med flest stemmer. Listevalget: partienes stemmer
per prefektur og blokk. Setene per parti i kretsene og på listene kommer fra MICs sammendragstabell over valgte;
kretsvinnerne kontrolleres mot den. Listesetene regnes også ut med d'Hondt per blokk for å finne setene partiene
skulle hatt, men mistet fordi listen var tom (kandidatene var allerede valgt i en krets eller fikk for få stemmer).
    python3 scripts/japan/bygg_data.py
"""
import json
import pathlib
import re
import unicodedata
from collections import Counter, defaultdict

import openpyxl
import xlrd

ROT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROT / "data" / "japan" / "raw" / "soumu"
UT = ROT / "land" / "japan" / "data" / "japan.json"

VALG = {"45": ("2009", "2009-08-30"), "46": ("2012", "2012-12-16"), "47": ("2014", "2014-12-14"),
        "48": ("2017", "2017-10-22"), "49": ("2021", "2021-10-31"), "50": ("2024", "2024-10-27"),
        "51": ("2026", "2026-02-08")}

PREF = ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県",
        "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県",
        "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県",
        "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"]
PREF_NO = ["Hokkaido", "Aomori", "Iwate", "Miyagi", "Akita", "Yamagata", "Fukushima", "Ibaraki", "Tochigi", "Gunma",
           "Saitama", "Chiba", "Tokyo", "Kanagawa", "Niigata", "Toyama", "Ishikawa", "Fukui", "Yamanashi", "Nagano",
           "Gifu", "Shizuoka", "Aichi", "Mie", "Shiga", "Kyoto", "Osaka", "Hyogo", "Nara", "Wakayama", "Tottori",
           "Shimane", "Okayama", "Hiroshima", "Yamaguchi", "Tokushima", "Kagawa", "Ehime", "Kochi", "Fukuoka", "Saga",
           "Nagasaki", "Kumamoto", "Oita", "Miyazaki", "Kagoshima", "Okinawa"]
BLOKK_PREF = {"北海道": [1], "東北": [2, 3, 4, 5, 6, 7], "北関東": [8, 9, 10, 11], "南関東": [12, 14, 19],
              "東京都": [13], "北陸信越": [15, 16, 17, 18, 20], "東海": [21, 22, 23, 24],
              "近畿": [25, 26, 27, 28, 29, 30], "中国": [31, 32, 33, 34, 35], "四国": [36, 37, 38, 39],
              "九州": [40, 41, 42, 43, 44, 45, 46, 47]}
BLOKK_NO = {"北海道": "Hokkaido", "東北": "Tohoku", "北関東": "Nord-Kanto", "南関東": "Sør-Kanto", "東京都": "Tokyo",
            "北陸信越": "Hokuriku-Shinetsu", "東海": "Tokai", "近畿": "Kinki", "中国": "Chugoku", "四国": "Shikoku",
            "九州": "Kyushu"}
PREF_BLOKK = {p: b for b, ps in BLOKK_PREF.items() for p in ps}

PARTIER = {
    "LDP": ("Det liberaldemokratiske partiet (LDP)", "LDP", "#2f8f46"),
    "KOM": ("Komeito", "Komeito", "#e86aa0"),
    "CDP": ("Demokratene (DPJ, fra 2017 CDP)", "Dem.", "#1f4e9e"),
    "CRA": ("Sentrumsreformalliansen (CDP og Komeito)", "Sentrum", "#6a4fa3"),
    "ISH": ("Ishin (Gjenreisningspartiet)", "Ishin", "#8aa61a"),
    "DPFP": ("Det demokratiske folkepartiet (DPFP)", "DPFP", "#f2b700"),
    "KIB": ("Håpets parti (Kibō)", "Kibō", "#2a9d8f"),
    "YP": ("Ditt parti (Minna)", "Minna", "#f39a1e"),
    "JCP": ("Japans kommunistiske parti", "JCP", "#c8102e"),
    "SDP": ("Det sosialdemokratiske partiet", "SDP", "#47b5e6"),
    "REI": ("Reiwa Shinsengumi", "Reiwa", "#d6007e"),
    "SAN": ("Sanseitō", "Sanseitō", "#e8701a"),
    "CON": ("Japans konservative parti", "Konserv.", "#34495e"),
    "TMR": ("Team Mirai", "Mirai", "#4fb0c6"),
    "IND": ("Uavhengige", "Uavh.", "#9e9e9e"),
    "OTH": ("Andre partier", "Andre", "#c8c3b8"),
}
ORDEN = ["JCP", "SDP", "REI", "CDP", "CRA", "TMR", "DPFP", "KIB", "YP", "KOM", "IND", "OTH", "ISH", "SAN", "CON", "LDP"]
NAVN = {
    "自由民主党": "LDP", "公明党": "KOM", "民主党": "CDP", "民進党": "CDP", "立憲民主党": "CDP", "中道改革連合": "CRA",
    "日本維新の会": "ISH", "維新の党": "ISH", "おおさか維新の会": "ISH", "国民民主党": "DPFP", "希望の党": "KIB",
    "みんなの党": "YP", "日本共産党": "JCP", "社会民主党": "SDP", "れいわ新選組": "REI", "参政党": "SAN",
    "日本保守党": "CON", "チームみらい": "TMR", "無所属": "IND", "（無所属）": "IND",
}


# Feil i MICs kommunefiler, rettet slik at kretsvinnerne stemmer med MICs tabell over valgte per prefektur:
#   2017 Fukushima 3: Genba Kōichirō stilte som uavhengig (filen sier 民主党).
#   2017 Shiga 3: stemmetallene står under feil kandidat; vinneren var Takemura Nobuhide (LDP).
#   2021 Yamagata 2: partiene står byttet; Suzuki Norikazu (LDP) vant over Katō Ken'ichi (CDP).
RETTELSER = {
    ("48", "福島県第3区"): {"parti": {"げんば 光一郎": "無所属"}},
    ("48", "滋賀県第3区"): {"stemmer": {"武村 のぶひで": 78724, "小川 やすえ": 48018, "石堂 あつし": 15502}},
    ("49", "山形県第2区"): {"parti": {"すずきのりかず": "自由民主党", "加藤けんいち": "立憲民主党"}},
}


def parti(n):
    n = re.sub(r"[(（](前|元|新)[)）]$", "", n.strip().replace("　", "").replace(" ", ""))
    return NAVN.get(n) or NAVN.get(n.strip("（）()")) or "OTH"


def norm(s):
    return unicodedata.normalize("NFKC", str(s)).strip()


def nn(s):
    """Partinavn uten mellomrom og linjeskift."""
    return re.sub(r"\s+", "", norm(s))


def tall(x):
    if isinstance(x, (int, float)):
        return int(round(x))
    s = norm(x).replace(",", "").replace(" ", "")
    try:
        return int(round(float(s)))
    except ValueError:
        return None


def ark(path):
    """Alle faner som (navn, rader) med cellene som verdier."""
    if path.suffix == ".xls":
        b = xlrd.open_workbook(path)
        return [(s.name, [s.row_values(i) for i in range(s.nrows)]) for s in b.sheets()]
    b = openpyxl.load_workbook(path, read_only=True, data_only=True)
    return [(s.title, [[c if c is not None else "" for c in r] for r in s.iter_rows(values_only=True)]) for s in b.worksheets]


def pref_av(navn):
    navn = norm(navn)
    for i, p in enumerate(PREF):
        if navn.startswith(p) or navn.startswith(p[:-1]) and p != "北海道":
            return i + 1
    if navn.startswith("北海道"):
        return 1
    raise KeyError(navn)


def kretser(nr):
    ut = []
    sett = set()
    for f in sorted(RAW.joinpath(nr).glob("smd_*")):
        for navn, rr in ark(f):
            ik = next((i for i, r in enumerate(rr) if norm(r[0]) == "候補者名"), None)
            if ik is None:
                continue
            kn = norm(rr[ik - 1][0]) or norm(navn)
            if not re.match(r"(.+?[都道府県])第?(\d+)区", kn.replace(" ", "")):
                stem = f.stem.split("_", 1)[1]
                pref = PREF[int(stem) - 1] if stem.isdigit() else stem
                kn = pref + norm(navn).replace(" ", "")
            if kn in sett:  # samme prefektur lenket to ganger
                continue
            sett.add(kn)
            kand = [(j, norm(c).replace("　", " ").strip()) for j, c in enumerate(rr[ik]) if j and norm(c)]
            kand = [(j, c) for j, c in kand if "得票数" not in c and c != "計"]
            partier = next(r for r in rr[ik + 1:] if "党派名" in norm(r[0]) or "政党名" in norm(r[0]))
            tot = next(r for r in rr[ik + 2:] if norm(r[0]).endswith("計") and norm(r[0]) != "計" or norm(r[0]).endswith("合計"))
            c = []
            for j, n in kand:
                pn = norm(partier[j]).replace("\u3000", "")
                if parti(n) not in ("OTH", "IND") and parti(pn) == "OTH":  # navn og parti har byttet rad
                    n, pn = pn, n
                pn = re.sub(r"[(（](前|元|新)[)）]$", "", pn).strip("（）()") or "無所属"
                n = re.sub(r"\s+", "", n) if nr >= "51" else re.sub(r"\s+", " ", n)
                c.append([n, parti(pn), tall(tot[j]) or 0, 0, pn])
            fix = RETTELSER.get((nr, kn.replace(" ", "")), {})
            for x in c:
                if x[0] in fix.get("parti", {}):
                    x[4] = fix["parti"][x[0]]
                    x[1] = parti(x[4])
                if x[0] in fix.get("stemmer", {}):
                    x[2] = fix["stemmer"][x[0]]
            c.sort(key=lambda x: -x[2])
            c[0][3] = 1
            m = re.match(r"(.+?[都道府県])第?(\d+)区", kn.replace(" ", ""))
            p = pref_av(m.group(1))
            fv = sum(x[2] for x in c)
            k = {"n": f"{PREF_NO[p - 1]} {int(m.group(2))}", "zh": kn, "st": f"{p:02d}", "c": c, "m": 1, "fv": fv,
                 "w": c[0][0], "wp": c[0][1], "pw": round(c[0][2] / fv * 100, 2)}
            if len(c) > 1:
                k.update(r=c[1][0], ru=c[1][1], mg=round((c[0][2] - c[1][2]) / fv * 100, 2))
            else:
                k["uc"] = 1
            ut.append(k)
    return ut


def listestemmer(nr):
    """Partienes listestemmer per prefektur: {pref: {partinavn: stemmer}} og blokken hver prefektur hører til."""
    per_pref = {}
    for f in sorted(RAW.joinpath(nr).glob("pr_*")):
        for navn, rr in ark(f):
            ih = next((i for i, r in enumerate(rr) if "政党名" in norm(r[0]) or "党派名" in norm(r[0])), None)
            if ih is None:
                continue
            hode = rr[ih]
            if not any(norm(c) for c in hode[1:]):  # navnene står på raden under
                ih += 1
                hode = rr[ih]
            kol = [(j, nn(c)) for j, c in enumerate(hode) if j and nn(c) and "得票数" not in nn(c) and nn(c) != "計"]
            for r in rr[ih + 1:]:
                a = norm(r[0]).replace(" ", "")
                if a in ("都計", "道計", "府計", "県計"):
                    a = (norm(navn) if not norm(navn).startswith("Sheet") else f.stem[3:].replace("選挙区", "")).replace(" ", "") + "合計"
                if not a.endswith("合計"):
                    continue
                try:
                    p = pref_av(a)
                except KeyError:
                    continue  # blokksummen
                per_pref[p] = {n: tall(r[j]) or 0 for j, n in kol if tall(r[j])}
    return per_pref


def dhondt(v, n):
    q = sorted(((x / d, p) for p, x in v.items() for d in range(1, n + 1)), reverse=True)[:n]
    return Counter(p for _, p in q)


def sammendrag(nr, fil="valgte"):
    """Offisielle valgte per parti: {partinavn: (kretser, liste)} fra tabellen over valgte (eller per prefektur)."""
    f = next(RAW.joinpath(nr).glob(f"{fil}.*"), None)
    res = defaultdict(lambda: [0, 0])
    for _, rr in ark(f)[:1] if fil == "valgte" else ark(f):
        kol = None
        seksjon = 0
        for r in rr:
            celler = [nn(x) for x in r]
            navn = [(j, c) for j, c in enumerate(celler) if j >= 2 and c and not tall(c) and c not in ("男", "女", "計", "新", "前", "元")]
            if navn and not celler[0] and not celler[1]:
                kol = navn
                seksjon = 0
                continue
            if kol and len(celler) > 1 and celler[1] == "計":
                seksjon += 1
                if seksjon <= 2:
                    for j, n in kol:
                        if j + 2 < len(r):
                            res[n][seksjon - 1] += tall(r[j + 2]) or 0
    return {n: v for n, v in res.items() if any(v)}


def per_prefektur(nr):
    """Offisielle kretsvinnere per prefektur og parti: {«01»: {parti: n}}."""
    f = next(RAW.joinpath(nr).glob("valgte_pref.*"))
    ut = defaultdict(Counter)
    for _, rr in ark(f):
        kol = None
        for r in rr:
            celler = [norm(x).replace(" ", "") for x in r]
            if len(celler) > 2 and celler[1].startswith("定"):
                kol = [(j, c) for j, c in enumerate(celler) if j >= 2 and c] or "neste"
                continue
            if kol == "neste":
                kol = [(j, c) for j, c in enumerate(celler) if j >= 2 and c]
                continue
            if kol and celler and celler[0] in PREF:
                p = f"{PREF.index(celler[0]) + 1:02d}"
                for j, n in kol:
                    if j + 3 < len(r) and tall(r[j + 3]):
                        ut[p][parti(n)] += tall(r[j + 3])
    return ut


def blokkseter(nr):
    """Listesetene per blokk og parti fra MICs tabell over d'Hondt-fordelingen (antall plasser med rangnummer)."""
    f = next(RAW.joinpath(nr).glob("listeseter.*"))
    ut = {}
    blokk = None
    kol = None
    for _, rr in ark(f):
        for r in rr:
            celler = [nn(x) for x in r]
            m = next((re.match(r"<(.+?)選挙区>", c) for c in celler if c.startswith("<")), None)
            if m:
                blokk = m.group(1)
                ut.setdefault(blokk, Counter())
                kol = None
                continue
            navn = [(j, c) for j, c in enumerate(celler) if c and not re.match(r"^[\d.,]+$", c) and c not in ("順位", "除数")]
            if blokk and navn and not kol:
                kol = navn
                continue
            if blokk and kol and "順位" in celler:
                rang = {j for j, c in enumerate(celler) if c == "順位"}
                kol = [(j if j in rang else j - 1, n) for j, n in kol]
                continue
            if blokk and kol and tall(celler[0]) is not None:
                for j, n in kol:
                    if j < len(celler) and tall(celler[j]) is not None and celler[j]:
                        ut[blokk][n] += 1
    return {BLOKK_NO[b]: dict(c) for b, c in ut.items()}


def deltakelse(nr):
    f = next(RAW.joinpath(nr).glob("deltakelse.*"))
    _, rr = ark(f)[0]
    el = to = 0
    per = {}
    for r in rr:
        try:
            p = pref_av(norm(r[0]).replace(" ", ""))
        except KeyError:
            continue
        if norm(r[0]).replace(" ", "") not in PREF:
            continue
        e, t = tall(r[3]) or 0, tall(r[6]) or 0
        per[f"{p:02d}"] = round(t / e * 100, 2)
        el += e
        to += t
    return el, to, per


def main():
    valg, div = [], {}
    for nr, (aar, dato) in VALG.items():
        if not RAW.joinpath(nr).exists():
            print("mangler", nr)
            continue
        kk = kretser(nr)
        lp = listestemmer(nr)
        lv_navn = Counter()
        reg = {}
        blokk = defaultdict(Counter)
        for p, v in lp.items():
            c = Counter()
            for n, x in v.items():
                lv_navn[n] += x
                c[parti(n)] += x
                blokk[PREF_BLOKK[p]][n] += x
            reg[f"{p:02d}"] = {"lv": dict(c)}
        dv, ds = Counter(), Counter()
        for k in kk:
            for x in k["c"]:
                dv[x[1]] += x[2]
                ds[x[1]] += x[3]
        lv = Counter()
        for n, x in lv_navn.items():
            lv[parti(n)] += x
        e = {"id": aar, "year": int(aar), "date": dato, "system": "MMM", "regions": reg,
             "listParties": dict(lv_navn.most_common()),
             "blocks": {BLOKK_NO[b]: dict(v) for b, v in blokk.items()}}
        e["tiers"] = {"d": {"votes": dict(dv), "seats": {k: v for k, v in ds.items() if v}, "n": len(kk)},
                      "l": {"votes": dict(lv), "seats": {}, "n": 0}}
        off = sammendrag(nr)
        e["official"] = off
        e["blockVotes"] = e.pop("blocks")
        ls = Counter()
        osd = Counter()
        for n, (a, b) in off.items():
            ls[parti(n)] += b
            osd[parti(n)] += a
        e["tiers"]["l"]["seats"] = {k: v for k, v in ls.items() if v}
        e["tiers"]["l"]["n"] = sum(ls.values())
        e["blockSeats"] = blokkseter(nr)
        el, to, per = deltakelse(nr)
        e.update(electorate=el, turnout=round(to / el * 100, 2))
        for k, v in per.items():
            e["regions"].setdefault(k, {})["to"] = v
        seats = Counter(e["tiers"]["d"]["seats"]) + ls
        e.update(seats=dict(seats), seatsTotal=sum(seats.values()), votes=dict(lv))
        pp = per_prefektur(nr)
        for p in sorted({k["st"] for k in kk}):
            mine = Counter(k["wp"] for k in kk if k["st"] == p and k["wp"] not in ("IND", "OTH"))
            off_p = Counter({k: v for k, v in pp.get(p, {}).items() if k not in ("IND", "OTH")})
            if +mine != +off_p:
                print("  AVVIK", nr, p, PREF[int(p) - 1], dict(mine), dict(pp.get(p, {})))
        if dict(osd) != {k: v for k, v in ds.items() if v}:
            print("  AVVIK kretser", nr, {k: (ds.get(k, 0), osd.get(k, 0)) for k in set(ds) | set(osd) if ds.get(k, 0) != osd.get(k, 0)})
        valg.append(e)
        div[aar] = kk
        print(aar, "kretser", len(kk), dict(ds.most_common()), "listestemmer", sum(lv.values()), dict(lv.most_common(6)),
              "prefekturer", len(lp))
    D = {"parties": {k: {"name": v[0], "short": v[1], "color": v[2]} for k, v in PARTIER.items()}, "order": ORDEN,
         "elections": valg, "divisions": div,
         "partyOf": {n: parti(n) for e in valg for n in e["listParties"]},
         "regionNames": {f"{i + 1:02d}": n for i, n in enumerate(PREF_NO)},
         "blockPrefectures": {BLOKK_NO[b]: [f"{p:02d}" for p in ps] for b, ps in BLOKK_PREF.items()}}
    UT.parent.mkdir(parents=True, exist_ok=True)
    UT.write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")))
    print("skrevet", UT.stat().st_size)


if __name__ == "__main__":
    main()
