"""Leser malen {{Election results}} fra wikitekst: lister med stemmer og mandater, ugyldige og stemmeberettigede."""
import re


def _block(s, start):
    i = s.find("{{Election results", start)
    if i < 0:
        return None, -1
    d, j = 0, i
    while j < len(s):
        if s.startswith("{{", j):
            d += 1; j += 2
        elif s.startswith("}}", j):
            d -= 1; j += 2
            if d == 0:
                return s[i:j], j
        else:
            j += 1
    raise ValueError("uavsluttet mal")


def _split(b):
    """Del på | på øverste nivå (ikke inne i [[...]] eller {{...}})."""
    parts, d, cur = [], 0, ""
    body = b[2:-2]
    i = 0
    while i < len(body):
        c2 = body[i:i + 2]
        if c2 in ("[[", "{{"):
            d += 1; cur += c2; i += 2; continue
        if c2 in ("]]", "}}"):
            d -= 1; cur += c2; i += 2; continue
        if body[i] == "|" and d == 0:
            parts.append(cur); cur = ""
        else:
            cur += body[i]
        i += 1
    parts.append(cur)
    return parts


def text(v):
    """[[Lenke|Tekst]] -> Tekst, fjern maler og referanser."""
    v = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", v, flags=re.S)
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v)  # lenker først: {{nowrap|[[A|B]]}}
    v = re.sub(r"\{\{(?:ill|nowrap|lang\|[a-z]+)\|([^|{}]*)[^{}]*\}\}", r"\1", v)
    v = re.sub(r"\{\{[^{}]*\}\}", "", v)
    v = re.sub(r"<[^>]+>", "", v)
    return re.sub(r"\s+", " ", v).strip()


def link(v):
    m = re.search(r"\[\[([^|\]]+)", v)
    return m.group(1).strip() if m else None


def results(s, which=0):
    """Den which-te malen i teksten: {lists: [{name, link, votes, seats}], invalid, electorate}."""
    pos, b = 0, None
    for _ in range(which + 1):
        b, pos = _block(s, pos)
    kv = {}
    for p in _split(b)[1:]:
        if "=" in p:
            k, v = p.split("=", 1)
            kv[k.strip()] = v.strip()
    num = lambda v: int(re.sub(r"[^\d]", "", text(v)) or 0)
    lists = []
    for k in kv:
        m = re.fullmatch(r"party(\d+)", k)
        if m:
            n = m.group(1)
            lists.append({"n": int(n), "name": text(kv[k]), "link": link(kv[k]),
                          "votes": num(kv.get("votes" + n, "0")), "seats": num(kv.get("seats" + n, "0"))})
    lists.sort(key=lambda x: x["n"])
    return {"lists": lists, "invalid": num(kv.get("invalid", "0")) or None,
            "electorate": num(kv.get("electorate", "0")) or None, "raw": kv}
