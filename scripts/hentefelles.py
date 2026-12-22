"""Felles nedlasting for studiene av Brasil, Chile og Colombia: wikitekst med Special:Export, V-Dems indekser og vanlige filer.

Bare filer som mangler, hentes. Adressene samles i kilder.json i landets råmappe.
"""
import json
import re
import shutil
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

UA = {"User-Agent": "valg-studie/1.0 (statisk nettsted om valg)"}
VDEM = "https://ourworldindata.org/grapher/{}.csv?v=1&csvType=filtered&useColumnShortNames=true&tab=line&country=~{}&time=earliest..latest"


class Henter:
    def __init__(self, land):
        self.raw = Path(__file__).resolve().parents[1] / f"data/{land}/raw"
        self.raw.mkdir(parents=True, exist_ok=True)
        self.kf = self.raw / "kilder.json"
        self.kilder = json.loads(self.kf.read_text()) if self.kf.exists() else {}

    def fil(self, navn, url, data=None):
        ut = self.raw / navn
        self.kilder[navn] = url
        if ut.exists():
            return
        ut.parent.mkdir(parents=True, exist_ok=True)
        del_ = ut.with_name(ut.name + ".del")
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA, data=data), timeout=600) as r, del_.open("wb") as h:
            shutil.copyfileobj(r, h)
        del_.rename(ut)

    def vdem(self, iso):
        for navn in ("electoral-democracy-index", "liberal-democracy-index"):
            self.fil(f"{navn}.csv", VDEM.format(navn, iso))

    @staticmethod
    def vent(req):
        """Prøver på nytt med pause når Wikipedia ber om lavere fart (429)."""
        for n in range(5):
            try:
                with urllib.request.urlopen(req, timeout=110) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code != 429 or n == 4:
                    raise
                time.sleep(max(20 * (n + 1), int(e.headers.get("Retry-After") or 0)))

    def wiki(self, wiki, sider):
        """sider: {filnavn uten .txt: tittel}. 15 sider om gangen, ellers svarer Wikipedia 429."""
        for k, t in sider.items():
            self.kilder.setdefault(f"wiki/{wiki}/{k}.txt", f"https://{wiki}.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_")))
        maal = {k: t for k, t in sider.items() if not (self.raw / f"wiki/{wiki}/{k}.txt").exists()}
        for _ in range(4):  # følger omdirigeringer
            neste = {}
            nokler = sorted(maal)
            for i in range(0, len(nokler), 15):
                del_ = {k: maal[k] for k in nokler[i:i + 15]}
                data = urllib.parse.urlencode({"pages": "\n".join(sorted(set(del_.values()))), "curonly": "1", "action": "submit"}).encode()
                req = urllib.request.Request(f"https://{wiki}.wikipedia.org/w/index.php?title=Special:Export", data=data, headers=UA)
                rot = ET.fromstring(self.vent(req))
                ns = {"m": rot.tag.split("}")[0][1:]}
                tekster = {p.find("m:title", ns).text: p.find("m:revision/m:text", ns).text or "" for p in rot.findall("m:page", ns)}
                for k, t in del_.items():
                    if t not in tekster:
                        print("mangler", wiki, k, t)
                        continue
                    m = re.match(r"\s*#\s*(?:REDIRECT|REDIRECCI[ÓO]N)\s*:?\s*\[\[([^\]#|]+)", tekster[t], re.I)
                    if m:
                        neste[k] = m.group(1).strip()
                        continue
                    fil = self.raw / f"wiki/{wiki}/{k}.txt"
                    fil.parent.mkdir(parents=True, exist_ok=True)
                    fil.write_text(tekster[t])
                    self.kilder[f"wiki/{wiki}/{k}.txt"] = f"https://{wiki}.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"))
                time.sleep(5)
            maal = neste

    def ferdig(self):
        self.kf.write_text(json.dumps(dict(sorted(self.kilder.items())), ensure_ascii=False, indent=1) + "\n")
