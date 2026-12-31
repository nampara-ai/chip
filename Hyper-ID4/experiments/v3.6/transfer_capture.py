import json
import os
from pathlib import Path
import sys

from freeze import BASE, HERE, verify, sha
from collect import capture, ROMS, BUDGET
from predictions import require
from sdk.runtime import _check

CASES = json.loads((HERE/"blind.json").read_text())
TARGET = 10_000_000
MODES = ("3.6", "E36")
DEFAULT = BASE.parents[1]/"lab36"/"transfer"


def modules(work, binary=False):
    verify(binary)
    executable = sha(BASE/'build/hyper_cpu')
    require(len(CASES) == len({r["name"] for r in CASES}) == 48, "blind set size")
    require(len(set(r["hex"] for r in CASES)) == 48, "repeated byte image")
    work.mkdir(exist_ok=True, parents=True)
    path = work/"modules.jsonl"
    saved = [json.loads(r) for r in path.read_text().splitlines()] if path.exists() else []
    with path.open("a") as f:
        for i, case in enumerate(CASES):
            name = case["name"]
            ROMS[name] = case["hex"]
            BUDGET[name] = TARGET
            for j, mode in enumerate(MODES):
                location = work/f"{i}-{mode}"
                if 2*i+j < len(saved):
                    row = saved[2*i+j]
                    require(row["name"] == name and row["label"] == mode and row["hex"] == case["hex"], "cached image")
                else:
                    row = capture(name, mode, BASE, location)
                    print(json.dumps(row), file=f, flush=True)
                require(row["inputs"]["build/hyper_cpu"] == executable, "binary")
                _check(row["cli"], TARGET, "jit" if j == 0 else "exact")
                print(i, name, mode, row["cli"]["skipped_cycles"], flush=True)
    require(sha(BASE/"build/hyper_cpu")==executable,"changed executable")
    return executable


if __name__ == "__main__":
    os.environ["OMP_NUM_THREADS"] = "1"
    modules(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT)
