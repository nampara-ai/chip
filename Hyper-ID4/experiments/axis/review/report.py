from pathlib import Path
from statistics import geometric_mean, median
from collections import Counter
import json

evidence = Path("evidence")


def read(name):
    return json.loads((evidence / (name+".json")).read_text())


def require(test):
    if not test:
        raise ValueError("Axis ledger discrepancy")


races = [read(name) for name in ("race", "repeat2", "repeat3")]
campaign = read("campaign")
seed = (evidence / "SEED").read_text().strip()
require(all(d["seed"] == seed for d in races + [campaign]))
require(campaign["failed"] == 0 and campaign["accepted"] == 40 and campaign["graphs"] == 48)
require(campaign["queries"] == 992 and campaign["comparisons"] == 3080 and campaign["giant"] == 200)
require(campaign["mutations"] == 200+campaign["reductions"] and campaign["moduleMutants"] == 40)
legacy = read("legacy")
require(len(legacy) == 48 and all(row["accepted"] and row["checked"] == 4 for row in legacy))
old = [r for r in legacy if r["kind"] == "limit"]
require(len(old) == 8 and all(r["wide"] == 48 for r in old))
print("Previous deliveries, stored, wide", *(sum(r[k] for r in old) for k in ["events", "stored", "wide"]))
print("Campaign", {k:v for k,v in campaign.items() if k != "rows"})
print("Reduced blocks", [row["widths"] for row in campaign["rows"] if row.get("widths")])
r = races[0]
print("Host", r["host"])
for key in ["all.changed.previous", "hidden.changed.direct", "hidden.steady.direct", "all.changed.native",
            "all.changed.best", "all.warm.disabled", "all.first.previous", "all.series.previous",
            "all.steady.previous", "all.warm.previous", "hidden.first.direct", "linked.changed.direct",
            "linked.changed.previous", "hidden.changed.previous", "relay.changed.previous", "pair.changed.previous"]:
    print(key, *(round(d["summary"][key][0],4) for d in races), "losses", r["summary"][key][2])
for group in ["pair", "relay", "hidden", "linked", "all"]:
    rows = [v for v in r["rows"] if v["facts"]["group"] == group or group == "all"]
    for name in ["first", "warm", "series", "changed", "steady"]:
        blocks = [v["blocks"][name] for v in rows]
        costs = [round(geometric_mean(median(b["ns"][k]) for b in blocks)/1000,2)
                 for k in ["lattice", "axis", "oldLaw", "law", "native", "orbit"]]
        routes = Counter(v for b in blocks for key in b["policy"]["axis"]["trace"] for v in key)
        print(group, name, costs, dict(routes))
