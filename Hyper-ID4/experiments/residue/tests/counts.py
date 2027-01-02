import json
import sys
from pathlib import Path


def read(name):
    return json.loads((Path(sys.argv[1]) / (name + ".json")).read_text())


def check(name, label, total, fields):
    data = read(name)
    if len(data[label]) != total or any(data[key] != value for key, value in fields.items()):
        raise ValueError(name)


check("legacy", "rows", 48, {"failed": 0, "admissions": 40})
check("mixed", "cases", 12, {"failures": 0, "accepted": 12})
check("moving", "cases", 12, {"failures": 0, "accepted": 12})
check("prior", "ledger", 18, {"failed": 0})
