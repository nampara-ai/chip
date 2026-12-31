import os
import random
from tempfile import TemporaryDirectory
from pathlib import Path
from tests.test_all import run, expect, state
from benchmarks.workloads import ROMS, STATES


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    rng = random.Random(0x1D4)
    threads = os.environ.get("OMP_NUM_THREADS", "1")
    checked = 0
    for i in range(128):
        n = rng.randrange(250, 20001)
        data = rng.randbytes(rng.randint(8, 256))
        expected = state(run(data, n, "--baseline"))
        k = str((1, 7, 15, 16, 31, 32, 63, 64, 65, 127, 255, 256)[i % 12])
        for opts in ((), ("--no-cycle",), ("--no-skip",)):
            expect(data, n, expected, "--spec-k", k, "--no-jit", *opts)
            checked += 1
    print("PASS", checked, "differential runs on 128 seeded ROMs")
    with TemporaryDirectory() as d:
        file = str(Path(d) / "multi.bin")
        for name in ROMS:
            for k in (1, 15, 16, 33, 64, 255, 256):
                n = rng.randrange(4500, 16000)
                row = expect(ROMS[name], n, STATES[name](n), "--cache", file, "--spec-k", str(k))
                if k > 1:
                    assert row["cache_loaded"]
        print("PASS", 7*len(ROMS), "cross-ROM cache runs")
    for t in ("1", "2", "4"):
        os.environ["OMP_NUM_THREADS"] = t
        for name in ROMS:
            for k in (64, 127, 256):
                n = rng.randrange(5000, 10000)
                expect(ROMS[name], n, STATES[name](n), "--spec-k", str(k), "--no-skip", "--no-jit")
    os.environ["OMP_NUM_THREADS"] = threads
    print("PASS", 9*len(ROMS), "verifier runs across 1, 2 and 4 OpenMP threads")


if __name__ == "__main__":
    main()
