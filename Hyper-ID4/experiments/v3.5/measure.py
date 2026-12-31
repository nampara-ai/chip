import argparse
import ctypes as c
import hashlib
import itertools
import json
import os
from pathlib import Path
import platform
import subprocess
import time

from reference import BASE, BUDGET, HERE, ROMS, require, state
from prepare import State, digest, get, library, direct
from queries import BATCH, CAPS, EXACT, checks, encoded, requests

REPEATS = 6
SAMPLES = 11


def rows(p):
    return [json.loads(s) for s in p.read_text().splitlines()]


def schedule(labels):
    orders = list(itertools.permutations(labels))
    for i, name in enumerate(ROMS):
        yield name, 0, labels
        for k in range(REPEATS):
            yield name, k+1, orders[(k+i) % len(orders)]


def timer(work):
    path = work / "timer.so"
    subprocess.run(["gcc", "-O3", "-march=native", "-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                    "-shared", "-fPIC", "-I", str(BASE), str(HERE/"timer.c"), "-o", str(path)], check=True)
    lib = c.CDLL(str(path))
    lib.batch.argtypes = [c.c_void_p, c.POINTER(c.c_uint64), c.c_size_t, c.POINTER(State), c.POINTER(c.c_uint64)]
    lib.batch.restype = None
    require(c.sizeof(State) == 16, "unexpected state ABI")
    return lib


def sample(lib, fn, ns, cpu, bracket):
    points = (c.c_uint64*4)()
    inputs = (c.c_uint64*len(ns))(*ns)
    results = (State*len(ns))()
    start = time.perf_counter_ns()
    if bracket:
        low = time.clock_gettime_ns(time.CLOCK_MONOTONIC_RAW)
    lib.batch(fn, inputs, len(ns), results, points)
    if bracket:
        high = time.clock_gettime_ns(time.CLOCK_MONOTONIC_RAW)
    stop = time.perf_counter_ns()
    a, t0, t1, b = points
    require(a == b == cpu and t1 > t0 and stop > start, "invalid timer or affinity")
    record = dict(entry=a, exit=b, start=t0, stop=t1, outer_start=start, outer_stop=stop,
                  elapsed=t1-t0, calls=len(ns))
    if bracket:
        record.update(low=low, high=high)
    return record, bytes(results)


def query_run(lib, work, output, cpu, bracket):
    with (output/"exact.jsonl").open("x") as f:
        for key in EXACT:
            path = work / f"{key}-exact/native.so"
            fn = library(path)
            plugin = c.CDLL(str(path))
            cr = get(plugin, "exact_rounds")
            cc = get(plugin, "exact_cycles")
            for cap in CAPS:
                ns = requests(cap)
                expected, pairs, keys = checks(key, ns)
                for n, (st, rounds, cycles) in zip(ns, pairs):
                    require(direct(fn, n) == st and cr.value == rounds and cc.value == cycles, (key, n))
                control = encoded((0, 0, 0, n) for n in ns)
                for i in range(SAMPLES+1):
                    for kind, entry, want in (("control", lib.control, control), ("query", fn, expected)):
                        record, raw = sample(lib, entry, ns, cpu, bracket)
                        require(raw == want, (key, cap, i, kind))
                        print(json.dumps(dict(name=key, cap=cap, run=i, kind=kind,
                                              actual=hashlib.sha256(raw).hexdigest(), **record, **keys)), file=f)
                f.flush()
                print(key, cap, "verified", flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("work", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--cpu", type=int, required=True)
    p.add_argument("--replicate-first", action="store_true")
    args = p.parse_args()
    work, out = args.work.resolve(), args.output.resolve()
    cpu = args.cpu
    os.environ["OMP_NUM_THREADS"] = "1"
    os.sched_setaffinity(0, {cpu})
    lib = timer(work)
    modules = rows(out/"modules.jsonl")
    reference = {r["name"]:state(r["result"]) for r in rows(out/"scalar.jsonl")}
    labels = ["3.3", "3.5"] + (["3.45"] if any(x["label"] == "3.45" for x in modules) else [])
    metadata = dict(cpu=cpu, labels=labels, batch=BATCH, timer="CLOCK_MONOTONIC_RAW", system=platform.platform(),
                    model=next(x.split(":")[-1].strip() for x in Path("/proc/cpuinfo").read_text().splitlines()
                               if x.startswith("model name")), gcc=subprocess.check_output(["gcc", "--version"],
                    text=True).splitlines()[0], python=platform.python_version(), omp=1, timer_sha=digest(work/"timer.so"),
                    repeats=REPEATS, samples=SAMPLES)
    if not args.replicate_first:
        metadata["bracket"] = True
    with (out/"host.json").open("x") as f:
        print(json.dumps(metadata, indent=2), file=f)
    functions = {}
    for row in modules:
        name, label = row["name"], row["label"]
        path = work / f"{name}-{label}/native.so"
        require(digest(path) == row["sha256"]["native.so"], path)
        require(reference[name] == state(row["cli"]) == tuple(row["audit"]["state"]), (name, label))
        functions[name, label] = library(path)
    with (out/"native.jsonl").open("x") as f:
        for key, block, order in schedule(labels):
            for label in order:
                n = BUDGET[key]
                record, raw = sample(lib, functions[key, label], [n], cpu, not args.replicate_first)
                require(raw == encoded([reference[key]]), (key, label))
                print(json.dumps(dict(name=key, label=label, run=block, n=n, state=raw.hex(), **record)), file=f, flush=True)
            if block == REPEATS:
                print(key, "native verified", flush=True)
    query_run(lib, work, out, cpu, not args.replicate_first)


if __name__ == "__main__":
    main()
