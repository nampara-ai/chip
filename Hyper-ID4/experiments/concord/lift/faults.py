import json
from pathlib import Path
import tempfile
import shutil
import subprocess

root = Path(__file__).resolve().parent.parent
changes = {
    "shortTransient": ("finite", "BigInt(4*a)", "BigInt(3*a)"),
    "missingBit": ("finite", "BigInt(16*r)", "BigInt(8*r)"),
    "wrongOrder": ("finite", "a.j-b.j", "b.j-a.j"),
    "earlyCut": ("finite", "tape[last].t<=until", "tape[last].t<until"),
    "ignoreSlope": ("phases", "t-S[j][j]*x[j]", "t-x[j]"),
    "outOfPhase": ("phases", "r.maps[(i+l.inc)%L]", "r.maps[i]"),
    "lostBias": ("phases", "apply(d.M,x,d.v[a.next[j]])", "apply(d.M,x)"),
    "extraHorizontal": ("phases", "return rows(z,n-", "return rows(z,n+1n-"),
    "lostWrite": ("phases", "if(t<f)", "if(t<=f)"),
    "missingCorrection": ("phases", "factor*z[j]", "0*z[j]"),
}
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / "concord"
    path.mkdir()
    for d in root.parent.iterdir():
        if d.is_dir() and d != root:
            (path.parent / d.name).symlink_to(d)
    (path / "web").symlink_to(root / "web")
    shutil.copytree(root / "lift", path / "lift")

    def run(module, broken=False):
        p = subprocess.run(["node", "lift/test-" + module + ".js"], cwd=path, text=True,
                           capture_output=True, timeout=120)
        if broken:
            if p.returncode != 1 or "AssertionError" not in p.stderr:
                raise ValueError((fault, p.returncode, p.stderr[:460]))
        elif p.returncode:
            raise ValueError(p.stderr[:460])
        else:
            return json.loads(p.stdout)

    baseline = {module: run(module) for module in ("finite", "phases")}
    for fault, (module, old, new) in changes.items():
        target = path / "lift" / (module + ".js")
        body = target.read_text()
        if body.count(old) != 1:
            raise ValueError(fault)
        target.write_text(body.replace(old, new))
        run(module, True)
        target.write_text(body)
    for module, value in baseline.items():
        if run(module) != value:
            raise ValueError(module)
    print(json.dumps({"checks": baseline, "rejected": list(changes)}))
