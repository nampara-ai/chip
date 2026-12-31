import json
import statistics
import sys
from pathlib import Path

from benchmarks.bench_realtime import MODES, check_accounting, state
from benchmarks.workloads import ROMS, ROOT, PERIODS, STATES, lfsr


def audit(path):
    metadata, *series = map(json.loads, path.read_text().splitlines())
    if not series:
        raise ValueError("Empty run file")
    count = 0
    cycles = 0
    for item in series:
        name, mode, n = item["rom"], item["mode"], item["cycles"]
        rows = item["samples"]
        assert len(rows) == 1 + metadata["warm"]
        assert item["period"] == PERIODS[name] and item["hex"] == ROMS[name].hex()
        assert bytes.fromhex(item["hex"]) == (ROOT / "roms" / (name+".rom")).read_bytes()
        want = STATES[name](n)
        assert want == tuple(item["expected"])
        assert item["command"] == ["build/hyper_cpu", "--rom", "roms/"+name+".rom",
                                  "--cycles", str(n), "--repeat", str(len(rows)), *MODES[mode]]
        for index, row in enumerate(rows):
            assert state(row) == want and n == row["cycles"] and row["run"] == index+1
            check_accounting(row)
            assert not row["cache_loaded"]
            assert row["mode"] == {"scalar": "baseline", "jit": "jit_native"}.get(mode, "hyper_v3")
            if mode != "hyper":
                assert row["skipped_cycles"] == 0
            if name in ("ram64", "lfsr32", "counter32", "mix32"):
                assert not row["l2_cycle_jumped"] and n < PERIODS[name]
            if mode == "jit":
                assert row["l4_jit_cycles"] == n
            elif mode == "scalar":
                assert row["scalar_cycles"] == n
            elif mode == "verifier":
                assert row["spec_committed"] == n
            elif mode in ("strict","hyper") and n >= 1000000 and name != "fib":
                assert row["l4_jit_cycles"] >= n - 4352
            if row["l4_jit_cycles"]:
                assert (row["compile_s"] > 0) == (index == 0)
            if name == "fib":
                assert row["l2_cycle_certs"] and not row["l4_jit_cycles"]
            count += 1
            cycles += n
        speeds = [n / r["wall_s"] / 1e9 for r in rows[1:]]
        assert statistics.median(speeds) == item["median_gcps"]
        assert min(speeds) == item["min_gcps"] and max(speeds) == item["max_gcps"]
    print(f"PASS {path.name}    {len(series)} configurations    {count} runs    {cycles:,} guest cycles")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions")
    lfsr.verify_period()
    for file in (map(Path, sys.argv[1:]) if sys.argv[1:] else sorted((ROOT / 'results').glob('*.jsonl'))):
        audit(file)
