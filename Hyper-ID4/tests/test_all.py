import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from benchmarks.bench_realtime import EXE, check_accounting, state
from benchmarks.workloads import ROOT, ROMS, STATES, PERIODS, ticks12, ticks64, lfsr
from tests.fixtures import CUSTOM_PROGRAMS


def run(rom, cycles, *args):
    p = subprocess.run([str(EXE), "--hex", rom.hex(), "--cycles", str(cycles), *args],
                       text=True, capture_output=True, timeout=60, check=True)
    row = json.loads(p.stdout)
    check_accounting(row)
    if row["cycles"] != cycles:
        raise RuntimeError(row)
    return row


def expect(rom, cycles, expected, *args):
    row = run(rom, cycles, *args)
    if state(row) != expected:
        raise AssertionError((rom.hex(), cycles, args, state(row), expected))
    if "--no-skip" in args or "--jit-only" in args or "--baseline" in args:
        assert not row["skipped_cycles"]
    return row


def check_inputs():
    for bad in (["--hex", "9"], ["--hex", "ff" * 257], ["--hex", "91g0"],
                ["--hex", "aa", "--unknown"], ["--hex", "aa", "--cycles", "-3"],
                ["--hex", "aa", "--cycles", str(1 << 64)], ["--hex", "f0", "--spec-k", "257"]):
        r = subprocess.run([str(EXE), "--cycles", "42", *bad], capture_output=True, timeout=3)
        assert r.returncode == 2, bad


def check_legacy():
    broken = bytes.fromhex("91 AC 13 D2 F2 FE 17 D2 F2 FA 1B F6")
    for n, pc in [(3743, 3), (3744, 5), (3745, 3)]:
        expect(broken, n, (pc, 0x1f02, 3, 0), "--baseline")
        assert STATES["counter12"](n) != (pc, 0x1f02, 3, 0)
    for (name, h, n), result in zip(CUSTOM_PROGRAMS, (3, 0xe2, 15, 3, 0xd952), strict=True):
        data = bytes.fromhex(h)
        ref = state(run(data, n, "--baseline"))
        assert ref[3] == result, (name, ref)
        expect(data, n, ref)
        expect(data, n, ref, "--jit-only")
    for h, n, extras in (("91 A4 95 A8 90 22 D5 12 11 2F DB F0", 89, ()),
                         ("91 A4 95 A8 90 22 D4 12 11 FC F0", 75, ("--spec-k", "1"))):
        data = bytes.fromhex(h)
        expected = len(data) - 1, 0x510, 3, 0
        expect(data, n, expected, "--baseline")
        expect(data, n, expected, *extras)
    safe = expect(bytes.fromhex("91 A4 90 11 D2 FE F0"), 48, (3, 31, 4, 0), "--spec-k", "1")
    assert safe["l2_affine_jumped"] == 42
    print("PASS five application ROMs, two false-jump regressions, one valid affine jump")


def check_cache():
    with tempfile.TemporaryDirectory() as d:
        cache = Path(d) / "states.bin"
        for n in (10**12 + 37, 10**15 + 3):
            for _ in range(2):
                row = expect(ROMS["fib"], n, STATES["fib"](n), "--cache", str(cache))
                assert row["skipped_cycles"] > n - 10000
            assert row["cache_loaded"] and row["l3_hits"]
            b = bytearray(cache.read_bytes())
            b[-15] ^= 1
            cache.write_bytes(b)
            recovered = expect(ROMS["fib"], n, STATES["fib"](n), "--cache", str(cache))
            assert not recovered["cache_loaded"]
    print("PASS Fibonacci controls, cold and warm cache, invalid cache recovery")


def check_workloads():
    lfsr.verify_period()
    assert PERIODS["counter12"] == 12816
    assert PERIODS["lfsr32"] == 253403070405
    assert PERIODS["ram64"] == 98382635059784275264
    for name, data in ROMS.items():
        assert data == (ROOT / "roms" / (name + ".rom")).read_bytes()
        stops = {1, 16, 31, 32, 33, 63, 64, 65, 3743, 3745, 4095, 4096, 4097, 12819, 32771}
        if name == "counter12":
            stops.update(ticks12(n) for n in (15, 16, 255, 256, 4095, 4096, 4097))
        if name == "ram64":
            stops.update(ticks64(n) for n in (15, 16, 255, 256, 4095, 4096, 4097, 65536))
        for n in sorted(stops):
            want = STATES[name](n)
            expect(data, n, want, "--baseline")
            expect(data, n, want)
            expect(data, n, want, "--no-skip")
        n = 1_000_003
        for options in (("--jit-only",), (), ("--no-skip",), ("--baseline",)):
            row = expect(data, n, STATES[name](n), *options)
            if name != "fib" and "--baseline" not in options:
                assert row["l4_jit_cycles"] >= n - 4352
        print("PASS", name, len(stops), "stops plus 1,000,003 cycles in four modes")


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    check_inputs()
    check_legacy()
    check_cache()
    check_workloads()


if __name__ == "__main__":
    main()
