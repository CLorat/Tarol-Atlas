"""What the model says about a command's inputs: the seed's schema (types, limits) and the German texts (labels)."""

import json, re
from pathlib import Path

R = str(Path(__file__).resolve().parents[2]) + "/"
_s = json.load(open(R + "net/Atlas/Atlas.seed.schema.json"))
CMD = {}
for st in _s["properties"]["steps"]["items"]["oneOf"]:
    k = st["required"][0]
    CMD[k] = st["properties"][k]
SCHEMA = _s
MSG = dict(
    re.findall(
        r'"([^"]+)": "((?:[^"\\]|\\.)*)"', open(R + "ui/src/lib/tarol/messages.ts").read().split("export const en")[0]
    )
)
ENUMS = {}
for k, v in MSG.items():
    if k.startswith("enum."):
        _, e, m = k.split(".")
        ENUMS.setdefault(e, {})[m] = v
ENUMS["Zustand"] = {"InUse": "In Verwendung", "Planned": "Geplant"}
ENUMS["JaNein"] = {"true": "Ja", "false": "Nein"}


def typ(src):
    cmd, f = src.split(".")
    p = CMD[cmd]["properties"][f]

    def one(p):
        if "enum" in p:
            v = [x for x in p["enum"] if x not in (None, "None")]
            c = [e for e in ENUMS if set(v) == set(ENUMS[e]) and not e.endswith("State")]
            if len(c) != 1:
                raise Exception((src, v, c))
            ENUMS[c[0]] = {m: ENUMS[c[0]][m] for m in v}
            return dict(t="enum", enum=c[0])
        m = re.search(r"name of an? (\w+)", p.get("description", ""))
        if m:
            return dict(t="ref", ref=m[1])
        t = p.get("type")
        t = [x for x in t if x != "null"][0] if isinstance(t, list) else t
        if t == "string" and p.get("format") == "date":
            return dict(t="date")
        if t == "string":
            return dict(t="text", max=p.get("maxLength"), pattern=p.get("pattern"), format=p.get("format"))
        if t == "integer":
            return dict(t="int", min=p.get("minimum"), max=p.get("maximum"))
        if t == "boolean":
            return dict(t="enum", enum="JaNein")
        raise Exception((src, p))

    if p.get("type") == "array":
        return dict(one(p["items"]), multi=True)
    return one(p)


def required(src):
    cmd, f = src.split(".")
    return f in CMD[cmd].get("required", [])


def label(src, entity):
    cmd, f = src.split(".")
    for k in (f"field.{cmd}.{f}", f"field.{entity}.{f}"):
        if k in MSG:
            return MSG[k]
    return None
