#!/usr/bin/env python3
"""Bygger land/israel/data/israel.json og tettsteder.json.

* Landstall 1949–2026 (26 valg): Wikipedia, malen {{Election results}} i artikkelen om hvert valg
  (stemmer og mandater for alle lister, ugyldige stemmer og stemmeberettigede; kildene der er
  Den sentrale valgkomiteen, Israel Democracy Institute og Nohlen mfl.).
* Tettsteder 2009–2026 (9 valg): Den sentrale valgkomiteen via data.gov.il (2026: CSV-fila
  på valgkomiteens resultatside). Bokstavkodene for listene
  kobles til listene på Wikipedia ved at landssummen per bokstav er lik listens stemmetall.
  I 2013 mangler valgkomiteens tettstedsfil dobbeltkonvoluttene (6 %); der er bokstavene for listene
  med minst 1 % koblet for hånd (LETTERS_2013), og resten regnes som «andre».
* Tettstedene: CBS' tettstedsfil 2023 (distrikt, befolkning, befolkningsgruppe, koordinater i ITM).

Kjør: python3 scripts/israel/hent_data.py && python3 scripts/israel/bygg_data.py
"""
import json
import math
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import wikimal  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "israel" / "raw"
OUT = ROOT / "land" / "israel" / "data"

ELECTIONS = [  # nøkkel, dato, Knesset
    ("1949", "1949-01-25", 1), ("1951", "1951-07-30", 2), ("1955", "1955-07-26", 3), ("1959", "1959-11-03", 4),
    ("1961", "1961-08-15", 5), ("1965", "1965-11-02", 6), ("1969", "1969-10-28", 7), ("1973", "1973-12-31", 8),
    ("1977", "1977-05-17", 9), ("1981", "1981-06-30", 10), ("1984", "1984-07-23", 11), ("1988", "1988-11-01", 12),
    ("1992", "1992-06-23", 13), ("1996", "1996-05-29", 14), ("1999", "1999-05-17", 15), ("2003", "2003-01-28", 16),
    ("2006", "2006-03-28", 17), ("2009", "2009-02-10", 18), ("2013", "2013-01-22", 19), ("2015", "2015-03-17", 20),
    ("2019a", "2019-04-09", 21), ("2019b", "2019-09-17", 22), ("2020", "2020-03-02", 23), ("2021", "2021-03-23", 24),
    ("2022", "2022-11-01", 25), ("2026", "2026-10-27", 26),
]
LABEL = {"2019a": "apr. 2019", "2019b": "sep. 2019"}


def rules(year):
    """Fordelingsregel og sperregrense i prosent for valgåret."""
    y = int(year[:4])
    method = "dhondt" if y == 1949 or y >= 1973 else "hare"
    threshold = 1 if y < 1992 else 1.5 if y < 2006 else 2 if y < 2015 else 3.25
    return {"metode": method, "sperregrense": threshold}


FAMILIES = {
    "ARB": ("Arbeiderbevegelsen (Mapai, Arbeiderpartiet)", "#d6312b"),
    "VEN": ("Sionistisk venstre (Mapam, Ratz, Meretz)", "#2f9e55"),
    "SEN": ("Sentrum og liberale", "#3fa7d6"),
    "HOY": ("Høyre (Herut, Likud, Yisrael Beiteinu)", "#1f4e9c"),
    "NAS": ("Religiøse sionister og nasjonalistisk høyre", "#e0952b"),
    "ULT": ("Ultraortodokse (Agudat, Shas, UTJ)", "#5b4636"),
    "ARA": ("Arabiske partier og kommunistene", "#7d3fa1"),
    "AND": ("Andre", "#9a9a9a"),
}

# Wikipedia-lenkemålet for listen -> partifamilie.
FAMILY_OF = {
    "ARB": ["Mapai", "Ahdut HaAvoda", "Rafi (political party)", "Alignment (Israel)", "Israeli Labor Party",
            "One Israel", "Zionist Union", "Labor-Gesher-Meretz", "The Democrats (Israel)"],
    "VEN": ["Mapam", "Ratz (political party)", "Meretz", "Moked", "Left Camp of Israel", "Meri (political party)",
            "Democratic Union (Israel)"],
    "SEN": ["Progressive Party (Israel)", "Independent Liberals (Israel)", "Democratic Movement for Change", "Shinui",
            "Centre Party (Israel)", "Kadima", "Dor (political party)", "Yesh Atid", "Hatnua", "Kulanu",
            "Blue and White (political alliance)", "Blue and White (political party)", "National Unity (Israel)",
            "Third Way (Israel)", "Telem (1981 political party)", "Yahad (defunct political party)",
            "Ometz (political party)", "Movement for the Renewal of Social Zionism", "Gesher (2019 political party)",
            "Tafnit", "New Liberal Party (Israel)", "Yashar (political party)",
            "Together (Israel)"],
    "HOY": ["Herut", "General Zionists", "Israeli Liberal Party", "Gahal", "Likud", "Free Centre", "National List",
            "Shlomtzion (political party)", "Yisrael BaAliyah", "Yisrael Beiteinu", "New Hope (Israel)", "Hatzohar",
            "The Reservists (political party)"],
    "NAS": ["United Religious Front", "Hapoel HaMizrachi", "Mizrachi (political party)", "National Religious Front",
            "National Religious Party", "Tehiya", "Tzomet", "Moledet", "Kach (political party)", "Morasha",
            "National Union (Israel)", "The Jewish Home", "Union of Right-Wing Parties", "New Right (Israel)", "Yamina",
            "Religious Zionist Party", "Otzma Yehudit", "Zehut", "Yachad (political party)",
            "Herut – The National Movement", "Jewish National Front", "Movement for Greater Israel", "Meimad",
            "Fighters' List", "Amcha Yisrael", "Noam (political party)"],
    "ULT": ["Agudat Yisrael", "Poalei Agudat Yisrael", "Religious Torah Front", "Shas", "Degel HaTorah",
            "United Torah Judaism", "Jerusalem Faction", "Haredi Public"],
    "ARA": ["Maki (historical political party)", "Maki (political party)", "Hadash", "Hadash–Ta'al",
            "Progressive List for Peace", "Arab Democratic Party (Israel)", "United Arab List", "Ra'am",
            "Balad (political party)", "Joint List", "Democratic List of Nazareth", "Democratic List for Israeli Arabs",
            "Progress and Work", "Agriculture and Development", "Cooperation and Brotherhood", "Progress and Development",
            "Arab List for Bedouin and Villagers", "United Arab List (1977)", "Popular Arab Bloc", "Haneh Hadad",
            "Progressive National Alliance", "Progressive List for Peace#1988 election and collapse"],
}
FAMILY = {link: fam for fam, links in FAMILY_OF.items() for link in links}
FAMILY_BY_NAME = {"Haredi List": "ULT", "Arab List – The Centre": "ARA"}

# Korte norske visningsnavn for de viktigste listene (ellers Wikipedias engelske navn).
SHORT = {
    "Israeli Labor Party": "Arbeiderpartiet", "Alignment (Israel)": "Alignment (Maarach)",
    "Labor Party": "Arbeiderpartiet", "Labor–Meimad": "Arbeiderpartiet–Meimad", "Labor–Gesher": "Arbeiderpartiet–Gesher",
    "United Torah Judaism": "UTJ", "National Religious Party": "NRP (Mafdal)", "Blue and White": "Blå og hvit",
    "Joint List": "Felleslisten", "The Jewish Home": "Det jødiske hjem", "Religious Zionism-Otzma Yehudit": "Religiøs sionisme",
    "Religious Zionist Party": "Religiøs sionisme", "National Unity": "Nasjonal enhet", "New Hope": "Nytt håp",
    "Union of Right-Wing Parties": "Høyrepartienes union", "New Right": "Det nye høyre",
    "Democratic Union": "Den demokratiske unionen", "Zionist Union": "Sionistisk union",
    "Israeli Liberal Party": "Det liberale partiet", "Liberal Party": "Det liberale partiet",
    "General Zionists": "Generelle sionister", "Progressive Party": "Det progressive partiet",
    "Independent Liberals": "Uavhengige liberale", "Democratic Movement for Change": "Dash",
    "Centre Party": "Sentrumspartiet", "The Democrats": "Demokratene", "Together": "Sammen (Bennett–Lapid)",
    "Religious Zionism – Zehut": "Religiøs sionisme–Zehut", "The Reservists – New Economic": "Reservistene", "Labour Alignment": "Alignment (Maarach)", "Alignment": "Alignment (Maarach)",
}


def slug(s):
    s = re.sub(r"\(.*?\)|#.*", "", s)
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def itm_to_wgs84(e, n):
    """Israeli Transverse Mercator (GRS80) til lengde- og breddegrad. Datumforskjellen (noen meter) ignoreres."""
    a, f = 6378137.0, 1 / 298.257222101
    k0, lon0, lat0 = 1.0000067, math.radians(35.204516944), math.radians(31.734393611)
    fe, fn = 219529.584, 626907.390
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)

    def merid(phi):
        return a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
                    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi)
                    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi)
                    - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))

    m = merid(lat0) + (n - fn) / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    phi1 = (mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu)
            + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu))
    c1 = ep2 * math.cos(phi1) ** 2
    t1 = math.tan(phi1) ** 2
    n1 = a / math.sqrt(1 - e2 * math.sin(phi1) ** 2)
    r1 = a * (1 - e2) / (1 - e2 * math.sin(phi1) ** 2) ** 1.5
    d = (e - fe) / (n1 * k0)
    lat = phi1 - (n1 * math.tan(phi1) / r1) * (d ** 2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24
                                               + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720)
    lon = lon0 + (d - (1 + 2 * t1 + c1) * d ** 3 / 6 + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120) / math.cos(phi1)
    return round(math.degrees(lon), 4), round(math.degrees(lat), 4)


def num(v):
    try:
        return int(float(v or 0))
    except (TypeError, ValueError):
        return 0


def national():
    out = []
    for key, date, knesset in ELECTIONS:
        s = (RAW / "wiki" / f"{key}.txt").read_text(encoding="utf-8")
        r = wikimal.results(s, 1 if key in ("1996", "1999") else 0)  # 1996/1999: første mal er statsministervalget
        lists, seen = [], set()
        for x in r["lists"]:
            if not x["votes"] and not x["seats"]:
                continue
            fam = FAMILY.get(x["link"] or "") or FAMILY_BY_NAME.get(x["name"]) or "AND"
            if x["seats"] and fam == "AND" and x["link"] not in (
                    "Sephardim and Oriental Communities", "Women's International Zionist Organization", "Yemenite Association",
                    "Tami (political party)", "Development and Peace (political party)", "One Nation (Israel)"):
                raise SystemExit(f"{key}: {x['name']} ({x['link']}) har mandater, men mangler partifamilie")
            lid = slug(x["link"] or x["name"]) or f"liste-{x['n']}"
            while lid in seen:
                lid += "-2"
            seen.add(lid)
            name = x["name"]
            lists.append({"id": lid, "navn": SHORT.get(name, SHORT.get(x["link"] or "", name)), "orig": name,
                          "familie": fam, "stemmer": x["votes"], "seter": x["seats"]})
        lists.sort(key=lambda x: (-x["seter"], -x["stemmer"]))
        valid = sum(x["stemmer"] for x in lists)
        assert sum(x["seter"] for x in lists) == 120, key
        e = {"id": key, "år": int(key[:4]), "dato": date, "label": LABEL.get(key, key[:4]), "knesset": knesset,
             "regler": rules(key), "gyldige": valid, "ugyldige": r["invalid"], "stemmeberettigede": r["electorate"],
             "lister": lists}
        if r["electorate"]:
            e["deltakelse"] = round((valid + (r["invalid"] or 0)) / r["electorate"] * 100, 2)
        out.append(e)
    return out


# 2013: valgbokstav -> listenavn på Wikipedia (tettstedsfila mangler dobbeltkonvoluttene, så summene er lavere).
LETTERS_2013 = {"מחל": "Likud Yisrael Beiteinu", "פה": "Yesh Atid", "אמת": "Labor Party", "טב": "The Jewish Home",
                "שס": "Shas", "ג": "United Torah Judaism", "צפ": "Hatnua", "מרץ": "Meretz", "עם": "Ra'am", "ו": "Hadash",
                "ד": "Balad", "כן": "Kadima", "נץ": "Otzma LeYisrael", "ץ": "Am Shalem", "קנ": "Ale Yarok–The Liberal List"}
CEC = {"18": "2009", "19": "2013", "20": "2015", "21": "2019a", "22": "2019b", "23": "2020", "24": "2021", "25": "2022", "26": "2026"}
META = {"_id", "סמל ועדה", "שם ישוב", "סמל ישוב", "סמל קלפי", "בזב", "בז''ב", "מצביעים", "כשרים", "פסולים", "ת. עדכון"}


def localities(elections):
    cbs = json.loads((RAW / "bycode2023.json").read_text(encoding="utf-8"))
    places = {}
    for r in cbs:
        code = str(r["סמל יישוב"])
        c = str(r["קואורדינטות"] or "")
        if len(c) < 11:
            continue
        c = c.zfill(12)
        lon, lat = itm_to_wgs84(int(c[:6]), int(c[6:]))
        rel = r["דת יישוב"]
        group = "V" if r["שם מחוז"] == "אזור יהודה ושומרון" else {1: "J", 2: "A", 3: "A", 4: "M"}.get(rel)
        if not group:
            continue
        places[code] = {"navn": (r["שם יישוב באנגלית"] or r["תעתיק"] or "").strip(), "he": r["שם יישוב"].strip(),
                        "distrikt": r["שם מחוז"], "gruppe": group, "bef": r["סך הכל אוכלוסייה 2023 - ארעי"],
                        "lon": lon, "lat": lat}

    by_id = {e["id"]: e for e in elections}
    out = {}
    for k, key in CEC.items():
        rows = json.loads((RAW / "cec" / f"{k}.json").read_text(encoding="utf-8"))
        letters = [c for c in rows[0] if c not in META]
        el_col = next((c for c in rows[0] if c in ("בזב", "בז''ב")), None)
        agg = {}
        for r in rows:  # 2009: stemmekretser -> tettsted
            code = str(num(r["סמל ישוב"]))
            a = agg.setdefault(code, {"bzb": 0, "voters": 0, "valid": 0, "v": {}})
            a["bzb"] += num(r.get(el_col)) if el_col else 0
            a["voters"] += num(r["מצביעים"])
            a["valid"] += num(r["כשרים"])
            for c in letters:
                a["v"][c] = a["v"].get(c, 0) + num(r[c])
        tot = {c: sum(a["v"][c] for a in agg.values()) for c in letters}
        e = by_id[key]
        lists = e["lister"]
        letter_of = {}
        exact = {x["stemmer"]: x["id"] for x in lists}
        for c in sorted(letters, key=lambda c: -tot[c]):
            if not tot[c]:
                continue
            if key == "2013":
                if c in LETTERS_2013:
                    x = next(x for x in lists if x["orig"] == LETTERS_2013[c])
                    assert 1 <= x["stemmer"] / tot[c] < 1.3, (c, x["orig"], tot[c])
                    letter_of[c] = x["id"]
            elif tot[c] in exact:
                letter_of[c] = exact[tot[c]]
            else:
                raise SystemExit(f"{key}: fant ingen liste for bokstav {c} ({tot[c]})")
        # Lister med minst 1 % av stemmene i landet vises for seg, resten som «andre».
        main = [x["id"] for x in lists if x["stemmer"] / e["gyldige"] >= 0.01]
        col = {lid: i for i, lid in enumerate(main)}
        data, outside = {}, {"voters": 0, "valid": 0}
        for code, a in agg.items():
            if code not in places or not a["valid"]:
                outside["voters"] += a["voters"]; outside["valid"] += a["valid"]
                continue
            v = [0] * (len(main) + 1)
            for c, n in a["v"].items():
                lid = letter_of.get(c)
                v[col[lid] if lid in col else len(main)] += n
            data[code] = [a["bzb"] or None, a["voters"], a["valid"], *v]
        out[key] = {"id": key, "lister": main, "data": data, "utenfor": outside}
        print(f"  {key}: {len(data)} tettsteder, {outside['valid']:,} gyldige stemmer utenfor (dobbeltkonvolutter o.l.)")
    used = {c for y in out.values() for c in y["data"]}
    out = list(out.values())  # liste, fordi JavaScript sorterer heltallsnøkler først
    return {c: p for c, p in places.items() if c in used}, out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    elections = national()
    places, by_year = localities(elections)
    data = {"meta": {"kilder": ["Wikipedia (CC BY-SA)", "Den sentrale valgkomiteen for Knesset (data.gov.il)",
                                "Israels statistiske sentralbyrå (CBS), tettstedsfil 2023"]},
            "familier": {k: {"navn": n, "farge": c} for k, (n, c) in FAMILIES.items()},
            "valg": elections}
    (OUT / "israel.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "tettsteder.json").write_text(json.dumps({"steder": places, "valg": by_year}, ensure_ascii=False,
                                                    separators=(",", ":")), encoding="utf-8")
    for e in elections:
        print(e["id"], e["regler"], len(e["lister"]), "lister,", sum(1 for x in e["lister"] if x["seter"]), "i Knesset, deltakelse", e.get("deltakelse"))
    print("Skrev israel.json og tettsteder.json:", len(places), "tettsteder")


if __name__ == "__main__":
    main()
