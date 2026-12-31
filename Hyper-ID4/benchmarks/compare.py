import argparse
import hashlib
import json
import math
import os
import platform
import statistics
import subprocess
import tempfile
from pathlib import Path
from time import perf_counter
from zipfile import ZipFile

from .bench_realtime import check_accounting, state
from .workloads import ROOT, ROMS, lfsr

ARCHIVE = ROOT / "baseline" / "Hyper-ID4-v3.1-source.zip"
DIGEST = "24355eb1d489550b3804e5889f72bb62a309a6be01e70e9a7000a6b4f664d90c"
HISTORICAL = "b226087b60df399e46ede06f93ff98b081436f91ad52d33c911f813ff70f2e59"
ROM = ROOT / "roms" / "lfsr32.rom"
N = 5_000_000_000
ORBIT = lfsr.ENTRY + lfsr.PERIOD * lfsr.COST
VERSION = "v3.8"
SHARED = ("roms/lfsr32.rom", "benchmarks/lfsr.py", "include/id4_state.h", "tests/test_orbit.c",
          "layer1/oracle.c", "layer1/oracle.h", "layer2/verifier.c", "layer2/verifier.h",
          "layer3/spacetime_cache.h")
INPUTS = SHARED + ("Makefile", "include/hyper_id4.h", "src/hyper_cpu.c", "layer3/spacetime_cache.c",
                   "layer4/jit_compiler.h", "layer4/jit_compiler.c", "layer4/packed_loop.h",
                   "layer4/carry.h", "layer4/linear_exact.h", "layer4/cascade.h", "layer4/controller.h",
                   "layer4/stride.h", "layer4/stream.h", "layer4/stream_emit.h",
                   "layer4/components.h", "layer4/subspace.h")


def source_hashes(root):
    marker = f'#define HYPER_ID4_VERSION "{VERSION[1:]}"'
    assert marker in (root/"include/hyper_id4.h").read_text().splitlines()
    return {rel: hashlib.sha256((root/rel).read_bytes()).hexdigest() for rel in INPUTS}


def check_shared(base, candidate):
    for rel in SHARED:
        assert (base/rel).read_bytes() == (candidate/rel).read_bytes(), rel
    header = "layer4/jit_compiler.h"
    exported = (candidate/header).read_bytes()
    for declaration in (b"bool jit_compile_exact(Id4JitModule *mod, const Id4Rom *rom);\n",
                        b"uint64_t jit_evaluated_cycles(const Id4JitModule *mod);\n",
                        b"uint64_t jit_evaluated_rounds(const Id4JitModule *mod);\n",
                        b"uint64_t jit_edge_rounds(const Id4JitModule *mod);\n",
                        b"uint64_t jit_edge_cycles(const Id4JitModule *mod);\n",
                        b"uint64_t jit_stream_bytes(const Id4JitModule *mod);\n",
                        b"uint64_t jit_stream_build_ns(const Id4JitModule *mod);\n",
                        b"uint64_t jit_stream_probes(const Id4JitModule *mod);\n",
                        b"uint64_t jit_stream_history(const Id4JitModule *mod);\n",
                        b"uint64_t jit_stream_kind(const Id4JitModule *mod);\n",
                        b"bool jit_expect_queries(Id4JitModule *mod, uint64_t queries);\n"):
        assert exported.count(declaration) == 1
        exported = exported.replace(declaration, b"")
    assert exported == (base/header).read_bytes(), header


def measure(root, tag, mode, cycles, repeat):
    flags = ["--jit-only", "--no-skip"] if mode == "jit" else ["--no-skip"]
    cmd = ["build/hyper_cpu", "--rom", "roms/lfsr32.rom", "--cycles", str(cycles),
           "--repeat", str(repeat), *flags]
    t = perf_counter()
    p = subprocess.run(cmd, cwd=root, capture_output=True, text=True, check=True, timeout=1800)
    elapsed = perf_counter() - t
    samples = [json.loads(line) for line in p.stdout.splitlines()]
    validate(samples, mode, cycles, repeat, tag)
    rates = [cycles/r["wall_s"]/1e9 for r in samples]
    median = statistics.median(rates[1:]) if repeat > 1 else None
    print(tag, mode, f"{cycles:,} cycles, first {rates[0]:.4f},",
          f"warm median {median:.4f}," if median else "single run,",
          f"process {elapsed:.6f} s, zero skips", flush=True)
    return dict(version=tag, mode=mode, cycles=cycles, command=cmd, process_s=elapsed,
                cold_gcps=rates[0], warm_gcps=median, samples=samples)


def validate(samples, mode, cycles, repeat, tag):
    assert len(samples) == repeat
    expected = lfsr.state(cycles)
    for i, row in enumerate(samples, 1):
        assert row["run"] == i and row["cycles"] == cycles
        assert 0 < row["wall_s"] < math.inf and 0 <= row["compile_s"] <= row["wall_s"]
        assert (row["compile_s"] > 0) == (i == 1)
        assert row["jit_s"] > 0 and row["verify_s"] >= 0
        assert row["jit_s"] + row["verify_s"] + row["compile_s"] <= row["wall_s"] + 2.1e-9
        half = 0.501e-9
        for field, scale in (("eff_ghz", 1), ("speedup_vs_3ghz", 3)):
            low = cycles/(row["wall_s"]+half)/1e9/scale
            high = cycles/(row["wall_s"]-half)/1e9/scale
            assert low-half <= row[field] <= high+half
        assert state(row) == expected, (row, expected)
        check_accounting(row)
        for key in ("l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles", "l4_stream_bytes",
                    "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history"):
            if tag == VERSION:
                assert type(row.get(key)) is int and row[key] == 0
            else:
                assert key not in row
        assert not row["cache_loaded"]
        for key in ("skipped_cycles", "l2_affine_jumped", "l2_cycle_jumped", "l3_cycles_skipped",
                    "l2_affine_certs", "l2_cycle_certs", "l2_proof_cycles", "l3_hits", "l3_probe_hits",
                    "l3_slice_hits", "l3_compositions", "scalar_cycles"):
            assert row[key] == 0
        if mode == "jit":
            assert row["mode"] == "jit_native" and row["l4_jit_cycles"] == cycles
        else:
            assert row["mode"] == "hyper_v3" and 4096 <= row["spec_committed"] < 4160
            assert row["spec_committed"] + row["l4_jit_cycles"] == cycles


def verify(doc):
    if not __debug__:
        raise RuntimeError("Enable assertions")
    assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() == DIGEST
    if doc["base_zip_sha256"] == HISTORICAL:
        assert hashlib.sha256(json.dumps(doc, sort_keys=True).encode()).hexdigest() == "eaaaedb3cdb3cfeb734d354dfdab75a618e9518d84136595b9d803389c4a0b06"
    else:
        assert doc["base_zip_sha256"] == DIGEST
    if "candidate_version" in doc or "candidate_sha256" in doc:
        assert doc["base_zip_sha256"] == DIGEST
        assert doc.get("candidate_version") == VERSION
        assert doc.get("candidate_sha256") == source_hashes(ROOT)
        tag = VERSION
    else:
        tag = "v3.2"
    assert doc["omp_threads"] == 1
    assert doc["rom_sha256"] == hashlib.sha256(ROM.read_bytes()).hexdigest()
    assert ROM.read_bytes() == ROMS["lfsr32"]
    expected = [("v3.1","jit",N), (tag,"jit",N), (tag,"strict",N), ("v3.1","strict",N),
                (tag,"jit",ORBIT), (tag,"strict",ORBIT)]
    assert len(doc["runs"]) == len(expected)
    for rec, triple in zip(doc["runs"], expected):
        assert (rec["version"], rec["mode"], rec["cycles"]) == triple
        n = rec["cycles"]
        rows = rec["samples"]
        repeat = 6 if n == N else 1
        flags = ["--jit-only", "--no-skip"] if rec["mode"] == "jit" else ["--no-skip"]
        assert rec["command"] == ["build/hyper_cpu", "--rom", "roms/lfsr32.rom", "--cycles",
                                   str(n), "--repeat", str(repeat), *flags]
        validate(rows, rec["mode"], n, repeat, rec["version"])
        times = [r["wall_s"] for r in rows]
        assert sum(times) - 1e-6 <= rec["process_s"] < math.inf
        assert rec["cold_gcps"] == n/times[0]/1e9
        if n == N:
            assert rec["warm_gcps"] == statistics.median(n/t/1e9 for t in times[1:])
        else:
            assert rec["warm_gcps"] is None
    print(f"PASS v3.1 and {tag}, all timed states and cycle accounts", flush=True)


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    parser = argparse.ArgumentParser()
    parser.add_argument("--cpu", type=int)
    parser.add_argument("--output", type=Path, default=ROOT/"build"/"comparison.json")
    parser.add_argument("--verify", type=Path)
    opts = parser.parse_args()
    if opts.verify:
        verify(json.loads(opts.verify.read_text()))
        return
    if opts.cpu is not None:
        os.sched_setaffinity(0, {opts.cpu})
    os.environ["OMP_NUM_THREADS"] = "1"
    assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() == DIGEST
    lfsr.verify_period()
    with tempfile.TemporaryDirectory() as tmp:
        with ZipFile(ARCHIVE) as z:
            z.extractall(tmp)
        base = Path(tmp)/"hyper_id4"
        candidate = Path(tmp)/"candidate"
        for rel in INPUTS:
            path = candidate/rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes((ROOT/rel).read_bytes())
        check_shared(base, candidate)
        hashes = source_hashes(candidate)
        for folder in (base, candidate):
            subprocess.run(["make", "-s", "CC=gcc", "build/hyper_cpu"], cwd=folder, check=True)
        doc = dict(base_zip_sha256=DIGEST, rom_sha256=hashlib.sha256(ROM.read_bytes()).hexdigest(),
                   candidate_version=VERSION, candidate_sha256=hashes,
                   cpu=opts.cpu, omp_threads=1, platform=platform.platform(),
                   gcc=subprocess.check_output(["gcc","--version"],text=True).splitlines()[0],
                   runs=[])
        for tag, path, mode in (("v3.1",base,"jit"), (VERSION,candidate,"jit"),
                                (VERSION,candidate,"strict"), ("v3.1",base,"strict")):
            doc["runs"].append(measure(path, tag, mode, N, 6))
        for mode in ("jit", "strict"):
            doc["runs"].append(measure(candidate, VERSION, mode, ORBIT, 1))
        verify(doc)
        opts.output.parent.mkdir(parents=True, exist_ok=True)
        opts.output.write_text(json.dumps(doc, indent=2)+"\n")


if __name__ == "__main__":
    main()
