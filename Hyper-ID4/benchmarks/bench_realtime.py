import argparse
import json
import os
import platform
import statistics
import subprocess
import sys
from pathlib import Path
from time import perf_counter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from benchmarks import lfsr
from benchmarks.workloads import PERIODS, ROMS, ROOT, STATES, ticks64

EXE = ROOT / "build" / "hyper_cpu"
MODES = {"jit": ["--jit-only"], "hyper": [], "strict": ["--no-skip"], "scalar": ["--baseline"],
         "verifier": ["--no-jit", "--no-skip"]}


def state(row):
    return row["pc"], row["registers"], row["flags"], int(row["ram"], 16)


def check_accounting(r):
    skip = r["l3_cycles_skipped"] + r["l2_affine_jumped"] + r["l2_cycle_jumped"]
    total = skip + r["l4_jit_cycles"] + r["spec_committed"] + r["scalar_cycles"]
    if skip != r["skipped_cycles"] or total != r["cycles"]:
        raise RuntimeError(("bad cycle totals", r))


def run(name, n, mode, warm, dest):
    rom = ROOT / "roms" / (name + ".rom")
    if ROMS[name] != rom.read_bytes():
        raise RuntimeError(f"Wrong ROM bytes for {name}")
    if name in ("lfsr32", "ram64", "counter32", "mix32") and n >= PERIODS[name]:
        raise ValueError("A long-period benchmark must finish before the first recurrence")
    want = STATES[name](n)
    args = [str(EXE), "--rom", str(rom), "--cycles", str(n), "--repeat", str(warm+1), *MODES[mode]]
    start = perf_counter()
    p = subprocess.run(args, check=True, capture_output=True, text=True, timeout=1800)
    elapsed = perf_counter() - start
    rows = [json.loads(line) for line in p.stdout.splitlines()]
    if len(rows) != warm+1:
        raise RuntimeError("Missing samples")
    for i, r in enumerate(rows):
        check_accounting(r)
        if r["run"] != i+1 or r["cycles"] != n or state(r) != want:
            raise RuntimeError((name, mode, want, r))
        if mode != "hyper" and r["skipped_cycles"]:
            raise RuntimeError(("unexpected skip", r))
        if mode == "jit" and r["l4_jit_cycles"] != n:
            raise RuntimeError(("wrong JIT count", r))
        if mode in ("hyper", "strict") and name in ("lfsr32", "ram64", "counter32", "mix32") and n >= 1000000:
            if r["l2_cycle_jumped"] or r["l4_jit_cycles"] < n - 4352:
                raise RuntimeError(("unexpected long-horizon jump or missing JIT", r))
        if i and r["compile_s"]:
            raise RuntimeError(("unexpected recompilation", r))
    samples = rows[1:] or rows
    speeds = [n / r["wall_s"] / 1e9 for r in samples]
    med = statistics.median(speeds)
    result = dict(rom=name, hex=ROMS[name].hex(), mode=mode, cycles=n, expected=want,
                  period=PERIODS[name], command=["build/hyper_cpu","--rom",f"roms/{name}.rom", *args[3:]],
                  median_gcps=med, min_gcps=min(speeds), max_gcps=max(speeds),
                  process_seconds=elapsed, samples=rows)
    print(json.dumps(result), file=dest, flush=True)
    print(f"{name:10} {mode:9} {n:>14,} cyc  first {rows[0]['wall_s']:.5f}s  "
          f"median {med:.4f} Gcyc/s  [{min(speeds):.4f}, {max(speeds):.4f}]  "
          f"skips {samples[0]['skipped_cycles']:,}  PASS", flush=True)


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    parser = argparse.ArgumentParser()
    parser.add_argument("--cycles", type=int, default=5_000_000_000)
    parser.add_argument("--warm", type=int, default=5)
    parser.add_argument("--output", type=Path, default=ROOT / "build" / "bench.jsonl")
    parser.add_argument("--suite", choices=["main", "control", "carry", "quick", "variable"], default="main")
    parser.add_argument("--cpu", type=int)
    parser.add_argument("--workload", choices=["ram64", "lfsr32", "counter12", "counter32", "mix32"])
    a = parser.parse_args()
    if a.cycles < 1 or not 1 <= a.warm <= 9999:
        parser.error("Positive counts required")
    if a.workload and a.suite != "main":
        parser.error("--workload applies to the main suite")
    if a.cpu is not None:
        os.sched_setaffinity(0, {a.cpu})
    os.environ["OMP_NUM_THREADS"] = "1"
    lfsr.verify_period()
    cpu = next((s.split(":", 1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines()
                if s.startswith("model name")), platform.processor()) if Path("/proc/cpuinfo").exists() else platform.processor()
    env = dict(cpu=cpu, os=platform.system(), kernel=platform.release(), arch=platform.machine(),
               gcc=subprocess.check_output(["gcc", "--version"], text=True).splitlines()[0],
               omp_threads=1, affinity=sorted(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else None,
               suite=a.suite, warm=a.warm)
    print(env, flush=True)
    with a.output.open("w") as dest:
        print(json.dumps(env), file=dest, flush=True)
        if a.suite == "main":
            names = [a.workload] if a.workload else ["ram64", "lfsr32", "counter12"]
            for name in names:
                for mode in ("jit", "hyper", "strict"):
                    run(name, a.cycles, mode, a.warm, dest)
        elif a.suite == "variable":
            for name in ("counter12", "ram64", "counter32", "mix32"):
                for mode in ("jit", "strict"):
                    run(name, a.cycles, mode, a.warm, dest)
        elif a.suite == "carry":
            for mode in ("jit", "hyper", "strict"):
                run("ram64", ticks64((1 << 32) + 1), mode, a.warm, dest)
        elif a.suite == "control":
            for name in ("ram64", "lfsr32", "counter12"):
                for mode in ("scalar", "jit", "hyper", "strict"):
                    run(name, a.cycles, mode, a.warm, dest)
                run(name, 1000000, "verifier", a.warm, dest)
            run("fib", 10**15, "hyper", a.warm, dest)
        else:
            for name in ("ram64", "lfsr32", "counter12"):
                for mode in ("jit", "hyper", "strict"):
                    run(name, 10000000, mode, 1, dest)


if __name__ == "__main__":
    main()
