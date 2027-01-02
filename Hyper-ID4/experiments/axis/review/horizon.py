from pathlib import Path
from math import isclose
from statistics import median, geometric_mean
import json


def check(test):
    if not test:
        raise ValueError("horizon ledger")


def read(name):
    return json.loads((Path("evidence") / name).read_text())


ref = read("race.json")
keys = ["native", "lattice", "axis", "law"]
scales = [1, 4, 16, 64]
expected = [(i, n) for i in range(4) for n in scales[i:]+scales[:i]]
identity = None
for name in ["horizon.json", "isolated.json"]:
    x = read(name)
    check(x["seed"] == ref["seed"] and x["host"] == ref["host"])
    rows = x["rows"]
    check([(r["id"], r["scale"]) for r in rows] == expected)
    for r in rows:
        check(r["key"] == ref["rows"][8+r["id"]]["facts"]["program"])
        check(set(r["ns"]) == set(r["routes"]) == set(keys))
        for k in keys:
            v = r["ns"][k]
            check(len(v) == 4 and all(type(t) is int and 0 < t < 2**53 for t in v))
            route = r["routes"][k].split(",")
            check(len(route) == 6 and not {"cached", "prefix"}.intersection(route))
            if k in ("native", "law"):
                check(route == ["native" if k == "native" else "feedback"]*6)
    fact = [(r["key"], r["scale"], r["routes"], r["digest"]) for r in rows]
    if identity is not None:
        check(fact == identity)
    identity = fact
    check([r["scale"] for r in x["ratios"]] == scales)
    for z in x["ratios"]:
        sub = [r for r in rows if r["scale"] == z["scale"]]
        costs = {k:geometric_mean(median(r["ns"][k]) for r in sub)/1000 for k in keys}
        for k in keys:
            check(isclose(costs[k], z["us"][k], rel_tol=1e-12))
        check(isclose(costs["native"]/costs["law"], z["direct"], rel_tol=1e-12))
        check(isclose(costs["lattice"]/costs["axis"], z["relative"], rel_tol=1e-12))
        check(z["selected"] == [r["routes"]["axis"] for r in sub])
        print(name,z["scale"],[round(v,1) for v in costs.values()],round(z["relative"],3),round(z["direct"],3))
