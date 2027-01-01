import json
from pathlib import Path
from statistics import median
from fractions import Fraction
from ratios import require, geo, close

folder = Path(__file__).resolve().parent.parent / "evidence"
record = json.loads((folder / "aligned-race.json").read_text())
require(record["seed"] == (folder / "ALIGNED_SEED").read_text().strip())
rows = record["rows"]
require(len(rows) == 29)
for r in rows:
    data = r["raw"]
    require(len(data) == 18 and all(len(t) == 3 and all(type(v) == int and v > 0 for v in t) for t in data))
    require([median(column) for column in zip(*data)] == r["medians"])
    for k in range(2):
        close(median(Fraction(t[k], t[2]) for t in data), r["ratio"][k])
fresh = rows[5:]
for k, s in enumerate(record["summary"]):
    xs = [Fraction(r["ratio"][k]) for r in fresh]
    close(geo(xs), s["geomean"])
    close(min(xs), s["range"][0])
    close(max(xs), s["range"][1])
    require(s["wins"] == sum(x > 1 for x in xs))
for admitted in (False, True):
    subset = [r for r in fresh if bool(int(r["candidate"]["aligned"])) == admitted]
    if admitted:
        require(len(subset) == record["admitted"])
    print(json.dumps(dict(aligned=admitted, n=len(subset), versusBase=geo([Fraction(r["ratio"][1]) for r in subset]))))
