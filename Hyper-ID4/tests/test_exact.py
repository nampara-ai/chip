import subprocess
import unittest

from benchmarks.workloads import ROMS, ROOT, STATES
from sdk import run
from sdk.runtime import _check


class ExactTests(unittest.TestCase):
    def test_endpoints(self):
        maximum = (1 << 64) - 1
        for name in ("ram64", "counter32", "lfsr32"):
            with self.subTest(name=name):
                row = run(ROMS[name], maximum, mode="exact")
                self.assertEqual(_check(row, maximum, "exact"), STATES[name](maximum))
                self.assertLessEqual(row["l4_jit_cycles"], 128)
                self.assertGreater(row["skipped_cycles"], 0)

    def test_witness(self):
        rom = bytes.fromhex("91ac17b013c0e2fcb113c1e2fbb213c2e2fbb3515213c3fa")
        for mode in ("jit", "exact"):
            row = run(rom, 21849, mode=mode, verify=True)
            self.assertEqual(_check(row, 21849, mode), (3, 0x1012, 0, 0x2000))
            if mode == "jit":
                self.assertEqual(row["skipped_cycles"], 0)
            else:
                self.assertEqual(row["l4_exact_rounds"], 4095)
                self.assertEqual(row["skipped_cycles"], 21825)

    def test_borrow(self):
        rom = bytes.fromhex("91acb023c060d2fbb123c160d2fab223c260d2fab323c360fb")
        row = run(rom, 100003, mode="exact", verify=True)
        self.assertGreater(row["skipped_cycles"], 99900)
        for change in (dict(mode="jit_native"), dict(l2_affine_jumped=1),
                       dict(skipped_cycles=0), dict(eff_ghz=1), dict(speedup_vs_3ghz=1), dict(eff_ghz=False),
                       dict(l4_stream_bytes=-1), dict(l4_stream_build_ns=1<<64),
                       dict(l4_stream_probes=True), dict(l4_stream_history=1.0),
                       dict(l4_stream_probes=1), dict(l4_stream_build_ns=1),
                       dict(l4_stream_history=row["l4_exact_rounds"]+1),
                       dict(spec_committed=1, l4_jit_cycles=row["l4_jit_cycles"]-1)):
            with self.subTest(change=change), self.assertRaises(RuntimeError):
                _check(row | change, 100003, "exact")

    def test_switches(self):
        for flag in ("--jit-only", "--no-skip", "--no-cycle", "--no-affine",
                     "--no-cache", "--baseline", "--no-jit", "--cache"):
            args = [ROOT / "build/hyper_cpu", "--hex", "00", "--cycles", "1", "--exact", flag]
            p = subprocess.run(args + (["unused"] if flag == "--cache" else []), capture_output=True)
            self.assertEqual(p.returncode, 2, flag)
            self.assertFalse(p.stdout)
