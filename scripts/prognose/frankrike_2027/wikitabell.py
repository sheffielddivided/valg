"""Leser tabellene i en Wikipedia-side (HTML fra action=render) til rutenett med rowspan og colspan utvidet."""
import html.parser
import re


class _P(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []        # [{"heads": [h2, h3, h4], "rows": [[cell...]]}]
        self.heads = ["", "", ""]
        self.stack = []         # åpne tabeller
        self.cell = None
        self.hd = None
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("h2", "h3", "h4") and not self.stack:
            self.hd = [tag, ""]
        elif tag == "table":
            self.stack.append({"heads": list(self.heads), "rows": [], "cls": a.get("class", "")})
        elif not self.stack:
            return
        elif tag == "tr":
            self.stack[-1]["rows"].append([])
        elif tag in ("td", "th"):
            self.cell = {"tag": tag, "text": "", "rs": int(re.sub(r"\D", "", a.get("rowspan", "1")) or 1),
                         "cs": int(re.sub(r"\D", "", a.get("colspan", "1")) or 1), "style": a.get("style", ""), "href": None, "bold": False}
        elif self.cell is not None:
            if tag == "a" and not self.cell["href"] and a.get("href", "").startswith("http"):
                self.cell["href"] = a["href"]
            if tag in ("b", "strong"):
                self.cell["bold"] = True
            if tag == "sup" or tag == "style":
                self.skip += 1
            if tag == "br":
                self.cell["text"] += " "

    def handle_endtag(self, tag):
        if tag in ("h2", "h3", "h4") and self.hd and self.hd[0] == tag:
            i = int(tag[1]) - 2
            self.heads[i] = self.hd[1].strip()
            for j in range(i + 1, 3):
                self.heads[j] = ""
            self.hd = None
        elif not self.stack:
            return
        elif tag in ("sup", "style") and self.skip:
            self.skip -= 1
        elif tag in ("td", "th") and self.cell is not None:
            self.cell["text"] = re.sub(r"\s+", " ", self.cell["text"]).strip()
            if self.stack[-1]["rows"]:
                self.stack[-1]["rows"][-1].append(self.cell)
            self.cell = None
        elif tag == "table":
            t = self.stack.pop()
            if not self.stack:
                self.tables.append(t)

    def handle_data(self, data):
        if self.hd is not None:
            self.hd[1] += data
        elif self.cell is not None and not self.skip:
            self.cell["text"] += data


def tables(html_text):
    """Alle tabeller på øverste nivå: [{"heads": [...], "grid": [[cell|None ...]]}]."""
    p = _P()
    p.feed(html_text)
    out = []
    for t in p.tables:
        grid = []
        pending = {}  # (rad, kolonne) -> celle fra rowspan
        for r, row in enumerate(t["rows"]):
            line = []
            c = 0
            cells = list(row)
            while cells or (r, c) in pending:
                if (r, c) in pending:
                    line.append(pending.pop((r, c)))
                    c += 1
                    continue
                cell = cells.pop(0)
                for k in range(cell["cs"]):
                    line.append(cell)
                    for rr in range(1, cell["rs"]):
                        pending[(r + rr, c + k)] = cell
                c += cell["cs"]
            grid.append(line)
        out.append({"heads": t["heads"], "cls": t["cls"], "grid": grid})
    return out
