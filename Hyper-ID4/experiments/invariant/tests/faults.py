import json
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
changes = {
    "scalarPeriod": ("floors", "n%=32n*m", "n%=16n*m", "algebra"),
    "orderedWord": ("floors", "mul(V,mul(middle,power(H,first)))", "mul(middle,mul(V,power(H,first)))", "algebra"),
    "initialCount": ("floors", "Number((b/m)&15n)", "Number((b/m)&7n)", "algebra"),
    "simultaneous": ("observer", "))[0]-H-1n", "))[0]-H", "observer"),
    "lostTransient": ("observer", "if(N>lap)", "if(false)", "observer"),
    "lostProjection": ("observer", "apply(initial[0],x)", "vec(w)", "observer"),
    "lostBias": ("observer", "r.concat(bias[j])", "r.concat(0)", "observer"),
    "declaration": ("observer", "l.e.j-r.e.j", "r.e.j-l.e.j", "observer"),
    "guard": ("feedback", "w.every>1&&x.parts", "w.every>1&&false&&x.parts", "observer"),
    "watch": ("feedback", "&&at<=stop", "&&at<stop", "observer"),
    "stride": ("trajectory", "repeat(p.x,laps,cache.step)", "repeat(p.x,laps-1n,cache.step)", "trajectory"),
    "expiry": ("trajectory", "cache?.key!==key", "!cache", "trajectory"),
    "sparseOrder": ("sparse", "next[k]<at", "next[k]<=at&&next[k]<=stop", "sparse"),
    "packedLane": ("sparse", "0x0f0f0f0f", "0x0f0f070f", "sparse"),
    "phase": ("sparse", "a.pulses+BigInt(w.phase)", "a.pulses", "sparse"),
}
with tempfile.TemporaryDirectory() as temp:
    path = Path(temp) / root.name
    for name in ("mosaic", "strata", "helix", "lattice", "axis", "spectrum", "residue"):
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
