import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import platform
from statistics import median
import subprocess
import sys
from time import perf_counter


WARM = 5
MODES = {"jit": ["--jit-only","--no-skip"], "strict": ["--no-skip"]}
BUILDS = ("v3.2","v3.3-trial")
SILENT = ("skipped_cycles","l2_cycle_jumped","l2_affine_jumped","l3_cycles_skipped",
          "l2_affine_certs","l2_cycle_certs","l2_proof_cycles","l3_hits","l3_probe_hits",
          "l3_slice_hits","l3_compositions","l3_max_k")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def source_hashes(tree):
    return {k:digest((tree/k).read_bytes()) for k in
            ("layer4/jit_compiler.c","layer4/packed_loop.h","src/hyper_cpu.c","include/id4_state.h")}


def state(row):
    return row["pc"],row["registers"],row["flags"],int(row["ram"],16)


def controls(base, expected):
    sys.path.insert(0,str(base.resolve()))
    import workloads, blind, reserve
    from benchmarks.workloads import ROMS, STATES
    roms = {**workloads.ROMS, **blind.ROMS, **reserve.ROMS, **{k:v for k,v in ROMS.items() if k != "fib"}}
    records = json.loads(expected.read_text())
    assert [r["rom"] for r in records] == list(roms)
    result = {}
    for d in records:
        k = d["rom"]
        raw = roms[k]
        n = 5_000_000_000 if k == "lfsr32" else 1_000_000_000
        row = d["sample"]
        assert raw.hex() == d["hex"] and digest(raw) == d["sha256"]
        assert d["command"] == ["--hex",raw.hex(),"--cycles",str(n),"--baseline"]
        assert row["mode"] == "baseline" and row["cycles"] == row["scalar_cycles"] == n
        assert all(row[key] == 0 for key in SILENT)
        assert row["spec_committed"] == row["l4_jit_cycles"] == 0 and row["cache_loaded"] is False
        if k in STATES:
            assert state(row) == STATES[k](n)
        result[k] = (d["command"][:-1],n,state(row))
    return result


def schedule(names):
    for sweep in (1,2):
        for i, name in enumerate(names):
            for j, mode in enumerate(MODES):
                for build in (BUILDS if (i+j+sweep)%2 else BUILDS[::-1]):
                    yield sweep,name,mode,build


def command(ref, mode):
    return [*ref[0], "--repeat", str(WARM+1), *MODES[mode]]


def validate(r, key, refs):
    sweep, name, mode, build = key
    assert (r["pass"],r["rom"],r["mode"],r["build"]) == key
    ref = refs[name]
    assert r["args"] == command(ref, mode)
    rows = r["samples"]
    assert len(rows) == WARM+1
    for i, s in enumerate(rows):
        assert s["mode"] == ("jit_native" if mode=="jit" else "hyper_v3")
        assert s["run"] == i+1 and s["cycles"] == ref[1] and state(s) == ref[2], (key,i,s,ref)
        assert not s["cache_loaded"] and all(s[k] == 0 for k in SILENT)
        assert s["scalar_cycles"] == 0
        assert 0 <= s["spec_committed"] <= (0 if mode=="jit" else 4352)
        assert s["l4_jit_cycles"] + s["spec_committed"] == ref[1]
        assert math.isfinite(s["wall_s"]) and s["wall_s"] > 0
        assert 0 <= s["compile_s"] <= s["wall_s"] and (s["compile_s"] > 0) == (i==0)
        assert abs(s["eff_ghz"] - ref[1]/s["wall_s"]/1e9) < 0.0001
    assert r["process_s"] >= sum(s["wall_s"] for s in rows)-0.00001


def measure(path, cpu, trees, refs):
    os.environ["OMP_NUM_THREADS"] = "1"
    os.sched_setaffinity(0,{cpu})
    model = next(s.split(":",1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines()
                 if s.startswith("model name"))
    metadata = dict(cpu=model, kernel=platform.release(), arch=platform.machine(), warm=WARM, omp_threads=1,
                    gcc=subprocess.check_output(["gcc","--version"],text=True).splitlines()[0],
                    affinity=sorted(os.sched_getaffinity(0)),
                    source={k:source_hashes(t) for k,t in trees.items()},
                    binary={k:digest((t/"build/hyper_cpu").read_bytes()) for k,t in trees.items()})
    with path.open("x") as f:
        print(json.dumps(metadata), file=f, flush=True)
        for key in schedule(refs):
            sweep,name,mode,build = key
            args = command(refs[name],mode)
            start = perf_counter()
            stdout = subprocess.check_output([trees[build]/"build/hyper_cpu",*args],text=True,timeout=600)
            elapsed = perf_counter()-start
            rows = [json.loads(line) for line in stdout.splitlines()]
            record = dict(zip(("pass","rom","mode","build"),key))
            record.update(args=args,process_s=elapsed,samples=rows)
            validate(record,key,refs)
            print(json.dumps(record), file=f, flush=True)
            print(*key, "%.4f" % median(row["eff_ghz"] for row in rows[1:]), flush=True)
    for key,t in trees.items():
        assert metadata["binary"][key] == digest((t/"build/hyper_cpu").read_bytes())


def verify(path, trees, refs):
    meta, *rows = map(json.loads,path.read_text().splitlines())
    assert meta["omp_threads"] == 1 and len(meta["affinity"]) == 1 and meta["warm"] == WARM
    assert meta["source"] == {k:source_hashes(t) for k,t in trees.items()}
    assert len(set(meta["binary"].values())) == 2
    keys = list(schedule(refs))
    assert len(rows) == len(keys)
    table = {}
    total = samples = 0
    for r,key in zip(rows,keys):
        validate(r,key,refs)
        _,name,mode,build = key
        cold,warm = table.setdefault((name,mode,build),([],[]))
        for i,s in enumerate(r["samples"]):
            (warm if i else cold).append(s["cycles"]/s["wall_s"]/1e9)
            samples += 1
            total += s["cycles"]
    print(f"PASS {samples} samples, {total:,} guest cycles, zero skipped")
    print("| ROM | Mode | Cold v3.2 | Cold trial | Warm v3.2 | Warm trial | Gain | Trial warm range |")
    print("|---|---|---:|---:|---:|---:|---:|---:|")
    for name in refs:
        for mode in MODES:
            (c,w),(ct,wt) = (table[name,mode,build] for build in BUILDS)
            print(f"| {name} | {mode} | {median(c):.3f} | {median(ct):.3f} | {median(w):.3f} | {median(wt):.3f} | {median(wt)/median(w):.2f}x | {min(wt):.3f} to {max(wt):.3f} |")


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    p = argparse.ArgumentParser()
    p.add_argument("base",type=Path)
    p.add_argument("trial",type=Path)
    p.add_argument("expected",type=Path)
    p.add_argument("results",type=Path)
    opt = p.add_mutually_exclusive_group(required=True)
    opt.add_argument("--cpu",type=int)
    opt.add_argument("--verify",action="store_true")
    a = p.parse_args()
    trees = dict(zip(BUILDS,(a.base.resolve(),a.trial.resolve())))
    refs = controls(trees[BUILDS[0]],a.expected)
    if not a.verify:
        measure(a.results,a.cpu,trees,refs)
    verify(a.results,trees,refs)


if __name__=="__main__":
    main()
