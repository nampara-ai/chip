import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
variants = [
    ("anchor", "anchor", "4n*BigInt(width)", "3n*BigInt(width)", "understate transient"),
    ("anchor", "anchor", "originalLead<bound?originalLead:bound", "originalLead", "ignore tighter anchor"),
    ("anchor", "anchor", "++phase[j]!==w.every", "++phase[j]===w.every", "invert selector"),
    ("anchor", "anchor", 'ensure(equal(c,g.proof()),', 'ensure(true,', "accept forged anchor"),
    ("clock", "fiber", "phase[j]=(phase[j]+1)%w.every", "phase[j]=(phase[j]+2)%w.every", "double phase increment"),
    ("feedback", "fiber", "laps*rounds;", "(laps+1n)*rounds;", "extra lap charges"),
    ("feedback", "fiber", "laps*pulses;", "laps*0n;", "lose pulse increments"),
    ("feedback", "fiber", "if(claim!==undefined)ensure(equal(proof,claim),", "if(claim!==undefined)ensure(true,", "accept forged feedback"),
    ("feedback", "selector", "stop=at;hit=", "stop=at+1n;hit=", "late watched stop"),
    ("fiber", "fiber", "threshold+(n-threshold)%order", "threshold+(n-threshold+1n)%order", "wrong reduced exponent"),
    ("fiber", "fiber", "c=difference(y,power(coord,P))", "c=difference(y,coord)", "drop linear correction"),
    ("fiber", "fiber", "const delta=difference(x,points[0])", "const delta=difference(x,x)", "discard upper digits"),
    ("fiber", "fiber", "settle:lead+2*w*span", "settle:0", "zero lifted transient"),
    ("policy", "selector", "if(steps<=row.failed)return;", "", "retry declined proof"),
    ("policy", "selector", "return row.law.advance(s,t,w)", "return row.law.advance(s,t)", "forget cached watch"),
    ("policy", "selector", "if(profiles.size===capacity)", "if(profiles.size>capacity)", "exceed profile capacity")
]


def run(base, suite):
    return subprocess.run(["node", "tests/" + suite + ".js"], cwd=base, capture_output=True,
                          text=True, timeout=60)


def control(base):
    result = {}
    for suite in sorted({v[1] for v in variants}):
        p = run(base, suite)
        if p.returncode or p.stderr:
            raise ValueError((suite, p.stderr[:1200]))
        result[suite] = json.loads(p.stdout)
    return result


def reason(p, suite):
    if p.returncode != 1 or "tests/" + suite + ".js:" not in p.stderr:
        return None
    if re.search(r"^AssertionError \[ERR_ASSERTION\]", p.stderr, re.M):
        return "test assertion"
    m = re.search(r"^RangeError: (.+)$", p.stderr, re.M)
    if m and m[1] in ("wire order", "extraneous wire", "anchor: bad control",
                      "anchor: bad residue", "anchor: control deadline mismatch",
                      "anchor: missing control recurrence", "anchor: failed return"):
        return m[1]
    return None


report = []
missed = []
with tempfile.TemporaryDirectory() as d:
    base = Path(d) / "experiments" / "helix"
    for part in ("web", "tests"):
        shutil.copytree(root / part, base / part)
    for part in ("mosaic", "strata"):
        (base.parent / part).symlink_to(root.parent / part, target_is_directory=True)
    baseline = control(base)
    for module, suite, old, new, name in variants:
        path = base / "web" / (module + ".js")
        source = path.read_text()
        if source.count(old) != 1 or old == new:
            raise ValueError(("mutation location", name))
        try:
            path.write_text(source.replace(old, new))
            trial = run(base, suite)
        finally:
            path.write_text(source)
        detection = reason(trial, suite)
        if not detection:
            missed.append([name, trial.returncode, trial.stderr[:500]])
        else:
            report.append([module, name, suite, detection])
    if control(base) != baseline:
        raise ValueError("changed baseline")
if missed:
    raise ValueError(missed)
print(json.dumps({"controls": baseline, "caught": len(report), "results": report}, separators=(",", ":")))
