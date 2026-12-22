"""Leser wikitabeller: maler fjernes eller forenkles, og cellene legges i et rutenett med rowspan og colspan."""
import re


def _balansert(s, i):
    """Slutten på malen som begynner i s[i:] med {{."""
    d = 0
    while i < len(s):
        if s.startswith("{{", i):
            d += 1
            i += 2
        elif s.startswith("}}", i):
            d -= 1
            i += 2
            if d == 0:
                return i
        else:
            i += 1
    return len(s)


def _del(s):
    """Deler malinnholdet på | utenfor indre maler og lenker."""
    ut, d, start = [], 0, 0
    for i, c in enumerate(s):
        if s.startswith(("{{", "[["), i):
            d += 1
        elif s.startswith(("}}", "]]"), i):
            d -= 1
        elif c == "|" and d <= 0:
            ut.append(s[start:i])
            start = i + 1
    return ut + [s[start:]]


def _mal(innhold):
    a = [x.strip() for x in _del(innhold)]
    navn = re.sub(r"\s+", " ", a[0]).lower()
    pos = [x for x in a[1:] if not re.match(r"^\s*[\w ]+=", x)]
    if navn in ("refn", "lista desplegable", "collapsible list", "efn", "fecha", "sfn", "ref", "cr", "small ref"):
        return ""
    if navn.startswith("ficha de partido pol") and "escaños" in navn:
        return "/".join(pos[-2:])
    if navn in ("orden", "sort", "nts"):
        return pos[-1] if pos else ""
    if navn in ("color político", "porcentaje", "nowrap", "abreviatura", "sí", "no", "ill", "small", "formatnum", "party name with color", "cita"):
        return pos[0] if pos else ""
    return pos[-1] if pos else ""


def rens(s):
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<ref[^>/]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    ut = []
    i = 0
    while i < len(s):
        if s.startswith("{{", i):
            j = _balansert(s, i)
            ut.append(_mal(rens(s[i + 2:j - 2])))
            i = j
        else:
            ut.append(s[i])
            i += 1
    return "".join(ut)


def tekst(s):
    s = re.sub(r"\[\[(?:Archivo|File|Imagen|Image):[^\[\]]*\]\]", "", s, flags=re.I)
    s = re.sub(r"\[\[([^\]|]*)\|([^\]]*)\]\]", r"\2", s)
    s = re.sub(r"\[\[([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<br\s*/?>", " ", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = s.replace("'''", "").replace("''", "").replace("&nbsp;", " ").replace("\u00a0", " ")
    return re.sub(r"\s+", " ", s).strip()


def lenke(s):
    m = re.search(r"\[\[(?!Archivo|File|Imagen)([^\]|#]+)", s)
    return m.group(1).strip() if m else ""


def tall(s):
    m = re.search(r"\d[\d.\s]*", tekst(s))
    return int(re.sub(r"\D", "", m.group(0))) if m else None


def _celler(rad):
    """[(er_overskrift, attributter, innhold)] for én tabellrad."""
    ut = []
    for m in re.finditer(r"(?:^|\n)([|!])(?![-}+])(.*?)(?=\n[|!]|\Z)", rad, re.S):
        hode = m.group(1) == "!"
        d, start, biter = 0, 0, []
        s = m.group(2)
        i = 0
        while i < len(s):
            if s.startswith("[[", i):
                d += 1
                i += 2
            elif s.startswith("]]", i):
                d -= 1
                i += 2
            elif d <= 0 and (s.startswith("||", i) or (hode and s.startswith("!!", i))):
                biter.append(s[start:i])
                i += 2
                start = i
            else:
                i += 1
        biter.append(s[start:])
        for b in biter:
            k = re.match(r"((?:\s*[\w-]+\s*=\s*(?:\"[^\"]*\"?|'[^']*'|[^\s|\"']*[^|\[\n]*?))+)\s*\|(?!\|)", b)
            ut.append((hode, k.group(1), b[k.end():]) if k else (hode, "", b))
    return ut


def tabeller(s):
    """Hver tabell som liste av rader {attr, celler: [(hode, attr, innhold)]}; celler er fylt ut for rowspan og colspan."""
    ut = []
    for m in re.finditer(r"\{\|(.*?)(?:\n\|\}|\Z)", rens(s), re.S):
        kropp = m.group(1)
        rader = []
        henger = {}
        for bit in re.split(r"\n\|-+", kropp):
            attr, _, resten = bit.partition("\n")
            celler = _celler("\n" + resten)
            if not celler:
                continue
            rad, c, kø = [], 0, list(celler)
            while kø or c in henger:
                if c in henger:
                    n, celle = henger[c]
                    rad.append(celle)
                    if n == 1:
                        del henger[c]
                    else:
                        henger[c] = (n - 1, celle)
                    c += 1
                    continue
                h, a, inn = kø.pop(0)
                cs = int((re.search(r"colspan\s*=\s*\"?(\d+)", a) or [0, 1])[1])
                rs = int((re.search(r"rowspan\s*=\s*\"?(\d+)", a) or [0, 1])[1])
                for _ in range(cs):
                    rad.append((h, a, inn))
                    if rs > 1:
                        henger[c] = (rs - 1, (h, a, inn))
                    c += 1
            rader.append({"attr": attr, "celler": rad})
        ut.append(rader)
    return ut
