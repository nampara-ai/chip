import json
import os
import subprocess
import sys
import time

from queries import EXACT, oracle
from reference import BASE, BUDGET, ROMS, require, state
from sdk.runtime import _check

os.environ["OMP_NUM_THREADS"] = "1"
os.sched_setaffinity(0, {int(sys.argv[1])})
for i in range(3):
    for name in EXACT:
        budget = BUDGET[name]
        for mode in (("jit", "exact") if i % 2 == 0 else ("exact", "jit")):
            flags = ["--exact"] if mode == "exact" else ["--jit-only", "--no-skip"]
            args = [BASE/"build/hyper_cpu", "--hex", ROMS[name], "--cycles", str(budget), *flags]
            start = time.perf_counter_ns()
            output = subprocess.check_output(args, timeout=60)
            elapsed = time.perf_counter_ns() - start
            row = json.loads(output)
            expected, _, debit = oracle(name, budget)
            require(_check(row, budget, mode) == expected, (name, mode, state(row)))
            require(row["skipped_cycles"] == (debit if mode == "exact" else 0), (name, mode))
            print(json.dumps(dict(name=name, mode=mode, run=i, process_ns=elapsed, result=row)), flush=True)
