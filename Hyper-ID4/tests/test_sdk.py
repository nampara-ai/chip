import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from sdk import ISA, Instruction, TraceStep, assemble, decode, disassemble, run, trace


ROOT = Path(__file__).resolve().parents[1]
ADD = bytes.fromhex("97 A4 11")


class ProgrammerTools(unittest.TestCase):
    def test_instruction_card(self):
        self.assertEqual(len(ISA), 16)
        self.assertTrue(all(isinstance(op, Instruction) for op in ISA))
        self.assertEqual(len({op.mnemonic for op in ISA}), 16)
        self.assertEqual(ISA[2].flags, "ZCNV")
        self.assertEqual(decode(0x91), "LDI 1")
        self.assertEqual(decode(0xA4), "MOV R1, R0")
        self.assertEqual(decode(0x1B), "ADD R2, R3")
        self.assertEqual(decode(0x7B), "SHL R2, R3")
        self.assertEqual(decode(0x08), "NOP 8")
        self.assertEqual(decode(0xF8), "JMP -8")

    def test_all_bytes(self):
        image = bytes(range(256))
        self.assertEqual(assemble(disassemble(image)), image)
        for byte in image:
            self.assertEqual(assemble(decode(byte)), bytes([byte]))
        for rom in (ROOT / "roms").glob("*.rom"):
            image = rom.read_bytes()
            self.assertEqual(assemble(disassemble(image)), image)

    def test_examples(self):
        for stem in ("add", "counter12", "fib"):
            source = (ROOT / "examples" / (stem + ".asm")).read_text()
            expected = ADD if stem == "add" else (ROOT / "roms" / (stem + ".rom")).read_bytes()
            self.assertEqual(assemble(source), expected)

    def test_labels(self):
        self.assertEqual(assemble("jC end\n NoP\nend:\nJz end"), bytes.fromhex("E2 00 D0"))
        self.assertEqual(assemble("a: JMP b\n" + "NOP\n" * 6 + "b: LDI 0xF\nJMP a"), bytes.fromhex("F7 00 00 00 00 00 00 9F F8"))
        ring = assemble("start: JMP end\n" + "NOP\n" * 254 + "end: JMP start")
        self.assertEqual(ring, b"\xff" + bytes(254) + b"\xf1")
        self.assertEqual([step.pc for step in trace(ring, 3)], [255, 0, 255])

    def test_diagnostics(self):
        for bad in ("", "NOP\n" * 257, "foo:", "ADD R0", "ADD R0 R1", "JMP -9", "LD 16",
                    "LDI -1", "ADD R4, R0", "JC 8", "add ,r0", "X: NOP\nX: NOP", "3: ST 0",
                    "JMP missing", "LDi 12,3", "what", "JMP far\n" + "NOP\n" * 7 + "far: NOP"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                assemble(bad)
        with self.assertRaisesRegex(ValueError, "line 3"):
            assemble("LDI 1\n\nLD 16")
        for bad in (-1, True, 256, 3.5):
            with self.assertRaises(ValueError):
                decode(bad)
        for bad in (b"", bytes(257), 2, "97"):
            for action in (disassemble, lambda code: run(code, 1), lambda code: trace(code, 1)):
                with self.assertRaises((TypeError, ValueError)):
                    action(bad)
        for bad in (0, -1, False, 1.2, 1 << 64):
            with self.assertRaises(ValueError):
                trace(ADD, bad)
            with self.assertRaises(ValueError):
                run(ADD, bad)
        with self.assertRaises(ValueError):
            run(ADD, 3, mode="typo")

    def test_trace(self):
        code = bytearray(ADD)
        it = trace(code, 4)
        code.clear()
        self.assertEqual(list(it), [
            TraceStep(1, 0, 0x97, 1, 7, 0, 0),
            TraceStep(2, 1, 0xA4, 2, 0x77, 0, 0),
            TraceStep(3, 2, 0x11, 3, 0x7E, 12, 0),
            TraceStep(4, 3, 0, 4, 0x7E, 12, 0),
        ])
        steps = list(trace(assemble("LDI 15\nST 15\nLDI 0\nLD 15"), 4))
        self.assertEqual(steps[-1][3:], (4, 15, 4, 15 << 60))

    def test_execution_modes(self):
        for mode in ("strict", "scalar", "jit", "verifier", "hyper"):
            row = run(ADD, 3, mode=mode, verify=True)
            self.assertEqual((row["pc"], row["registers"], row["flags"], row["ram"]), (3, 126, 12, "0" * 16))
        fib = (ROOT / "roms" / "fib.rom").read_bytes()
        self.assertEqual(run(fib, 10000, verify=True)["skipped_cycles"], 0)
        self.assertGreater(run(fib, 10000, mode="hyper", verify=True)["skipped_cycles"], 0)
        lfsr = (ROOT / "roms" / "lfsr32.rom").read_bytes()
        row = run(lfsr, 510001, verify=True)
        self.assertGreater(row["spec_committed"], 0)
        self.assertGreater(row["l4_jit_cycles"], 0)

    def test_native_response_checks(self):
        base = run(ADD, 3)
        for patch_row in (
            {"cycles": 2}, {"run": 0}, {"mode": "baseline"}, {"skipped_cycles": 1},
            {"l2_affine_jumped": 1}, {"scalar_cycles": 3}, {"spec_committed": -1},
            {"spec_committed": 2, "l2_cycle_jumped": 1, "skipped_cycles": 1},
            {"l3_probe_hits": 1}, {"registers": 65536}, {"flags": 16}, {"ram": "0"}, {"pc": -1},
            {"pc": 2}, {"registers": 125}, {"flags": 0}, {"ram": "1" * 16},
            {"l4_exact_rounds": 1}, {"l4_edge_rounds": True}, {"l4_edge_cycles": 2},
            {"l4_stream_bytes": 1}, {"l4_stream_build_ns": 1}, {"l4_stream_probes": 1},
            {"l4_stream_history": True},
        ):
            response = subprocess.CompletedProcess([], 0, json.dumps(base | patch_row), "")
            with self.subTest(patch=patch_row), patch("sdk.runtime.subprocess.run", return_value=response):
                with self.assertRaises(RuntimeError):
                    run(ADD, 3, verify=True)
        stream = {k for k in base if k.startswith("l4_stream_")}
        self.assertEqual(len(stream), 4)
        for remove in (stream, {min(stream)}):
            short = {k: v for k, v in base.items() if k not in remove}
            response = subprocess.CompletedProcess([], 0, json.dumps(short), "")
            with patch("sdk.runtime.subprocess.run", return_value=response), self.assertRaises(RuntimeError):
                run(ADD, 3)
        with self.assertRaisesRegex(RuntimeError, "Missing engine"):
            run(ADD, 3, executable=ROOT / "build" / "absent-engine")

    def test_command_line(self):
        def cli(*argv, data=b"", code=0):
            p = subprocess.run([sys.executable, "-B", "-m", "sdk", *argv], cwd=ROOT,
                               input=data, capture_output=True, timeout=15)
            self.assertEqual(p.returncode, code, p.stderr)
            if code:
                self.assertNotIn(b"Traceback", p.stderr)
            return p.stdout

        self.assertEqual(cli("assemble", "examples/add.asm", "-o", "-"), ADD)
        self.assertEqual(assemble(cli("disassemble", "-", data=ADD).decode()), ADD)
        self.assertEqual(len(cli("isa").splitlines()), 16)
        self.assertEqual(json.loads(cli("isa", "0xF9"))["assembly"], "JMP -7")
        self.assertEqual(json.loads(cli("isa", "shr"))["opcode"], 8)
        records = cli("trace", "-", "--cycles", "3", data=ADD).splitlines()
        self.assertEqual(json.loads(records[-1])["flags"], 12)
        self.assertEqual(json.loads(cli("run", "-", "--cycles", "3", "--verify", data=ADD))["registers"], 126)
        cli("isa", "bad-op", code=2)
        cli("trace", "-", "--cycles", "0", data=ADD, code=2)
        cli("disassemble", "-", data=bytes(257), code=2)
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / "sample.asm"
            src.write_text("LDI 1")
            cli("assemble", str(src), "-o", str(src), code=2)
            self.assertEqual(src.read_text(), "LDI 1")
            cli("assemble", str(src), "-o", str(src.with_suffix(".rom")))
            self.assertEqual(src.with_suffix(".rom").read_bytes(), b"\x91")


class WeightedTests(unittest.TestCase):
    def test_counter_interfaces(self):
        import hashlib
        from sdk.runtime import _check

        source = ROOT / "tests/weighted.json"
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(),
                         "1880501dff0fef2ca5778951abfc47d5b91f629958933e783b36bd3e2f2c845f")
        cases = json.loads(source.read_bytes())
        self.assertEqual(len(cases), 16)
        streams = {"ripple32", "classify32", "scan32"}
        self.assertTrue(streams < set(cases))
        fields = json.loads((ROOT / "sdk/catalog.json").read_text())["fields"]
        with tempfile.TemporaryDirectory() as folder:
            driver = Path(folder) / "counters"
            subprocess.run(["gcc", "-std=c17", "-O3", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                            "-Iinclude", "tests/check_weighted.c", "build/libhyper_id4.a",
                            "-lpthread", "-ldl", "-lm", "-fopenmp", "-o", driver], cwd=ROOT, check=True)
            for name, code in cases.items():
                budgets = (1_000_003, 100_000_003) if name in streams else (1_000_003,)
                for clocks in budgets:
                    with self.subTest(name=name, clocks=clocks):
                        row = run(bytes.fromhex(code), clocks, mode="exact", verify=clocks == budgets[0])
                        got = subprocess.check_output([driver, code, str(clocks)], timeout=180, text=True)
                        self.assertEqual(row.keys(), fields.keys())
                        state = _check(row, clocks, "exact", require_stream=True)
                        keys = ("skipped_cycles", "l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles",
                                "l4_stream_bytes", "l4_stream_probes", "l4_stream_history")
                        counts = tuple(row[key] for key in keys)
                        self.assertEqual((*state, *counts), tuple(map(int, got.split())))
                        debit, rounds, edges, cost, size, probes, history = counts
                        self.assertEqual(debit + row["l4_jit_cycles"], clocks)
                        self.assertGreater(rounds, 0)
                        self.assertEqual(edges > 0, name == "hist32" or name in streams)
                        self.assertEqual(probes, 0)
                        self.assertEqual(size, 8*1024*1024 if clocks != budgets[0] else 0)
                        if not size:
                            self.assertEqual(row["l4_stream_build_ns"], 0)
                        self.assertEqual(history > 0, name in streams)
                        if name in streams and not size:
                            self.assertEqual((edges, cost), (rounds, debit))
                        if name == "hist32" or size:
                            self.assertLess(edges, rounds)
                            for change in ({"l4_edge_cycles": 0}, {"l4_edge_rounds": rounds+1},
                                           {"l4_exact_rounds": edges}, {"l4_edge_rounds": True}):
                                with self.assertRaises(RuntimeError):
                                    _check(row | change, clocks, "exact", require_stream=True)


if __name__ == "__main__":
    unittest.main()
