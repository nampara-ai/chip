from collections import Counter
from pathlib import Path
from statistics import geometric_mean, median
import json
import re

folder = Path(__file__).resolve().parents[1] / "evidence"
key = (folder / "SEED").read_text().strip()
sizes = {"observers": 18, "clocks": 20, "long": 8, "signal": 36, "grid": 24}
horizon = 10**18
times = [horizon, horizon+1, horizon+173, horizon+43211, 10**24+91, 2**3072+331, 200003]


def require(ok):
    if not ok:
        raise ValueError("inconsistent timing")


def table(head, rows):
    print("| " + " | ".join(head) + " |")
    print("| " + " | ".join(["---"] * len(head)) + " |")
    for row in rows:
        require(len(row) == len(head))
        print("| " + " | ".join(map(str, row)) + " |")
    if rows is not diagnostic:
        print()


def ms(t):
    return f"{t/1e6:.4f}"


rows, diagnostic, misses, slow = [], [], [], []
seen = set()
for i in range(1, 4):
    doc = json.loads((folder / f"price{i}.json").read_text())
    require(doc["seed"] == key and doc["times"] == list(map(str, times)))
    groups = doc["groups"]
    require({k: len(v) for k, v in groups.items()} == sizes)
    identifiers = []
    flat = []
    for k, data in groups.items():
        for j, v in enumerate(data):
            require(v["id"] == j and all(re.fullmatch("[0-9a-f]{64}", v[tag]) for tag in ("input", "digest")))
            require(len(v["ns"]) == len(v["routes"]) == len(times))
            require(all(type(t) is int and t > 0 for t in [v["native"], v["setup"], *v["ns"]]))
            require(v["paid"] == v["setup"] + v["ns"][0])
            identifiers.append((k, j, v["input"], v["digest"], v["routes"]))
            if v["paid"] >= 10**9:
                misses.append([i, k, j, ms(v["paid"])])
            flat.append({**v, "family": k})
    if i == 1:
        first, host = identifiers, doc["host"]
        require(host["threads"] == "1" and host["affinity"].isdigit())
    require(identifiers == first and doc["host"] == host)
    timing = tuple(v["paid"] for v in flat)
    require(timing not in seen)
    seen.add(timing)
    worst = max(flat, key=lambda d: d["paid"])
    slow.append([i, worst["family"], worst["id"], ms(worst["paid"])])
    for k, data in [("all", flat), *groups.items()]:
        paid = [v["paid"] for v in data]
        routes = Counter(v["routes"][0] for v in data)
        desc = ", ".join(f"{n} {route}" for route, n in sorted(routes.items()))
        rows.append([i, k, len(data), ms(median(paid)), ms(max(paid)), sum(t >= 10**9 for t in paid),
                     *[ms(median(v["ns"][j] for v in data)) for j in (1, 4, 5)], desc])
        ratios = [v["native"]/v["ns"][-1] for v in data]
        diagnostic.append([i, k, ms(median(v["ns"][-1] for v in data)), ms(median(v["native"] for v in data)),
                           f"{geometric_mean(ratios):.4f}", sum(x > 1 for x in ratios), sum(x == 1 for x in ratios),
                           sum(x < 1 for x in ratios)])

print("# Exact state query latency\n")
print(f'The first process supplies the primary scores. All three use {host["cpu"]}, Node {host["node"]}, '
      f'CPU {host["affinity"]}, OMP_NUM_THREADS=1 and seed `{key}`. '
      "Each row reports wall time in milliseconds. The paid endpoint starts before compilation and ends at the "
      "first automatic result for one quintillion ticks. The remaining columns show retained medians at "
      "one quintillion plus one, 10²⁴ plus 91 and 2³⁰⁷² plus 331. "
      "Each request begins from the same original state. All outputs include the entire state.\n")
table(["Run", "Family", "N", "Paid median", "Paid max", "≥1 s", "+1", "10²⁴+91", "3073 bits", "First route"], rows)
print("## Slowest paid requests\n")
table(["Run", "Family", "Index", "Paid ms"], slow)
if misses:
    print("## Requests at or above one second\n")
    table(["Run", "Family", "Index", "Paid ms"], misses)
print("## Bounded diagnostic at 200003 ticks\n")
print("The retained automatic call precedes the first explicit direct worker call on each plan. "
      "That call can include lazy parent setup. Sparse clocks can produce zero arrivals at this deadline. "
      "Both times are medians in milliseconds. Ratios are geometric means of paired native time divided by automatic time. "
      "Win, tie and loss counts refer to the automatic session.\n")
table(["Run", "Family", "Automatic", "Native", "Ratio", "Wins", "Ties", "Losses"], diagnostic)
