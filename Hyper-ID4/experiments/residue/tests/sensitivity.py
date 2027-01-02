import json
from pathlib import Path
import subprocess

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
    if p.returncode or p.stderr or int(p.stdout) != 50:
        raise ValueError(p.stderr or p.stdout)


baseline()
for label, old, new in faults:
    if source.count(old) != 1:
        raise ValueError(label)
    trial = launch(source.replace(old, new))
    if trial.returncode != 1 or "AssertionError [ERR_ASSERTION]" not in trial.stderr:
        raise ValueError((label, trial.stderr))
baseline()
print(json.dumps(dict(comparisons=50, faults=[v[0] for v in faults])))
