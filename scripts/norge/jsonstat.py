"""Liten hjelper for å lese JSON-stat2 til en dict {(kode, kode, ...): verdi}."""
import itertools
import json


def load(path):
    d = json.load(open(path, encoding="utf-8"))
    dims = d["id"]
    cats = []
    for dim in dims:
        idx = d["dimension"][dim]["category"]["index"]
        cats.append(sorted(idx, key=idx.get) if isinstance(idx, dict) else idx)
    values = {}
    for k, combo in enumerate(itertools.product(*cats)):
        v = d["value"][k]
        if v is not None:
            values[combo] = v
    labels = {dim: d["dimension"][dim]["category"]["label"] for dim in dims}
    return dims, values, labels
