import json
from collections import Counter
from decimal import Decimal, getcontext
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parents[1] / "evidence"
getcontext().prec = 60


def need(ok):
    if not ok:
        raise ValueError("inconsistent release metrics")


def load(name):
    return json.loads((root / (name + ".json")).read_text())


def mean(values):
    product = Decimal(1)
    for v in values:
        product *= Decimal(v)
    return product ** (Decimal(1) / len(values))


seed = (root / "SEED").read_text().strip()
runs = [load(f) for f in ("race", "repeat2", "repeat3")]
need(all(run["seed"] == seed for run in runs))
print(runs[0]["host"])
for r in runs:
    print("measurements", sum(len(a) for g in r["rows"] for b in g["samples"].values() for a in b.values()))
for metric in sorted(runs[0]["summary"]):
    scores = [r["summary"][metric] for r in runs]
    print(metric, *(f'{q["wins"]}/{q["n"]} {q["geo"]:.5g}' for q in scores))
for group in ("feedback", "ring", "phase", "deep", "short"):
    rows = [r for r in runs[0]["rows"] if r["facts"]["group"] == group]
    for block in rows[0]["samples"]:
        methods = list(rows[0]["samples"][block])
        times = {m: mean([median(g["samples"][block][m]) for g in rows])/1000 for m in methods}
        score = runs[0]["summary"][f"{group}.{block}.previous"]
        need(abs(times["helix"]/times["lattice"]/Decimal(str(score["geo"]))-1) < Decimal("6e-10"))
        print(group, block, "us", " ".join(f"{k}={v:.2f}" for k, v in times.items()))
        for policy in ("lattice", "noReuse"):
            if policy not in methods:
                continue
            total = Counter(z for g in rows for episode in g["policy"][block][policy] for z in episode)
            print(group, block, policy, dict(total))
            if block == "changed" or policy == "noReuse":
                need(not total["cached"] and not total["prefix"])
    for k in ("endpoint", "altered"):
        accepted = Counter(m for g in rows for m, v in g["facts"][k].items() if v.get("accepted"))
        print(group, k, dict(accepted))

history = load("history")
old = json.loads((root.parents[1] / "helix" / "evidence" / "campaign.json").read_text())
need(history["graphs"] == len(history["report"]) == old["graphs"])
need(history["comparisons"] == sum(r["comparisons"] for r in history["report"]))
for original, record in zip(old["rows"], history["report"]):
    need(record["index"] == original["index"] and original["answers"] == record["answers"])
    need(record["accepted"] and ("recovered" in record) == (not original["accepted"]))
    if "recovered" in record:
        print("recovered", record["index"], record["recovered"], record["work"])

panel = load("campaign")
need(panel["seed"] == seed and panel["failed"] == 0)
obs = panel["rows"]
need(panel["graphs"] == len(obs) and [r["index"] for r in obs] == list(range(48)))
need(len(set(r["input"] for r in obs)) == 48)
for k in ("comparisons", "observations", "reference", "rejections", "splits", "wide", "accepted"):
    need(panel[k] == sum(r[k] for r in obs))
for r in obs:
    need(r["accepted"] == (r["kind"] != "limit"))
    need(r["parent"] != "accepted")
    need(r["comparisons"] == r["observations"] * (3 if r["accepted"] else 2) + int(r["accepted"]))
print("panel", {k: v for k, v in panel.items() if k != "rows"})
for name in sorted({r["kind"] for r in obs}):
    subset = [r for r in obs if r["kind"] == name]
    print(name, Counter(r["parent"] for r in subset),
          "accepted", sum(r["accepted"] for r in subset), "lift visits", [r.get("lifts") for r in subset],
          "tape", [r.get("tape") for r in subset])
windows = load("windows")
need([r["index"] for r in windows] == [r["index"] for r in obs if r["kind"] in ("driver", "split")])
for r in windows:
    need(r["lifts"] == sum(r["periods"]) == obs[r["index"]]["lifts"])
    need(all(r["period"] % p == 0 for p in r["periods"]))
print("low orbits and observed windows", Counter((r["period"], r["lifts"]) for r in windows))
transfer = load("transfer")
other = (root / "TRANSFER_SEED").read_text().strip()
need(seed != other and len(bytes.fromhex(other)) == 16 and transfer["seed"] == other)
need(transfer["failures"] == [] and not transfer["totals"]["failures"])
rows = transfer["results"]
totals = transfer["totals"]
need(len(rows) == totals["networks"] == 12)
need([r["index"] for r in rows] == list(range(12)))
need(len({r["input"] for r in rows}) == 12)
need(all(r["accepted"] and r["passed"] == [17]*3 for r in rows))
need(sum(r["hits"] for r in rows) == totals["hits"])
need(totals["passed"] == sum(sum(r["passed"]) for r in rows) == totals["comparisons"] == 612)
print("independent panel", totals)
