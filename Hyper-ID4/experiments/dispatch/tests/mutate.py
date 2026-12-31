import json
import random
import shutil
import subprocess
import sys
from collections import Counter
from itertools import islice
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "lab"))
from campaign import draw, mixed, require, encode, validate

rng = random.Random(int((root / "lab/SEED").read_text(), 16))
fixtures = list(islice(draw(rng, Counter()), 36)) + list(mixed(rng, Counter()))
info, expected = zip(*fixtures)
for spec in info:
    spec["modes"] = ["dense", "sparse"]
payload = encode(info)
original = (root / "web/compiler.js").read_text()
faults = [
    ("carry", "(value>>>3)&2", "(value>>>4)&2"),
    ("wrap", ":(pc+1)&255", ":(pc+1)%255"),
    ("watch63", "bit:1n<<BigInt(i)", "bit:1n<<BigInt(i%63)"),
    ("private", "if(raw)deliver", "if(false)deliver"),
    ("priority", "a.id-b.id", "b.id-a.id"),
    ("payload", "x*w.scale+w.bias", "x*w.scale-w.bias"),
    ("count", "counts[w.id]++;", "counts[w.id]+=2;"),
    ("cut", "t===cap||expose", "t===cap"),
    ("replicas", "before[k])*reps", "before[k])*(reps+1)"),
    ("rollback", "counts[w.id]=base[w.id]", "counts[w.id]+=0"),
]


def test(folder, source):
    (folder / "web/compiler.js").write_text(source)
    out = subprocess.check_output(["node", folder / "lab/run.js"], input=payload, timeout=60)
    samples = 0
    for i, (runs, wants) in enumerate(zip(json.loads(out), expected, strict=True)):
        require(set(runs) == {"dense", "sparse"})
        for policy, results in runs.items():
            for j, (actual, want) in enumerate(zip(results, wants, strict=True)):
                samples += 1
                try:
                    validate(actual, want, policy)
                except ValueError:
                    for key in ("elapsed", "states", "hits", "counts"):
                        if actual[key] != want[key]:
                            return (i, policy, j, key)
                    raise
    return samples


with TemporaryDirectory() as td:
    path = Path(td)
    (path / "web").mkdir()
    (path / "lab").mkdir()
    shutil.copyfile(root / "lab/run.js", path / "lab/run.js")
    healthy = test(path, original)
    require(type(healthy) is int and healthy > 0, healthy)
    print("clean", healthy)
    for name, old, new in faults:
        require(original.count(old) == 1, name)
        verdict = test(path, original.replace(old, new))
        require(type(verdict) is tuple, name, verdict)
        print(name, *verdict)
