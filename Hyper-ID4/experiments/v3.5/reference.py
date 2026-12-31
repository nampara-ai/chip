import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
ROMS = json.loads((HERE / "roms.json").read_text())
BUDGET = {name: 5_000_000_000 if name == "lfsr32" else 1_000_000_000 for name in ROMS}


def state(row):
    return row["pc"], row["registers"], row["flags"], int(row["ram"], 16)


def require(cond, msg):
    if not cond:
        raise ValueError(msg)


def baseline(tree):
    for name, raw in ROMS.items():
        n = BUDGET[name]
        cmd = [tree / "build/hyper_cpu", "--baseline", "--cycles", str(n), "--hex", raw]
        row = json.loads(subprocess.check_output(cmd, timeout=300))
        require(row["mode"] == "baseline" and row["cycles"] == row["scalar_cycles"] == n and
                row["skipped_cycles"] == row["l4_jit_cycles"] == row["spec_committed"] == 0, name)
        print(json.dumps(dict(name=name, hex=raw, result=row)), flush=True)


if __name__ == "__main__":
    os.environ["OMP_NUM_THREADS"] = "1"
    baseline(Path(sys.argv[1]).resolve())
