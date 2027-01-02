import json
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
changes = {
    "duplicateOrigin": ("signal", "c=parts[j].factor", "c=1", "signal"),
    "lostBias": ("signal", "r[w]+dot(r,x)", "dot(r,x)", "signal"),
    "lostPhase": ("words", "z=step(H,z,Number(n%phase))", "z=step(H,z,0)", "signal"),
    "lostTie": ("words", "if(t<first)", "if(t<=first)", "signal"),
    "liftOffset": ("words", "x[j]-v[j]", "x[j]", "words"),
    "transpose": ("words", "s%a,V,H", "s%a,H,V", "words"),
    "order": ("words", "j=a.next[i]", "j=i", "words"),
    "shiftedPeriod": ("kernel", "3n*7n", "5n*7n", "kernel"),
    "lostCount": ("kernel", "counts[j]+=count", "counts[j]+=count+1n", "kernel"),
    "watch": ("kernel", "emit&&at<=t", "emit&&at<t", "kernel"),
    "forgetEarly": ("forget", "4*d*r.delay", "3*d*r.delay", "forget"),
    "suffixTime": ("forget", "n=span/delay", "n=span/delay+1n", "forget"),
    "pulse": ("paired", "at&&BigInt(at)<=stop", "at&&BigInt(at)<stop", "paired"),
    "stale": ("paired", "!lists||offset.some", "!lists||false&&offset.some", "paired"),
    "lostResidue": ("feedback", "w.every>1&&x.parts", "false&&w.every>1&&x.parts", "signal"),
}
with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / root.name
    for name in ("mosaic", "strata", "helix", "lattice", "axis", "spectrum", "residue", "invariant"):
        (path.parent / name).symlink_to(root.parent / name)
    shutil.copytree(root / "web", path / "web")
    shutil.copytree(root / "tests", path / "tests")

    def run(key, mutant=False):
        proc = subprocess.run(["node", "tests/" + key + ".js"], cwd=path, capture_output=True,
                              text=True, timeout=60)
        if mutant:
            if proc.returncode != 1 or "AssertionError" not in proc.stderr:
                raise RuntimeError((name, proc.returncode, proc.stderr[:600]))
        else:
            if proc.returncode:
                raise RuntimeError((key, proc.stderr[:600]))
            return json.loads(proc.stdout)

    controls = {key: run(key) for key in sorted({item[-1] for item in changes.values()})}
    for name, (file, old, new, case) in changes.items():
        target = path / "web" / (file + ".js")
        text = target.read_text()
        if text.count(old) != 1:
            raise ValueError(name)
        target.write_text(text.replace(old, new))
        run(case, True)
        target.write_text(text)
    if any(run(key) != value for key, value in controls.items()):
        raise ValueError("control changed")
    print(json.dumps({"beforeAndAfter": list(controls), "rejected": list(changes)}))
