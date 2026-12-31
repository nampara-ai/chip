import json
import os
import platform
import subprocess
import time
from pathlib import Path

out = Path("../../../build/projection/native/charge")
out.mkdir(parents=True, exist_ok=True)
opt = ["gcc", "-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror", "-O3", "-I.", "-I"+str(out)]
rows = []
for _ in range(3):
    start = time.perf_counter_ns()
    with (out/"images.inc").open("wb") as target:
        subprocess.run(["node", "images.js"], stdout=target, check=True)
    emitted = time.perf_counter_ns()
    subprocess.run([*opt, "-c", "test.c", "-o", out/"test.o"], check=True)
    built = time.perf_counter_ns()
    subprocess.run([*opt, out/"test.o", "bridge.c", "../../dispatch/native/dispatch.c",
                    "../../fabric/fabric.c", "../../fabric/native/engine.c", "../../hierarchy/runtime.c",
                    "-o", out/"test"], check=True)
    end = time.perf_counter_ns()
    rows.append([emitted-start, built-emitted, end-built, end-start])
print(json.dumps(dict(unit="ns", columns=["node_generation", "kernels_and_driver", "runtime_and_link", "total"],
                      rows=rows, platform=platform.machine(), affinity=sorted(os.sched_getaffinity(0)),
                      source=(out/"images.inc").stat().st_size, binary=(out/"test").stat().st_size), indent=2))
