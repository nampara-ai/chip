from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from layer0 import silicon_kernel
from tools import atlas


API_V32 = "e99c4a53b098ff8b313d18eb9d629f46ff0dac449df219ea6fc1d28c0e12b83a"
API_V33 = "82b5512788738ca515ccd18cea2572b060566f3052ebd06d800cd7ea25b415f3"
API_V38 = "d01ef1f016210ecb0276dbcb0106476ed91651e78eb0407303628249f641b446"
API_V37 = "cc7c4566f1807c5d14e4dc08662ab9b88096a2f9f41801fae9203281517b4e4e"
API_V36 = "f4ef53fe934d993ac02a9e22c3c8cc945db3f37a3741c88bc42452de157322c6"
API_V35 = "e2de00b4b4764f921b53badbd4ae1d8bf7f2d55ff16d55f9fae9c7b9f05214bd"


def lookup(argument):
    stream = StringIO()
    with redirect_stdout(stream):
        atlas.main([argument])
    return json.loads(stream.getvalue())


class CatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = atlas.build()

    def test_reproducible(self):
        self.assertEqual(self.doc["version"], "3.8")
        self.assertEqual(self.doc["api_sha256"], API_V38)
        self.assertEqual(self.doc["api_sha256"], atlas.api_fingerprint(self.doc))
        for path, expected in atlas.outputs(self.doc).items():
            self.assertEqual(path.read_bytes(), expected, path)
        self.assertEqual(set(self.doc["source_sha256"]), set(atlas.inventory()))
        self.assertTrue(atlas.GENERATED.isdisjoint(self.doc["source_sha256"]))

    def test_previous_contracts(self):
        previous = {key: dict(self.doc[key]) for key in ("parts", "types", "options", "instructions")}
        for key in ("jit_stream_kind", "jit_expect_queries"):
            self.assertEqual(previous["parts"].pop(key)["role"], "C library")
        for key in ("LoopGraph", "PeriodicPart", "ComponentPlan"):
            previous["types"].pop(key)
        self.assertEqual(atlas.api_fingerprint(previous), API_V37)
        for key in ("jit_stream_bytes", "jit_stream_build_ns", "jit_stream_probes", "jit_stream_history"):
            self.assertEqual(previous["parts"].pop(key)["role"], "C library")
        for key, item in self.doc["types"].items():
            if item["source"].split("#")[0] in ("layer4/stream.h", "layer4/stream_emit.h"):
                previous["types"].pop(key)
        self.assertEqual(atlas.api_fingerprint(previous), API_V36)
        for key in ("jit_evaluated_rounds", "jit_edge_rounds", "jit_edge_cycles"):
            self.assertEqual(previous["parts"].pop(key)["role"], "C library")
        for key in ("Controller", "Cascade", "Digit", "Stride", "StrideEvent"):
            previous["types"].pop(key)
        self.assertEqual(atlas.api_fingerprint(previous), API_V35)
        for key in ("jit_compile_exact", "jit_evaluated_cycles"):
            self.assertEqual(previous["parts"].pop(key)["role"], "C library")
        previous["options"].pop("--exact")
        previous["types"].pop("Carry")
        config = previous["types"]["Config"]["declaration"]
        self.assertEqual(config.count("jit_only, exact,"), 1)
        previous["types"]["Config"] = dict(declaration=config.replace("jit_only, exact,", "jit_only,"))
        self.assertEqual(atlas.api_fingerprint(previous), API_V33)
        previous["types"].pop("Flow")
        self.assertEqual(atlas.api_fingerprint(previous), API_V32)

    def test_exact_contract(self):
        self.assertIn("exact_state", lookup("--option=--exact")["purpose"])
        self.assertIn("exact_state", lookup("--field=mode")["purpose"])
        for key in ("eff_ghz", "speedup_vs_3ghz"):
            self.assertEqual(self.doc["fields"][key]["type"], "number")
        self.assertEqual(self.doc["fields"]["l4_jit_cycles"]["type"], "integer")
        self.assertEqual(lookup("jit_compile_exact")["fixture"]["source"], "tests/test_exact.py")
        self.assertEqual(lookup("jit_evaluated_cycles")["role"], "C library")
        self.assertIn("layer4/carry.h#", lookup("Carry")["source"])
        for key in ("return_length", "certify_carry", "emit_carry", "emit_linear_exact", "compile_module"):
            self.assertEqual(self.doc["parts"][key]["role"], "Internal C")

    def test_weighted_contract(self):
        for key in ("jit_evaluated_rounds", "jit_edge_rounds", "jit_edge_cycles", "jit_stream_bytes",
                    "jit_stream_build_ns", "jit_stream_probes", "jit_stream_history"):
            self.assertEqual(self.doc["parts"][key]["signature"], f"uint64_t {key}(const Id4JitModule *mod)")
            self.assertEqual(self.doc["parts"][key]["bench"], "weighted")
        for key in ("cascade", "controller", "stride"):
            group = {k for k, v in self.doc["parts"].items() if v["source"].startswith(f"layer4/{key}.h#")}
            self.assertIn(f"plan_{key}", group)
            self.assertTrue(all(self.doc["parts"][k]["role"] == "Internal C" for k in group))
        self.assertIn("emit_carry_inverse", self.doc["parts"])
        for name, header in (("stream_certify", "stream"), ("emit_stream", "stream_emit")):
            item = self.doc["parts"][name]
            self.assertTrue(item["source"].startswith(f"layer4/{header}.h#"))
            self.assertEqual(item["role"], "Internal C")
            self.assertEqual(item["bench"], "weighted")
        for key in ("l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles", "l4_stream_bytes",
                    "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history"):
            self.assertEqual(lookup("--field=" + key)["type"], "integer")

    def test_links(self):
        for section in ("parts", "types", "options", "fields", "instructions"):
            for key, item in self.doc[section].items():
                for kind in ("source", "header"):
                    if kind not in item:
                        continue
                    path, lo, hi = re.fullmatch(r"(.+)#L(\d+)-L(\d+)", item[kind]).groups()
                    self.assertIn(path, self.doc["source_sha256"])
                    lines = (atlas.ROOT / path).read_text(encoding="utf-8").splitlines()
                    self.assertTrue(0 < int(lo) <= int(hi) <= len(lines), (key, kind))
                    sample = lines[int(lo) - 1:int(hi)]
                    if section == "parts":
                        self.assertIn(item["builder"].split(".")[-1] + "(", sample[0])
                        self.assertIn(item["bench"], self.doc["benches"])
                    elif section == "types":
                        self.assertIn(key, "\n".join(sample))
                    elif section in ("options", "fields"):
                        self.assertIn(key, sample[0])
                    else:
                        self.assertIn(f"case {int(item['opcode'], 16)}:", sample[0])

    def test_lookups(self):
        self.assertEqual(lookup("id4_step")["fixture"]["source"], "tests/test_components.c")
        self.assertEqual(lookup("run")["builder"], "sdk.runtime.run")
        self.assertEqual(lookup("engine_run")["builder"], "run")
        self.assertEqual(lookup("Id4JitFn")["language"], "C")
        self.assertEqual(lookup("--opcode=0xe4")["assembly"], "JC 4")
        self.assertEqual(lookup("JMP")["encodings"]["F8"], "JMP -8")
        self.assertEqual(lookup("--rom=ram64")["period_cycles"], "98382635059784275264")
        rows = json.loads((atlas.ROOT / "tests/weighted.json").read_bytes())
        self.assertEqual(set(self.doc["workloads"]), set(rows))
        self.assertEqual(lookup("--workload=hist32")["hex"], rows["hist32"])
        for key, raw in rows.items():
            rec = self.doc["workloads"][key]
            self.assertEqual(rec["sha256"], atlas.digest(bytes.fromhex(raw)))
            self.assertIn(raw, rec["command"])
        self.assertEqual(lookup("--field=skipped_cycles")["type"], "integer")
        self.assertEqual(lookup("--option=--no-skip")["purpose"], atlas.OPTIONS["--no-skip"])
        self.assertEqual(set(lookup("--list")["parts"]), set(self.doc["parts"]))
        with redirect_stderr(StringIO()):
            for args in [["--opcode", "100"], ["bad_name"], ["run", "--list"]]:
                with self.assertRaises(SystemExit) as call:
                    atlas.main(args)
                self.assertNotEqual(call.exception.code, 0)

    def test_result_fields(self):
        measurements = json.loads((atlas.ROOT / "results/comparison.json").read_bytes())
        for run in measurements["runs"]:
            for sample in run["samples"]:
                current_only = {"l4_exact_rounds", "l4_edge_rounds", "l4_edge_cycles", "l4_stream_bytes",
                                "l4_stream_build_ns", "l4_stream_probes", "l4_stream_history"}
                self.assertEqual(sample.keys(), self.doc["fields"].keys()-current_only)
                for key, value in sample.items():
                    kind = self.doc["fields"][key]["type"]
                    self.assertIn(type(value), {"integer": (int,), "number": (int, float),
                                                "boolean": (bool,), "string": (str,)}[kind])

    def test_stale_page(self):
        with TemporaryDirectory() as directory:
            book = Path(directory) / "Parts.md"
            book.write_bytes(atlas.BOOK.read_bytes() + b"extra")
            with patch.object(atlas, "BOOK", book), redirect_stderr(StringIO()):
                with self.assertRaises(SystemExit):
                    atlas.main([], quiet=True)
            self.assertTrue(book.read_bytes().endswith(b"extra"))

    def test_bad_inputs(self):
        with TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            (root / "in").write_bytes(b"test")
            (root / "link").symlink_to(root / "in")
            index = root / "inventory.txt"
            with patch.object(atlas, "INVENTORY", index), patch.object(atlas, "ROOT", root):
                for bad in ("", "in\nin", "link", "missing", "../outside", "build/log", "sdk/catalog.json",
                            "./in", str(root / "in")):
                    index.write_text(bad + "\n", encoding="utf-8")
                    with self.assertRaises(ValueError, msg=bad):
                        atlas.inventory()
                index.write_text("in\n", encoding="utf-8")
                self.assertEqual(atlas.inventory(), ["in"])

    def test_anchor_adapter(self):
        expected = dict(pc=2, registers=7, flags=0, ram=7)
        sample = dict(expected, ram="0000000000000007", margin_V=0.09, vdd_fJ=4, heat_fJ=3)
        rows = [dict(pc=1, registers=7, flags=0, ram="0", vdd_fJ=2, heat_fJ=1), sample]
        summary = dict(peak_kcl_A=1e-14, mean_vdd_fJ=3)
        image = bytes.fromhex("97 c0")
        with patch.object(silicon_kernel, "run_analog_mna", return_value=(rows, summary)) as solver:
            match = silicon_kernel.anchor_check(image, 2, expected)
            solver.assert_called_once_with(image, 2)
            self.assertTrue(match["match"])
            self.assertEqual(match["analog_state"], expected)
            self.assertEqual(match["total_vdd_fJ"], 6)
            self.assertEqual(match["total_heat_fJ"], 4)
            self.assertFalse(silicon_kernel.anchor_check(image, 2, dict(expected, pc=3))["match"])


if __name__ == "__main__":
    unittest.main()
