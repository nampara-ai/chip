import json
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
faults = [
    ("module", "pivot divisibility", "v%space.diag[i]===0", "(v&1)===0"),
    ("coordinates", "wrong impact", "multiple,period};", "multiple,period:1};"),
    ("coordinates", "driver weight", "(1-weight.get(ids[pivot]))", "(1+weight.get(ids[pivot]))"),
    ("phases", "ignore entry phase", "src.pulses,-v-k", "src.pulses,-k"),
    ("receiver", "signed combination", "y[j]*factor", "y[j]"),
    ("basis", "complement loss", "(a+u[j]-v[j])", "(u[j]-v[j])"),
    ("calendar", "missing prefix", "y=power(cell,warm)[y];", "y=y;"),
    ("calendar", "reverse tie", "short.j<long.j", "short.j>long.j"),
    ("calendar", "misplaced clock", "ticks=(t-head)%period", "ticks=(t-head+1n)%period"),
    ("calendar", "reversed composition", "x.map(k=>y[k])", "y.map(k=>x[k])")
]


def run(base, suite):
    return subprocess.run(["node", "tests/"+suite+".js"], cwd=base,
                          text=True, capture_output=True, timeout=90)


with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp) / "axis"
    for directory in ["web", "tests"]:
        shutil.copytree(root / directory, base / directory)
    for directory in ["mosaic", "strata", "helix", "lattice"]:
        (base.parent / directory).symlink_to(root.parent / directory, target_is_directory=True)
    controls = {}
    for name, label, old, new in faults:
        suite = "calendar" if name == "calendar" else "coordinates"
        if suite not in controls:
            controls[suite] = run(base, suite).check_returncode()
        path = base / ("web/"+name+".js")
        original = path.read_text()
        if original.count(old) != 1:
            raise ValueError(label)
        path.write_text(original.replace(old, new))
        trial = run(base, suite)
        path.write_text(original)
        if trial.returncode != 1 or not any(v in trial.stderr for v in [
            "AssertionError [ERR_ASSERTION]", "RangeError: unbalanced superposition"
        ]):
            raise ValueError((label,trial.stderr[:500]))
    for suite in controls:
        run(base, suite).check_returncode()
print(json.dumps([f[1] for f in faults]))
