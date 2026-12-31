import json
import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
IMAGES = json.loads((ROOT / "tests/weighted.json").read_text())
FLAGS = "-std=c17 -O3 -march=native -Wall -Wextra -Wpedantic -Werror -fopenmp".split()
FIELDS = "elapsed hits certified scalar blocks ram regs pc flags levels nodes bytes exact_endpoint_clocks".split()
METHODS = "walk monitored events native_endpoint exact_endpoint".split()
CASES = [(name, 0) for name in IMAGES] + [("ram64", 1), ("borrow64", 2), ("ram64", 3)]


def monitor(n, raw):
    rom = bytes.fromhex(raw).ljust(256, b"\0")
    todo = [0]
    seen = set()
    lines = [f"static Id4Run run{n}(Id4State s, uint64_t limit, const Id4Watch *w) {{",
             "    Id4Run r = {0};", "    if (!limit || s.pc) abort();"]
    while todo:
        pc = todo.pop()
        if pc in seen:
            continue
        seen.add(pc)
        ins = rom[pc]
        target = (pc + ((ins & 15) ^ 8) - 8) % 256
        step = target if ins >= 240 else (pc + 1) % 256
        if pc:
            lines.append(f"L{pc}:")
        else:
            lines.extend(["    goto L0;", "L0:"])
        lines.extend([f"    s.pc = {pc};", f"    s = id4_step(s,{ins});", "    ++r.elapsed;",
                      f"    if (match(s,{ins},w)) {{ r.hits = 1; goto done; }}",
                      "    if (r.elapsed == limit) goto done;"])
        if 208 <= ins < 240 and target != step:
            lines.append(f"    if (s.pc == {target}) goto L{target};")
            todo.append(target)
        lines.append(f"    goto L{step};")
        todo.append(step)
    lines.extend(["done:", "    r.state = s;", "    return r;", "}"])
    return "\n".join(lines)


def compile_test(folder):
    path = folder / "bench"
    ts = time.monotonic_ns()
    bodies = [monitor(i, rom) for i, rom in enumerate(IMAGES.values())]
    names = ",".join(f"run{i}" for i in range(len(IMAGES)))
    (folder / "monitors.h").write_text("\n".join(bodies) + "\nstatic Monitor monitors[] = {" + names + "};\n")
    subprocess.run(["gcc", *FLAGS, "-I", folder, HERE / "bench.c", HERE / "events.c",
                    ROOT / "layer4/jit_compiler.c", "-o", path, "-ldl", "-lm"], check=True)
    return path, time.monotonic_ns() - ts


def run(path, name, mode):
    raw = f"{list(IMAGES).index(name)} {mode} {IMAGES[name]}\n"
    out = subprocess.run([path], input=raw, text=True, check=True, capture_output=True, timeout=180)
    first, *samples = [list(map(int, line.split())) for line in out.stdout.splitlines()]
    record = dict(name=name, mode=mode, **dict(zip(FIELDS, first, strict=True)))
    for kind, (prep, initial, n, *times) in zip(METHODS, samples, strict=True):
        if n:
            record[kind] = dict(prepare_ns=prep, first_ns=initial, batch=n, samples_ns=times,
                                median_ns=statistics.median(times) / n)
    return record


def validate(r):
    def require(test):
        if not test:
            raise ValueError((r["name"], r["mode"]))
    mode = r["mode"]
    upper = (1 << 64) - 1 if mode == 3 else 100000000 if mode else 1000003
    require(0 < r["elapsed"] <= upper and r["hits"] in (0, 1, (1 << 64) - 1))
    require(r["elapsed"] == upper or r["hits"])
    require(0 <= r["blocks"] <= r["certified"] <= r["elapsed"] == r["certified"] + r["scalar"])
    require(0 <= r["exact_endpoint_clocks"] <= r["elapsed"] and 0 <= r["levels"] <= 64)
    require(0 <= r["flags"] < 16 and 0 <= r["pc"] < 256 and 0 <= r["regs"] < 65536 and 0 <= r["ram"] < 1 << 64)
    if not mode:
        require(r["hits"] == 1)
    elif mode < 3:
        n = 16 ** 6 - 1
        stop = 2 + (4 + mode) * sum(n >> (4 * j) for j in range(6)) + (3 + mode) * 6 + 3
        require(r["elapsed"] == min(stop, upper) and r["hits"] == int(stop <= upper))
    else:
        require(r["elapsed"] == r["hits"] == upper)
        require([r[k] for k in ("ram", "regs", "pc", "flags")] == [1 << 63, 4104, 80, 12])
    for method in METHODS:
        if mode == 3 and method not in ("events", "exact_endpoint"):
            require(method not in r)
            continue
        d = r[method]
        require(0 < d["batch"] <= 8192 and len(d["samples_ns"]) == 5)
        require(min(d["samples_ns"]) > 0 and d["first_ns"] > 0)
        require((d["prepare_ns"] > 0) == (method not in ("walk", "monitored")))
        require(statistics.median(d["samples_ns"]) / d["batch"] == d["median_ns"])


def main():
    if len(sys.argv) == 2:
        report = json.loads(Path(sys.argv[1]).read_text())
        if [(r["name"], r["mode"]) for r in report["results"]] != CASES:
            raise ValueError("case list")
        for row in report["results"]:
            validate(row)
        print("verified", len(CASES))
        return
    if len(os.sched_getaffinity(0)) != 1 or os.getenv("OMP_NUM_THREADS") != "1":
        raise SystemExit("Bind one logical CPU and set OMP_NUM_THREADS=1")
    with tempfile.TemporaryDirectory() as tmp:
        binary, build = compile_test(Path(tmp))
        report = dict(host=platform.machine(), cpu=next(x.split(":")[1].strip() for x in
                      Path("/proc/cpuinfo").read_text().splitlines() if x.startswith("model name")),
                      gcc=subprocess.check_output(["gcc", "--version"], text=True).splitlines()[0],
                      cpu_id=list(os.sched_getaffinity(0))[0], flags=FLAGS, harness_build_ns=build, results=[])
        for name, mode in CASES:
            row = run(binary, name, mode)
            validate(row)
            report["results"].append(row)
            print(name, mode, row["levels"], row["elapsed"], row["events"]["median_ns"], file=sys.stderr, flush=True)
        print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
