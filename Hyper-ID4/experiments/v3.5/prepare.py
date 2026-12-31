import argparse
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from reference import BASE, BUDGET, ROMS, require, state

sys.path.insert(0, str(BASE))
from tests.test_codegen import State
from sdk.runtime import _check


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def library(path):
    lib = c.CDLL(str(path.resolve()))
    fn = lib.id4_jit_exec
    fn.argtypes = [c.POINTER(State), c.c_uint64]
    fn.restype = None
    return fn


def direct(fn, budget):
    s = State()
    fn(c.byref(s), budget)
    return s.pc, s.regs, s.flags, s.ram


def get(lib, key):
    try:
        return c.c_uint64.in_dll(lib, "id4_" + key)
    except ValueError:
        if key in ("dynamic_rounds", "dynamic_cycles"):
            return c.c_uint64(0)
        raise


def audit(path, budget, exact):
    lib = c.CDLL(str(path.resolve()))
    keys = ["plain", "rounds", "region_cycles", "dynamic_rounds", "dynamic_cycles"]
    if exact:
        keys += ["exact_rounds", "exact_cycles"]
    counters = {key: get(lib, key) for key in keys}
    result = direct(library(path), budget)
    counts = {key: x.value for key, x in counters.items()}
    total = sum(v for k, v in counts.items() if k.endswith("cycles") or k == "plain")
    require(total == budget, (path, counts, budget))
    return dict(state=result, counts=counts)


def capture(exe, dest, name, exact):
    dest.mkdir()
    gcc = shutil.which("gcc")
    wrapper = dest / "gcc"
    wrapper.write_text("""#!/bin/sh
set -eu
"$REAL_GCC" "$@"
for file do
    case "$file" in
        */rom.c) cp "$file" "$OUT/source.c" ;;
        */rom.so) cp "$file" "$OUT/native.so" ;;
    esac
done
""")
    wrapper.chmod(0o700)
    env = dict(os.environ, OUT=str(dest), REAL_GCC=gcc, PATH=str(dest)+os.pathsep+os.environ["PATH"])
    flags = ["--exact"] if exact else ["--jit-only", "--no-skip"]
    args = [exe, "--hex", ROMS[name], "--cycles", str(BUDGET[name]), *flags]
    row = json.loads(subprocess.check_output(args, env=env, timeout=60))
    _check(row, BUDGET[name], "exact" if exact else "jit")
    subprocess.run([gcc, "-O3", "-march=native", "-DID4_AUDIT", "-shared", "-fPIC", "source.c",
                    "-o", "audit.so"], cwd=dest, check=True)
    subprocess.run(["objcopy", "--dump-section", ".text=code", "native.so", "copy"], cwd=dest, check=True)
    source = (dest / "source.c").read_text()
    require(("id4_exact_cycles" in source) == exact, name)
    result = audit(dest / "audit.so", BUDGET[name], exact)
    require(state(row) == result["state"], name)
    require(result["counts"].get("exact_cycles", 0) == row["skipped_cycles"], name)
    return dict(cli=row, audit=result, sha256={k:digest(dest/k) for k in ("code", "source.c", "native.so", "audit.so")},
                packed="__builtin_ctzll" in source and ("cost_tab[" in source or "finish[][16]" in source))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("work", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("frozen", type=Path)
    p.add_argument("--control", type=Path)
    args = p.parse_args()
    work = args.work.resolve()
    work.mkdir()
    trees = {"3.3":args.frozen.resolve(), "3.5":BASE, "exact":BASE}
    if args.control:
        trees["3.45"] = args.control.resolve()
    os.environ["OMP_NUM_THREADS"] = "1"
    with args.output.open("x") as f:
        for name in ROMS:
            for label, tree in trees.items():
                if label == "exact" and name not in ("lfsr32", "ram64", "borrow64", "counter32", "borrow44"):
                    continue
                exe = tree / "build/hyper_cpu"
                record = capture(exe, work / (name + "-" + label), name, label == "exact")
                files = [*sorted((tree / "layer4").glob("*.h")), tree / "layer4/jit_compiler.c",
                         tree / "include/id4_state.h", tree / "src/hyper_cpu.c", exe]
                inputs = {str(x.relative_to(tree)):digest(x) for x in files}
                print(json.dumps(dict(name=name, label=label, hex=ROMS[name], inputs=inputs, **record)), file=f, flush=True)
                print(name, label, record["audit"]["counts"], flush=True)


if __name__ == "__main__":
    main()
