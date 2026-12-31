from collections import Counter, defaultdict
import json
from math import isclose
from pathlib import Path
from statistics import median
import sys


def check(actual, wanted):
    if isinstance(wanted, float):
        ok = isclose(actual, wanted, rel_tol=1e-13)
    else:
        ok = actual == wanted
    if not ok:
        raise ValueError((actual, wanted))


def distribution(series):
    mid = median(series)
    return dict(min=min(series), max=max(series), median=mid, mad=median(abs(x-mid) for x in series))


def inspect(ledger, summary, heap, sizes):
    methods = ["quotient", "memo", "confluence"]
    keys = "plan fresh warm rounds ordinary ordinaryRounds ram registers warmB restore".split()
    blocks = defaultdict(list)
    series = defaultdict(dict)
    data = ledger["data"]
    check(summary["digest"], ledger["digest"])
    check(len(data["rows"]), 420)
    for row in data["rows"]:
        name, trial, method = row["id"], row["trial"], row["method"]
        blocks[name, trial].append(method)
        if trial == -1:
            continue
        ns = row["ns"]
        times = dict(zip(keys, [b-a for a, b in zip(ns, ns[1:])], strict=True))
        times["total"] = sum(times.values())
        times["fresh"] += times["plan"]
        for field, value in times.items():
            series[name, method, field][trial] = value
    names = sorted({x[0] for x in blocks})
    check(len(names), 20)
    for name in names:
        for trial in range(-1, 6):
            check(sorted(blocks[name, trial]), sorted(methods))
        check(len({tuple(blocks[name, t]) for t in range(6)}), 6)
    sections = [
        (names, summary["panel"]),
        ([n for n in names if not n.startswith("control.")], summary["common"]),
        ([n for n in names if not n.startswith("public.")], summary["quiet"]),
    ]
    sections.extend(([n for n in names if n.split(".")[0] == tag], res) for tag, res in summary["families"].items())
    for group, out in sections:
        check(out["n"], len(group))
        for field in keys + ["total"]:
            sums = {}
            for m in methods:
                values = [list(series[n, m, field].values()) for n in group]
                sums[m] = sum(map(median, values))
                check(out[field][m], sums[m])
                for n, v in zip(group, values, strict=True):
                    check(summary["detail"][n]["times"][m][field], distribution(v))
            for m in methods[:2]:
                check(out[field]["ratio"][m], sums[m] / sums["confluence"])
                ratios = [median(series[n, m, field][j] / series[n, "confluence", field][j]
                                 for j in range(6)) for n in group]
                check(out[field]["wins"][m], sum(r > 1 for r in ratios))
                for k, v in distribution(ratios).items():
                    check(out[field]["paired"][m][k], v)
    check(sizes["digest"], heap["digest"])
    check(heap["data"]["ledger"], ledger["digest"])
    trials = heap["data"]["rows"]
    check(Counter(x["method"] for x in trials), Counter({m: 3 for m in methods}))
    for m in methods:
        for metric in ["heapUsed", "external", "rss", "arrayBuffers"]:
            for k, a, b in [("retained", "retained", "initial"), ("released", "retained", "released"),
                            ("drift", "released", "initial")]:
                v = [x[a][metric]-x[b][metric] for x in trials if x["method"] == m]
                check(sizes["summary"][m][metric][k], distribution(v))
    print("Independent offsets, balanced order, ratios and heap deltas verified")


if __name__ == "__main__":
    inspect(*(json.loads(Path(p).read_text()) for p in sys.argv[1:]))
