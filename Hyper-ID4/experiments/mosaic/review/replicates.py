import json
from pathlib import Path
from statistics import geometric_mean, median

root = Path(__file__).resolve().parents[1] / "evidence"
runs = [json.loads((root / name).read_text()) for name in
        ("race.json", "repeat2.json", "repeat3.json", "repeat4.json")]
for d in runs:
    if d["seed"] != runs[0]["seed"] or d["host"] != runs[0]["host"]:
        raise ValueError("different host or inputs")
    if [x["facts"] for x in d["rows"]] != [x["facts"] for x in runs[0]["rows"]]:
        raise ValueError("different facts")


def compare(items, label, numerator, denominator):
    outcomes = []
    for k in range(5):
        ratios = []
        for item in items:
            m = {}
            for f in item[0]:
                values = [median(x[f]) for x in item]
                m[f] = values[k] if k < 4 else median(values)
            ratios.append(min(m[n] for n in numerator) / m[denominator])
        outcomes.append([sum(r > 1 for r in ratios), round(geometric_mean(ratios), 6)])
    print(label, outcomes)


for group in ["feedback", "decline", "factory", "grid"]:
    items = [[run["rows"][i]["measures"] for run in runs]
             for i, row in enumerate(runs[0]["rows"]) if row["facts"]["group"] == group]
    compare(items, group + " local", ["event"], "local")
    if group in ("feedback", "decline"):
        compare(items, group + " best", ["event", "orbit"], "product")
        compare(items, group + " event", ["event"], "product")
        compare(items, group + " first", ["event", "orbit"], "first")
        compare(items, group + " adaptive", ["localSeries"], "autoSeries")
    if group == "feedback":
        compare(items, group + " long", ["farEvent", "farOrbit"], "farProduct")
        compare(items, group + " long event", ["farEvent"], "farProduct")

thresholds = []
for item in runs[0]["rows"]:
    if item["facts"]["group"] != "feedback":
        continue
    m = item["measures"]
    first = m["first"][0]
    base = min(median(m["event"]), median(m["orbit"]))
    warm = median(m["product"])
    if base <= warm:
        thresholds.append(None)
    else:
        thresholds.append((first - warm + base - warm - 1) // (base - warm))
print("estimated query counts at parity or better", thresholds)
