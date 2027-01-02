import json
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
faults = [
    ("basis", "basis", "premature lift", "j<2;j++", "j<1;j++", "projection lift"),
    ("basis", "basis", "observer bias", "r.concat(dotColumn(O[j],M,w))", "r.concat(0)", ""),
    ("interactions", "interactions", "drop negative coefficients", "factors[m]-factors[m+b]", "factors[m]+factors[m+b]", "interaction weights"),
    ("interactions", "interactions", "lost nonlinear terms", "const d=weights[j].length-1", "const d=0", ""),
    ("interactions", "interactions", "extra divisibility", "a-order(m)", "a+1", ""),
    ("frames", "frames", "lost entry phase", "src.pulses,-v-k", "src.pulses,-k", ""),
    ("frames", "frames", "lost displacement", "bias:frame.bias[a.digit]", "bias:0", ""),
    ("words", "frames", "reversed ties", "for(const j of indices)if(letters[j].offset<L)", "for(const j of indices.slice().reverse())if(letters[j].offset<L)", ""),
    ("words", "frames", "composition order", "evaluate(b,a[j])", "evaluate(a,b[j])", ""),
    ("words", "frames", "omit final partial lap", "a.offset<=tail", "a.offset<tail", ""),
    ("window", "window", "wire order", "a.j-b.j", "b.j-a.j", ""),
    ("window", "window", "ignore gap phase", 'phase+"."', '0+"."', ""),
    ("window", "window", "late pulse", "sources[from].arrival(k)", "sources[from].arrival(k)+1n", "")
]
def run(base, suite):
    return subprocess.run(["node", "tests/"+suite+".js"], cwd=base, text=True, capture_output=True, timeout=60)

with tempfile.TemporaryDirectory() as tmp:
    copy = Path(tmp) / "spectrum"
    for directory in ["web", "tests"]:
        shutil.copytree(root / directory, copy / directory)
    for directory in ["mosaic", "strata", "helix", "lattice", "axis"]:
        (copy.parent / directory).symlink_to(root.parent / directory, target_is_directory=True)
    controls = {}
    for filename, suite, label, old, new, guard in faults:
        if suite not in controls:
            x = run(copy, suite)
            if x.returncode or x.stderr:
                raise ValueError(x.stderr[:700])
            controls[suite] = x.stdout
        path = copy / ("web/"+filename+".js")
        original = path.read_text()
        if original.count(old) != 1:
            raise ValueError((label, original.count(old)))
        path.write_text(original.replace(old, new))
        x = run(copy, suite)
        path.write_text(original)
        expected = ("RangeError: "+guard) if guard else "AssertionError [ERR_ASSERTION]"
        if x.returncode != 1 or expected not in x.stderr:
            raise ValueError((label, x.stderr[:480]))
    for suite, output in controls.items():
        x = run(copy, suite)
        if x.returncode or x.stderr or output != x.stdout:
            raise ValueError(suite)
    print(json.dumps(dict(tests={k: json.loads(v) for k,v in controls.items()}, faults=[r[2] for r in faults])))
