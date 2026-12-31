import json
from pathlib import Path
from statistics import geometric_mean, median
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from bench import verify, names, require

records = [json.loads(p.read_text()) for p in
           [HERE.parent/"results.json", *(HERE/f"run{i}.json" for i in range(2,6))]]
for r in records:
    verify(r)
    require(r["cpu_id"] == records[0]["cpu_id"] and r["gcc"] == records[0]["gcc"])
    require(all(row[:4]+row[6:] == first[:4]+first[6:] for row, first in
                zip(r["rows"], records[0]["rows"], strict=True)))
    require(all(r["setup"][k] > 0 for k in ("emit_ns", "compile_ns", "executable_bytes")))


def ratio(before, after, name, metric):
    def times(method):
        return [s["summary"][name][method][metric] for s in records]
    a, b = times(before), times(after)
    return median(a)/median(b), [x/y for x, y in zip(a, b, strict=True)]


def stats(before, after, metric):
    rows = [ratio(before, after, k, metric) for k in names]
    short = [v for v, _ in rows[:16]]
    runs = [geometric_mean(row[1][i] for row in rows[:16]) for i in range(5)]
    return dict(wins=sum(x > 1 for x in short), geomean=geometric_mean(short), runs=runs,
                ratios=dict(zip(names, (row[0] for row in rows), strict=True)))


pairs = [("prior","adaptive"), ("prior","bundle"), ("direct","bundle"),
         ("direct","adaptive"), ("register","adaptive")]
print(json.dumps(dict(
    calls=sum(row[3] for r in records for row in r["rows"]),
    setup_ms=[(r["setup"]["emit_ns"]+r["setup"]["compile_ns"])/1e6 for r in records],
    comparisons={metric:{a+"/"+b:stats(a,b,metric) for a,b in pairs} for metric in
                 ("wall_total_ns","cpu_total_ns","wall_first_ns","wall_warm_ns")}),
    indent=2, sort_keys=True))
