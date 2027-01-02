import json
from pathlib import Path
import subprocess
import shutil
import tempfile

root = Path(__file__).resolve().parents[1]
lab = root / "lab"
source = (lab / "race.js").read_text().split("\nconst rows=[];")[0]
run = """
let checked=0;
for(const group of groups){
  const {spec}=draw(group,0),p=S.compile(spec);
  for(const dt of [0,1,13,257,4096])for(const shifted of [true,false]){
    const s=change(spec,6,shifted);
    const expected=reference(spec,s,dt);
    const got=p.native(structuredClone(s),BigInt(dt));
    assert.deepEqual(got.state,expected.answer);
    assert.equal(got.work.cuts,expected.cuts);
    assert.equal(got.work.skipped,0n);
    checked++;
  }
}
console.log(checked);
"""
faults = [
    ("extra tick", "t<dt;t++", "t<=dt;t++"),
    ("lost event", "counts[j]++;", "counts[j]+=0n;"),
    ("payload coefficient", "v+=a[j]*x[j]", "v+=a[j]*x[j]+1"),
    ("late completion", "++p.age<row.delay", "++p.age<=row.delay"),
    ("forgotten offset", "origin.t+t", "t"),
    ("count twice", "cuts++;", "cuts+=2;"),
    ("wrong XOR", "p.x[digit]^=value", "p.x[digit]|=value"),
    ("unselected pulse", "(parts[w.from].pulses+BigInt(w.phase))", "parts[w.from].pulses"),
    ("forgotten phase", "marks[w.from]||++residues[j]!==w.every", "marks[w.from]||++residues[j]<w.every-1"),
    ("clock drift", "p.age=0;p.q=row.next", "p.age=1;p.q=row.next")
]


def launch(program):
    return subprocess.run(["node", "-", "check", "sensitivity", "unused"], cwd=lab,
                          input=program+run, text=True, capture_output=True, timeout=30)


def baseline():
    p = launch(source)
    if p.returncode or p.stderr or int(p.stdout) != 40:
        raise ValueError(p.stderr or p.stdout)


baseline()
for label, old, new in faults:
    if source.count(old) != 1:
        raise ValueError(label)
    trial = launch(source.replace(old, new))
    if trial.returncode != 1 or "AssertionError [ERR_ASSERTION]" not in trial.stderr:
        raise ValueError((label, trial.stderr))
baseline()
policy = [
    ("payload guard", "if(!compatible(digits,input))return;", "if(false)return;"),
    ("cap escalation", "row.attempt*2", "0"),
    ("disabled reuse", "if(reuse)row.saved=checkpoint(s,result,t);", "row.saved=checkpoint(s,result,t);"),
    ("wire offsets", "input.counts[j]+c", "c"),
    ("probe build", "if(slot)stats.probeBuilds++;", "if(slot)stats.probeBuilds+=0;"),
    ("probe escalation", "2*slot.attempt", "0"),
    ("wrong probe key", "const control=key;", 'const control="";'),
    ("probe bypass", "slot.plan.feedback(s,cap)", "feedback(s,cap)"),
    ("missed coupling", "surcharge??=pressure(nodes,wires);", "surcharge=0;"),
    ("missed instability", "const h=survival(horizon);", "const h=horizon;"),
    ("tight floor", "const noSkip=2n*row.floor>t;", "const noSkip=2n*row.floor>=t;")
]


def run_policy(path):
    return subprocess.run(["node", "tests/policy.js"], cwd=path, text=True, capture_output=True, timeout=60)


with tempfile.TemporaryDirectory() as tmp:
    copy = Path(tmp) / "spectrum"
    for directory in ["web", "tests"]:
        shutil.copytree(root / directory, copy / directory)
    for directory in ["mosaic", "strata", "helix", "lattice", "axis"]:
        (copy.parent / directory).symlink_to(root.parent / directory, target_is_directory=True)
    control = run_policy(copy)
    if control.returncode or control.stderr:
        raise ValueError(control.stderr)
    target = copy / "web/policy.js"
    original = target.read_text()
    for label, old, new in policy:
        if original.count(old) != 1:
            raise ValueError(label)
        target.write_text(original.replace(old, new))
        trial = run_policy(copy)
        if trial.returncode != 1 or "AssertionError [ERR_ASSERTION]" not in trial.stderr or "tests/policy.js:" not in trial.stderr:
            raise ValueError((label, trial.stderr[:800]))
    target.write_text(original)
    last = run_policy(copy)
    if last.returncode or last.stderr or last.stdout != control.stdout:
        raise ValueError("policy control changed")

print(json.dumps(dict(comparisons=40, faults=[v[0] for v in faults], policy=[v[0] for v in policy])))
