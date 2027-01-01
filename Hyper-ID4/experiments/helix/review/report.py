from collections import Counter
from decimal import Decimal, getcontext
import json
from pathlib import Path
from statistics import median

getcontext().prec = 60
root = Path(__file__).resolve().parents[1] / "evidence"


def require(x):
    if not x:
        raise ValueError("release report mismatch")


def load(path):
    return json.loads((root / (path + ".json")).read_text())


def mean(xs):
    product = Decimal(1)
    for x in xs:
        product *= x
    return product ** (Decimal(1) / len(xs))


def latency(ms):
    return {k: format(mean([x[k] for x in ms]) / 1000, ".2f") for k in ms[0]}


runs = [load(k) for k in ["race", "repeat2", "repeat3"]]
seed = (root / "SEED").read_text().strip()
require(all(x["seed"] == seed for x in runs))
for key in runs[0]["summary"]:
    print(key, *(f'{s["wins"]}/{s["n"]} {s["geo"]:.5g}' for s in [r["summary"][key] for r in runs]))
primary = runs[0]["rows"]
for group in ("feedback", "ring", "deep", "short"):
    rows = [r for r in primary if r["facts"]["group"] == group]
    for k in rows[0]["samples"]:
        ms = [{method: Decimal(median(values)) for method, values in row["samples"][k].items()} for row in rows]
        routes = Counter(route for r in rows for a in r["policy"][k]["helix"] for route in a)
        print(group, k, "microseconds", latency(ms), "routes", dict(routes))
        if group == "feedback" and k == "warm":
            anchors = [r["facts"]["endpoint"] for r in rows]
            joint = [a for a in anchors if not a["anchor"]["reason"] and not a["cached"]["reason"]]
            print("joint", len(joint), "earlier", sum(a["cached"]["lead"] > a["anchor"]["lead"] for a in joint),
                  "fewer cuts", sum(a["cached"]["cuts"] > a["anchor"]["cuts"] for a in joint),
                  "cuts", {k: sum(a[k]["cuts"] for a in joint) for k in ["cached", "anchor"]})

q = load("sequence")
require(q["seed"] == seed and q["host"]["affinity"] == runs[0]["host"]["affinity"])
require([r["facts"]["index"] for r in q["rows"]] == list(range(48, 60)))
require(len({r["facts"]["graph"] for r in q["rows"]}) == 12)
ms = []
for r in q["rows"]:
    require(set(r["times"]) == {"strata", "helix", "orbit", "feedback"})
    for values in r["times"].values():
        require(len(values) == 7 and all(type(n) is int and n > 0 for n in values))
    ms.append({k: Decimal(median(v)) for k, v in r["times"].items()})
for label, ref, candidate in [("auto", "strata", "helix"), ("compiled", "orbit", "feedback"),
                               ("forced", "feedback", "helix"), ("recurrent", "orbit", "helix")]:
    ratios = [x[ref] / x[candidate] for x in ms]
    value = q["summary"][label]
    require(sum(x > 1 for x in ratios) == value["wins"])
    require(sum(x < 1 for x in ratios) == value["losses"])
    require(abs(mean(ratios) / Decimal(str(value["ratio"])) - 1) < Decimal("6e-10"))
require(q["summary"]["total"] == len(ms))
require(q["summary"]["accepted"] == sum(r["facts"]["proof"]["accepted"] for r in q["rows"]))
print("sequence", latency(ms), q["summary"], dict(Counter(z for r in q["rows"] for a in r["routes"] for z in a)))

cases = load("campaign")
require(cases["seed"] == seed)
require(cases["graphs"] == 96 and cases["failed"] == 0)
require([r["index"] for r in cases["rows"]] == list(range(96)))
require(len({r["input"] for r in cases["rows"]}) == 96)
require(all(r["accepted"] for r in cases["rows"][:64]))
for k in ("queries", "comparisons", "hits", "misses", "refusals", "wide", "reference", "accepted"):
    require(sum(r[k] for r in cases["rows"]) == cases[k])
print("campaign", {k: v for k, v in cases.items() if k != "rows"})
print("prior", dict(Counter(tuple(r["auto"]) for r in load("prior")["summary"])))

transfer = load("transfer")
draw = (root / "TRANSFER_SEED").read_text().strip()
require(transfer["seed"] == draw and draw != seed and transfer["development"] is False)
require(len(bytes.fromhex(draw)) == 16 and transfer["failed"] == [])
records = transfer["records"]
require([r["index"] for r in records] == list(range(48)) and transfer["graphs"] == len(records))
require(len({r["input"] for r in records}) == 48)
require(all(r["observations"] == 16 and r["errors"] == [] for r in records))
require(transfer["observations"] == sum(r["observations"] for r in records) == 768)
require(transfer["checks"] == sum(r["checks"] for r in records) == 5392)
require(all(r["checks"] == (111 if r["index"] % 3 == 0 else 113) for r in records))
print("relay observations", transfer["observations"], "checks", transfer["checks"])
meshes = load("limits")
require([r["index"] for r in meshes] == [r["index"] for r in cases["rows"] if r["kind"] == "mesh"])
for r in meshes:
    require(r["accepted"] == cases["rows"][r["index"]]["accepted"])
    require(r["localEnd"] <= r["full"]["cuts"])
    require(len(r["localBatches"]) == r["nodes"])
    if r.get("reason") == "steps limit":
        require(r["full"]["cuts"] > 32768)
print("mesh receivers", sum(r["nodes"] for r in meshes), "local batches",
      sum(sum(r["localBatches"]) for r in meshes), "strict horizon reductions",
      sum(r["localEnd"] < r["full"]["cuts"] for r in meshes))
