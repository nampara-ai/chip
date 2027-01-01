import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
variants = [
    ("anchor", "policy", "4n*BigInt(width)", "3n*BigInt(width)", "understate transient"),
    ("anchor", "policy", 'ensure(equal(c,g.proof()),', 'ensure(true,', "accept forged anchor"),
    ("clocks", "receivers", "d/gcd(d,src.pulses)", "d", "omit residue reduction"),
    ("clocks", "receivers", "k=d-v%d", "k=d", "lose starting residue"),
    ("clocks", "receivers", "x.j-y.j", "y.j-x.j", "reverse deliveries"),
    ("clocks", "receivers", "tape[m].t<=t", "tape[m].t<t", "omit boundary"),
    ("gaps", "receivers", "return b.map(r=>", "return a.map(r=>", "bad matrix left factor"),
    ("gaps", "receivers", "if(k&1n)", "if(!(k&1n))", "complement exponent"),
    ("feedback", "receivers", "ensure(equal(claim,proof),", "ensure(true,", "accept forged feedback"),
    ("feedback", "receivers", "stop=at;hit=", "stop=at+1n;hit=", "late watch"),
    ("feedback", "receivers", "p.rounds+=v.rounds", "p.rounds+=v.rounds+1n", "wrong row total"),
    ("split", "split", "power(sub(z,trail[lead]),u)", "power(sub(z,trail[lead]),u+1n)", "suffix shift"),
    ("split", "split", "if(n<a)return trail[Number(n)]", "if(n<a)return trail[0]", "wrong preperiod"),
    ("split", "split", "t.table[Math.floor(key/shift)]", "t.table[key%4]", "wrong observation"),
    ("split", "split", "settle:4*d", "settle:3*d", "rank bound"),
    ("split", "split", "if(observable(t.row,low))", "if(false)", "omit rank admission"),
    ("policy", "policy", "if(steps<=row.failed)return;", "", "repeat refusal"),
    ("policy", "policy", "if(profiles.size===capacity)", "if(profiles.size>capacity)", "profile cap"),
    ("policy", "policy", "if(!compatible(digits,input))return;", "", "ignore upper digit"),
    ("policy", "policy", "input.counts[j]+c", "c", "lose wire offsets"),
    ("policy", "policy", "if(w==null&&row.saved", "if(row.saved", "watch crosses cache"),
    ("policy", "policy", "const phases=effort", "const phases=0", "discard dispersion")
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
    if m and m[1] in ("missing delivery", "arrival"):
        return m[1]
    return None


report = []
missed = []
with tempfile.TemporaryDirectory() as d:
    base = Path(d) / "experiments" / "lattice"
    for part in ("web", "tests"):
        shutil.copytree(root / part, base / part)
    for part in ("mosaic", "strata", "helix"):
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
