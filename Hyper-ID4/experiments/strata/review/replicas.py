from pathlib import Path
from statistics import median
from decimal import Decimal, getcontext
from collections import Counter
import json

getcontext().prec = 60
root = Path(__file__).resolve().parents[1] / "evidence"


def read(name):
    return json.loads((root / (name + ".json")).read_text())


def require(v):
    if not v:
        raise ValueError("audit discrepancy")


def geo(v):
    p = Decimal(1)
    for x in v:
        p *= x
    return p ** (Decimal(1) / len(v))


def check(x, y):
    require(abs(x / Decimal(str(y)) - 1) < Decimal("6e-10"))


runs = [read(f) for f in ("race", "repeat2", "repeat3")]
seed = (root / "SEED").read_text().strip()
for r in runs:
    require(r["host"] == runs[0]["host"] and r["seed"] == seed)
    require([x["facts"] for x in r["rows"]] == [x["facts"] for x in runs[0]["rows"]])
for k in runs[0]["summary"]:
    stats = [r["summary"][k] for r in runs]
    print(k, *(str(v["wins"]) + "/" + str(v["n"]) + " " + format(v["geo"], ".6g") for v in stats))
for key in ("series", "reuse"):
    for group in ("feedback", "decline"):
        cases = [v for row in runs[0]["rows"] if row["facts"]["group"] == group for v in row["policy"][key]]
        print(group, key, dict(Counter(k for v in cases for k in v["routes"])),
              {k: sum(v[k] for v in cases) for k in ["trials", "declined", "orbitTrials", "orbitReuses", "failures"]})
scale = read("scale")
require(scale["seed"] == seed and len(scale["rows"]) == 16)
require([s["depth"] for s in scale["summary"]] == [4, 9, 17, 33])
for s in scale["summary"]:
    ms = [{k: Decimal(median(v)) for k, v in row["samples"].items()}
          for row in scale["rows"] if row["metrics"]["depth"] == s["depth"]]
    require(len(ms) == 4)
    for k in ms[0]:
        check(geo([x[k] for x in ms]), s["times"][k])
    for name in ("native", "orbit"):
        check(geo([x[name] / x["fold"] for x in ms]), s["vs" + name.title()])
    for score, name in [("vsBest", "fold"), ("first", "autoFirst")]:
        check(geo([min(x["native"], x["orbit"]) / x[name] for x in ms]), s[score])
    print("depth", s["depth"], "warm", s["vsBest"], "fresh", s["first"])
    warm = [min(x["native"], x["orbit"]) / x["fold"] for x in ms]
    fresh = [min(x["native"], x["orbit"]) / x["autoFirst"] for x in ms]
    print("wins", sum(x > 1 for x in warm), sum(x > 1 for x in fresh),
          "range fresh", format(min(fresh), ".4f"), format(max(fresh), ".4f"))

for i, run in enumerate(runs):
    for name, groups, keys in [("applications", ["factory", "grid"], ["warm"]),
                               ("feedback", ["feedback"], ["series", "reuse", "warm", "long"])]:
        rows = [r for r in run["rows"] if r["facts"]["group"] in groups]
        for key in keys:
            facts = [r["facts"]["warm" if key != "long" else key] for r in rows]
            require(all(f["nativeSkipped"] == 0 for f in facts))
            ms = [{k: Decimal(median(v)) for k, v in row["samples"][key].items()} for row in rows]
            us = {k: format(geo([x[k] for x in ms]) / 1000, ".2f") for k in ms[0]}
            best = Counter(min(("native", "orbit", "hierarchy"), key=x.get) for x in ms)
            print(i + 1, name, key, "us", us, "fastest fixed", dict(best))

t = read("transfer")
require(t["seed"] == (root / "TRANSFER_SEED").read_text().strip())
require(t["failed"] == 0 and len(t["rows"]) == t["graphs"] == 60)
require(len({row["spec"] for row in t["rows"]}) == 60)
totals = Counter()
for i, row in enumerate(t["rows"]):
    wide = i < 48
    require(row["index"] == i and "failure" not in row and ("wide" in row) == wide)
    require(row["queries"] == 13 + int(wide))
    require([b["label"] for b in row["builds"]] == ["reset", "edited"])
    routes = Counter(direct=13, mosaic=13, native=13, orbit=13, automatic=row["queries"])
    for b, n in zip(row["builds"], [10, 3 + int(wide)]):
        if b["accepted"]:
            totals["accepted"] += 1
            require(not wide or b["depth"] >= 3)
            routes.update(built=n, verified=n)
        else:
            totals["declined"] += 1
            require(not wide and b["reason"])
            routes.update(fallback=n)
    require(dict(routes) == row["routes"])
    require(row["hits"] + row["misses"] == 7)
    for k in ("hits", "misses", "queries"):
        totals[k] += row[k]
    totals["comparisons"] += sum(routes.values())
for k in ("hits", "misses", "queries", "comparisons", "accepted", "declined"):
    require(t[k] == totals[k])
print("transfer", dict(totals))
