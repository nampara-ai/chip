import sys
import json
import statistics
from pathlib import Path

folder = Path(sys.argv[1])
evidence = Path("evidence")


def require(ok):
    if not ok:
        raise ValueError("lift ledger mismatch")


def read(name):
    return json.loads((folder / (name + ".json")).read_text())


def pair(a, b):
    require(a["KEY"] == b["KEY"] and len(a["rows"]) == len(b["rows"]) == 24)
    for x, y in zip(a["rows"], b["rows"]):
        require(all(x[k] == y[k] for k in ("family", "i", "input", "answers", "native", "reference")))
        for z in (x, y):
            require(z["checked"] == 24 * z["accepted"] and z["reference"] == 21)
    print(a["totals"]["all"], b["totals"]["all"])


pair(json.loads((evidence / "transfer.json").read_text()), read("repair"))
base, new = read("unextended"), read("extended")
pair(base, new)
key = (evidence / "LIFT_SEED").read_text().strip()
require(new["KEY"] == key)
for i in range(1, 4):
    doc = json.loads((evidence / f"trial{i}.json").read_text())
    require(doc["key"] == key and len(doc["rows"]) == 24)
    times = []
    for x, y in zip(new["rows"], doc["rows"]):
        require(all(x[k] == y["facts"][k] for k in ("family", "i", "input", "accepted")))
        if x["accepted"]:
            require(x["local"]["type"] == y["facts"]["type"])
            times.append(y["ns"]["paid"])
    if times:
        stats = doc["summary"]["all"]
        require(statistics.median(times) == stats["medianNs"]["paid"] and max(times) == stats["maxPaidNs"])
for name, n in (("grid", 24), ("signal", 36)):
    old = json.loads((evidence / (name + ".json")).read_text())
    repair, fresh = read("lift-" + name), read("unseen-" + name)
    require(old["key"] == repair["key"] and fresh["key"] == key)
    require(len(old["records"]) == len(repair["records"]) == len(fresh["records"]) == n)
    for x, y in zip(old["records"], repair["records"]):
        require(x["hash"] == y["hash"] and x["answers"] == y["answers"])
    print(name, repair["metrics"], fresh["metrics"])
