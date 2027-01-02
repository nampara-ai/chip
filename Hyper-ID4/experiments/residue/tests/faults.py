import json
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
changes = {
    "binary": ("memory", "0x6996", "0x6997", "laws"),
    "optional": ("memory", "seen&optional", "0", "laws"),
    "precision": ("memory", "3*(cycle+1)", "2*(cycle+1)", "memory27"),
    "reset": ("memory", "Number(required[j]!==0)", "0", "memory28"),
    "order": ("memory", "a.j-b.j", "b.j-a.j", "memory0"),
    "phase": ("memory", "past+d-(past+h)%d", "past+d-past%d", "memory0"),
    "packed": ("series", "base=4096", "base=2048", "laws"),
    "carry": ("series", "(l&low[j])^high[j]", "high[j]", "laws"),
    "sign": ("series", 'a.op==="xor"&&a.value%2', "false", "laws"),
    "pair": ("series", "factor:1", "factor:0", "laws"),
    "singleton": ("series", "factor:2-n", "factor:1-n", "laws"),
    "tail": ("tail", "retain:depth", "retain:depth-1", "tail0"),
    "seed": ("memory", "prefix(x,start)", "Array(w).fill(0)", "tail0"),
    "counts": ("observe", "p.counts[j]+=", "p.counts[j]+=(dt?1n:0n)+", "laws"),
}
with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / root.name
    for name in ("mosaic", "strata", "helix", "lattice", "axis", "spectrum"):
        (path.parent / name).symlink_to(root.parent / name)
    shutil.copytree(root / "web", path / "web")
    (path / "lab").mkdir()

    def run(key, mutant=False):
        if key == "laws":
            code = (root / "tests/laws.js").read_text()
        else:
            index = int(key.removeprefix("memory").removeprefix("tail"))
            source = root / "lab" / ("tail.js" if key.startswith("tail") else "memory.js")
            code = source.read_text().split("const cases=list(")[0]
            code += f"const index={index};exercise(generate(index),{{index,bounded:0,giant:0,comparisons:0,mutants:0}});"
        p = subprocess.run(["node", "-", "0"*32], cwd=path / "lab", input=code,
                           capture_output=True, text=True, timeout=45)
        if mutant:
            if p.returncode != 1 or "AssertionError" not in p.stderr:
                raise RuntimeError((name, p.returncode, p.stderr[:600]))
        else:
            p.check_returncode()

    controls = sorted({item[-1] for item in changes.values()})
    for test in controls:
        run(test)
    for name, (file, old, new, case) in changes.items():
        target = path / "web" / (file + ".js")
        text = target.read_text()
        if text.count(old) != 1:
            raise ValueError(name)
        target.write_text(text.replace(old, new))
        run(case, True)
        target.write_text(text)
    for test in controls:
        run(test)
    print(json.dumps({"beforeAndAfter": controls, "rejected": list(changes)}))
