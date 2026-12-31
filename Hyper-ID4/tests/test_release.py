import hashlib
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from tools import sdk
from tools.atlas import ROOT
from tools.check_source import inspect_source


class ReleaseTests(unittest.TestCase):
    def test_distribution(self):
        paths = sdk.members()
        self.assertEqual(len(paths), len(set(paths)))
        for name in ("LICENSE", "include/hyper_id4.h", "layer4/jit_compiler.h", "layer4/carry.h",
                     "layer4/linear_exact.h", "layer4/controller.h", "layer4/cascade.h", "layer4/stride.h",
                     "layer4/stream.h", "layer4/stream_emit.h", "layer4/subspace.h", "layer4/components.h",
                     "sdk/Exact.md", "tests/check_weighted.c", "tests/weighted.json", "tests/test_exact.py", "sdk/catalog.json", "sdk/Parts.md"):
            self.assertIn(name, paths)
        self.assertEqual((ROOT / "SHA256SUMS").read_bytes(), sdk.manifest())
        for name in paths:
            self.assertNotIn("build", Path(name).parts)
            self.assertNotIn(Path(name).suffix, (".pyc", ".o", ".so", ".a"))
        self.assertIn('#define HYPER_ID4_VERSION "3.8"', (ROOT / "include/hyper_id4.h").read_text().splitlines())

    def test_inventory_integrity(self):
        with tempfile.TemporaryDirectory() as tmp:
            edited = Path(tmp) / "inventory.txt"
            inventory = sdk.atlas.INVENTORY.read_text().splitlines()
            inventory.remove("layer4/carry.h")
            edited.write_text("\n".join(inventory) + "\n")
            with patch.object(sdk.atlas, "INVENTORY", edited):
                with self.assertRaisesRegex(ValueError, "inventory"):
                    sdk.members()

    def test_links(self):
        files = set(sdk.members()) | {"SHA256SUMS"}
        for name in sorted(files):
            if not name.endswith(".md"):
                continue
            origin = ROOT / name
            for link in re.findall(r"\]\(([^)]+)\)", origin.read_text()):
                if link.startswith("https://"):
                    continue
                rel, _, anchor = link.partition("#")
                path = (origin.parent / rel).resolve() if rel else origin
                key = path.relative_to(ROOT).as_posix()
                self.assertTrue(key in files or any(f.startswith(key+"/") for f in files), (name, link))
                if anchor and path.suffix == ".md":
                    headings = re.findall(r"^#+ (.+)$", path.read_text(), re.M)
                    slugs = {re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-") for h in headings}
                    self.assertIn(anchor, slugs, (name, link))
                elif anchor:
                    lines = path.read_text().splitlines()
                    self.assertRegex(anchor, r"^L\d+(?:-L\d+)?$")
                    self.assertTrue(all(1 <= int(n) <= len(lines) for n in re.findall(r"\d+", anchor)))

    def test_reproducible_package(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            with patch.object(sdk, "ROOT", dest):
                for name in [*sdk.atlas.inventory(), "sdk/Parts.md", "sdk/catalog.json", "SHA256SUMS"]:
                    target = dest / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes((ROOT/name).read_bytes())
                (dest / "private.txt").write_text("excluded")
                first = sdk.package()
                path = dest / "build" / sdk.ARCHIVE
                self.assertEqual(first["sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
                self.assertEqual(sdk.package(), first)
                with ZipFile(path, "a") as archive:
                    archive.writestr("extra.txt", b"unexpected")
                with self.assertRaises(ValueError):
                    sdk.verify(path)
                (dest / "roms/fib.rom").write_bytes(b"bad")
                with self.assertRaises(ValueError):
                    sdk.package()

    def test_comment_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name, data in (("test.py", "x = 1 # note"), ("test.c", "int x; /* note */"),
                               ("Makefile", "x = y # note"), ("test.asm", "NOP ; note"),
                               ("test.html", "<script>1; // note\n</script>")):
                p = Path(tmp) / name
                p.write_text(data)
                with self.assertRaises(ValueError):
                    inspect_source(p)
