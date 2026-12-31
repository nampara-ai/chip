import hashlib
import json
import subprocess
import tempfile
from collections import Counter
from pathlib import Path


here = Path(__file__).resolve().parent
root = here.parents[1]
freeze = json.loads((here / "FROZEN.json").read_bytes())
for path, digest in freeze["sources"].items():
    if path.startswith(("layer4/", "include/")):
        assert hashlib.sha256((root / path).read_bytes()).hexdigest() == digest
data = (here / "blind.json").read_bytes()
assert hashlib.sha256(data).hexdigest() == "d33b2e477cde5a708004dc9c5b5e2152a22118ff278d8f69d741eceeab33ac4a"
images = json.loads(data)
runs = [json.loads(line) for line in (here / "results/blind.jsonl").read_bytes().splitlines()]
assert len(images) == len(runs) == 48
counts = Counter()
plans = Counter()
columns = "head first period targets candidate bits mask min_bits target_min accepted max_clocks controllers carry cascade stride balanced direct lowered affine length inputs claimed"
with tempfile.TemporaryDirectory() as directory:
    probe = Path(directory) / "review"
    subprocess.run(["cc", "-std=c11", "-O2", str(here / "blind_review.c"), "-ldl", "-o", str(probe)], check=True)
    print("name", columns)
    for i, (image, run) in enumerate(zip(images, runs)):
        assert run["cpu"] == freeze["commit"] and run["mode"] == "release" and run["index"] == i
        assert all(run[k] == image[k] for k in ("hex", "family", "name"))
        assert bool(run["plans"]) == bool(run["debit"]) == bool(run["accelerated_calls"])
        counts[image["family"], bool(run["debit"])] += 1
        plans.update(run["plans"].values())
        if run["debit"]:
            continue
        values = subprocess.check_output([str(probe), image["hex"]], text=True).split()
        assert len(values) == len(columns.split())
        print(image["name"], *values)
        if image["name"] == "pattern_bank":
            pairs = zip(image["cells"][:16], image["masks"][:16])
            ram = sum((4 if mask & 8 else 0) << (4 * cell) for cell, mask in pairs)
            clocks = int(subprocess.check_output([str(probe), image["hex"], hex(ram)]))
            assert clocks == 256
            print("pattern_bank PC 0 witness", hex(ram), clocks)
print("family hits misses")
for name in sorted({r["family"] for r in images}):
    print(name, counts[name, True], counts[name, False])
print("plans", dict(plans))
