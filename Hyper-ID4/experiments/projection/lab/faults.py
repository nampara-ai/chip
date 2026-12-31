from pathlib import Path
from tempfile import TemporaryDirectory
import json
import shutil
import subprocess
from collections import Counter
from draw import HERE, draw, encode, require, wire, reference, arm


runner = """
"use strict";
const {compile}=require("./projection/web/projection.js");
const cases=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const answers=[];
for(const {devices,wires,queries} of cases){
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const plan=compile(devices,wires,"project");
  for(const {states,limit} of queries){
    const r=plan.run(states,limit);
    answers.push({states:r.states,counts:r.counts,hits:r.hits.map(String),elapsed:r.elapsed});
  }
}
console.log(JSON.stringify(answers));
"""


faults = [
    ("tail", '"n-"+history:', '"n-"+(history-1):', "history"),
    ("replication", '")*reps;"', '")*(reps+1);"', "history"),
    ("carry", "shr(r,3),2", "shr(r,4),2", "history"),
    ("publication", "if(w.visible)seen=or(seen,hit)", "if(w.visible)seen=0", "public"),
    ("priority", "a.order-b.order||a.k-b.k", "a.order-b.order||b.k-a.k", "joins"),
    ("PC-dependence", "if(!absolute&&!d.watches.some(w=>w.pc&&w.pc[0]))", "if(true)", "absolute"),
    ("branch", "c=eq(and(x[4],mask),mask)", "c=eq(and(x[4],mask),0)", "joins"),
    ("watch-flags", "w.flags[1]&w.flags[0]", "(w.flags[1]^1)&w.flags[0]", "joins"),
    ("PC-phase", '(t&255)*"+stride+', '(t&255)*"+(stride+1)+', "history"),
    ("omit-flags", "if(w.flags)fields.push", "if(false)fields.push", "isolated"),
    ("multi-trigger", "fire[a.k]=or(fire[a.k],hit)", "fire[a.k]=sum(fire[a.k],hit)", "joins")
]


def collect(seed):
    result = {}
    for board_index, (kind, spec, answers) in enumerate(draw(seed)[0]):
        if kind not in {f[-1] for f in faults}:
            continue
        jobs, expected = result.setdefault(kind, ([], []))
        indices = (5, 6) if kind == "history" else (8, 10)
        jobs.append(dict(spec, queries=[spec["queries"][i] for i in indices]))
        expected.extend((board_index, i, answers[i]) for i in indices)
    devices = [dict(rom=[176, 0, 0, 0] * 64, watches=[dict(op=[255, 176], flags=[1, 0])], publish="0")]
    wires = [wire(0, 0, 1, 1, "add", "reg", 0, 1, 1)]
    cases, checks = [], []
    for v in (0, 1):
        start = [dict(pc=0, regs=0, flags=1, ram=[v] + [0] * 15)]
        cases.append(arm(start, 8192))
        expected = reference(devices, wires, start, 8192, Counter())
        require(expected["counts"] == [2048 * v])
        checks.append(("flags", v, expected))
    result["isolated"] = ([dict(devices=devices, wires=wires, queries=cases)], checks)
    return result


def compare(folder, compiler, suite):
    (folder / "projection/web/projection.js").write_text(compiler)
    jobs, expected = suite
    obtained = json.loads(subprocess.check_output(["node", "-e", runner], cwd=folder,
                                                  input=encode(jobs), timeout=90))
    require(len(obtained) == len(expected))
    for (board, query, truth), actual in zip(expected, obtained, strict=True):
        require(set(actual) == set(truth))
        for key in ("elapsed", "states", "hits", "counts"):
            if truth[key] != actual[key]:
                return (board, query, key)
    return None


def run(seed):
    suites = collect(seed)
    clean = (HERE.parent / "web/projection.js").read_text()
    with TemporaryDirectory() as root:
        path = Path(root)
        for sub in ("dispatch", "projection"):
            (path / sub / "web").mkdir(parents=True)
        shutil.copyfile(HERE.parents[1] / "dispatch/web/compiler.js", path / "dispatch/web/compiler.js")
        for kind, suite in suites.items():
            require(compare(path, clean, suite) is None, kind)
        print("original", sum(len(rows) for _, rows in suites.values()))
        for name, old, change, kind in faults:
            require(clean.count(old) == 1, name, old)
            conflict = compare(path, clean.replace(old, change), suites[kind])
            require(conflict is not None, name)
            print(name, kind, *conflict)


if __name__ == "__main__":
    run((HERE / "SEED").read_text().strip())
