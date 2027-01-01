import json
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
changes = [
    ("machine", "machine", "c[i]&=15", "c[i]&=7", "matrix reduction"),
    ("machine", "machine", "matrix(r.b),matrix(r.a)", "matrix(r.a),matrix(r.b)", "product order"),
    ("machine", "machine", "c.offsets[Number(i%c.hits)]", "1+c.offsets[Number(i%c.hits)]", "pulse tick"),
    ("rates", "rates", "h:h+d*phase", "h:h+phase", "divided phase"),
    ("rates", "rates", "if((a.h-b.h)%g)", "if(false)", "disjoint ordinals"),
    ("rates", "rates", "d?k*d-h:null", "d?k*d+h:null", "ordinal lookup"),
    ("proofs", "check", "ensure(t[u[k]]===u[t[k]]", "ensure(true", "peer condition"),
    ("proofs", "check", "ensure(moved===(i===d?t[before]:before)", "ensure(true", "row condition"),
    ("proofs", "schedule", "rank(w,parts[a].pulses)-rank(w,initial[a])", "rank(w,parts[a].pulses)-rank(w,initial[a])+1n", "private count"),
    ("cycle", "cycle", "z.calls+=c.calls*copies", "z.calls+=c.calls", "guest charges"),
    ("cycle", "cycle", "part.pulses+=e.pulses*copies", "part.pulses+=e.pulses", "pulse totals"),
    ("cycle", "cycle", "x:part.x},copies", "x:part.x},copies+1n", "affine exponent"),
    ("cycle", "cycle", "if(tested.hit){", "if(false){", "silent lap"),
    ("system", "product", "stop=result.state.t", "stop=end", "watch propagation"),
    ("system", "product", "node:watch.node", "node:watch.node+1", "watch source"),
    ("system", "history", "while(e.change&&!indices.has(e.change.target))", "while(e.change)", "local relevance"),
    ("horizon", "horizon", "if(t>span)continue", "if(t>=span)continue", "deadline equality"),
    ("horizon", "horizon", "turn=(i+1)%s.q.length", "turn=i%s.q.length", "post-service cursor")
]


def execute(base, test):
    return subprocess.run(["node", "tests/" + test + ".js", "development", "16"], cwd=base,
                          capture_output=True, text=True, timeout=60)


results = []
with tempfile.TemporaryDirectory() as temp:
    base = Path(temp) / "mosaic"
    for link in ("foundry", "cadence", "dispatch", "chronicle", "continuity", "confluence"):
        (Path(temp) / link).symlink_to(root.parent / link, target_is_directory=True)
    for name in ("web", "tests", "app"):
        shutil.copytree(root / name, base / name)
    for test in sorted({x[0] for x in changes}):
        execute(base, test).check_returncode()
    for test, module, original, change, label in changes:
        file = base / "web" / (module + ".js")
        src = file.read_text()
        if src.count(original) != 1:
            raise ValueError(label)
        file.write_text(src.replace(original, change))
        result = execute(base, test)
        file.write_text(src)
        if label == "watch propagation" and result.returncode and "RangeError: unsettled component" in result.stderr:
            results.append([test, module, label, "internal guard"])
            continue
        if result.returncode == 0 or "AssertionError" not in result.stderr:
            raise ValueError((label, result.stderr[:400]))
        results.append([test, module, label, "assertion"])
print(json.dumps(results, separators=(",", ":")))
