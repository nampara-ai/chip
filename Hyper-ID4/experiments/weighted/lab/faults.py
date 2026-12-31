import json
import random
import shutil
import subprocess
from collections import Counter
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

from study import HERE, barrier, encode, history, measured, mixed, reference, require, wire

RUNNER = """
"use strict";
const {compile}=require("./weighted/web/weighted.js");
const cases=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const out=[];
for(const {devices,wires,queries} of cases){
  for(const d of devices)d.publish=BigInt(d.publish);
  for(const w of wires)w.trigger=BigInt(w.trigger);
  const plan=compile(devices,wires,"weighted");
  for(const {states,rounds,limit} of queries){
    const direct=rounds!==undefined;
    const r=direct?plan.measure(states,rounds):plan.run(states,limit);
    const row={states:r.states,hits:r.hits.map(String),counts:r.counts,elapsed:r.elapsed};
    if(direct)for(const k of ["rounds","partial","cuts"])row[k]=r.work[k];
    out.push(row);
  }
}
console.log(JSON.stringify(out));
"""


CHANGES = [
    ("memory-read", "single", "read[i]|=op.reads&~write[i];", "read[i]|=(op.reads&31)&~write[i];"),
    ("state-patch", "single", "for(const item of r.put)c.v", "for(const item of r.put)if(item>>4)c.v"),
    ("pc-patch", "single", "c.pc[i]+=r.delta[i]", "c.pc[i]+=r.delta[i]+1"),
    ("wire-patch", "single", "c.counts[i]+=r.counts[i]", "c.counts[i]+=0"),
    ("composed-cost", "double", "clocks:a.clocks+b.clocks,", "clocks:a.clocks+b.clocks+1,"),
    ("composed-counts", "double", "v+b.counts[i]", "b.counts[i]"),
    ("period-clock", "repeat", "cost=time-anchor.clock,", "cost=time-anchor.clock+1,"),
    ("period-counts", "repeat", "(c.counts[j]-anchor.counts[j])*copies", "0"),
    ("publication", "public", "hits[i]&=units[i].publish", "hits[i]&=units[i].publish&((1n<<63n)-1n)"),
    ("assignment-order", "effect", "a.op-b.op||a.k-b.k", "a.op-b.op||b.k-a.k"),
    ("cut", "barrier", "work.cuts=Number(cost===block)", "work.cuts=0"),
]


def suites(seed):
    rng = random.Random(int(seed, 16))
    groups = {}

    def case(name, devices, wires, queries):
        jobs, expected = groups.setdefault(name, ([], []))
        jobs.append(dict(devices=devices, wires=wires, queries=queries))
        for q in queries:
            if "rounds" in q:
                answer = measured(devices, wires, q["states"], q["rounds"], Counter())
            else:
                answer = reference(devices, wires, q["states"], q["limit"], Counter())
            expected.append(answer)

    device, wires, state, _, boundary, _ = history(rng, 0)
    state["regs"] = boundary(1)[0]["regs"] ^ 1
    changed = deepcopy(state)
    changed["ram"] = [x ^ 1 for x in changed["ram"]]
    case("single", [device], wires, [dict(states=[q], rounds=1) for q in (state, state, changed)])
    case("double", [device], wires, [dict(states=[state], rounds=2)] * 2)
    alternating = dict(rom=[96, 210, 0, 192, 252], publish="0", watches=[dict(op=[255, 192])])
    mirror = wire(0, 0, 1, 1, "set", "reg", 0, 1, 0)
    origin = dict(pc=0, regs=0, flags=1, ram=[0] * 16)
    case("repeat", [alternating], [mirror], [dict(states=[origin], limit=8192)])
    require(groups["repeat"][1][0]["counts"] == [2*(8192//9)])
    for i in range(8):
        for kind in ("effect", "public"):
            d, w, s = mixed(rng, i, kind)
            case(kind, d, w, [dict(states=s, limit=n) for n in (3, 17, 193)])
        d, w, s = barrier(rng, i)
        case("barrier", d, w, [dict(states=s, rounds=1)])
    return groups


def evaluate(folder, source, suite):
    (folder / "weighted/web/weighted.js").write_text(source)
    jobs, truth = suite
    output = subprocess.check_output(["node", "-e", RUNNER], cwd=folder, input=encode(jobs), timeout=45)
    rows = json.loads(output)
    failures = []
    for i, (actual, expected) in enumerate(zip(rows, truth, strict=True)):
        require(set(expected) == set(actual))
        fields = [k for k in expected if actual[k] != expected[k]]
        if fields:
            failures.append((i, *fields))
    return failures


def run(seed):
    groups = suites(seed)
    clean = (HERE.parent / "web/weighted.js").read_text()
    with TemporaryDirectory() as tmp:
        parent = Path(tmp)
        (parent / "weighted/web").mkdir(parents=True)
        for rel in ("dispatch/web/compiler.js", "projection/web/projection.js", "weighted/web/costs.js"):
            (parent / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(HERE.parents[1] / rel, parent / rel)
        for key, suite in groups.items():
            require(not evaluate(parent, clean, suite), key)
        print("original matches", sum(len(x) for _, x in groups.values()))
        for name, group, before, after in CHANGES:
            require(clean.count(before) == 1, name, before)
            wrong = evaluate(parent, clean.replace(before, after), groups[group])
            require(wrong, name)
            print(name, group, len(wrong), "first", *wrong[0])


if __name__ == "__main__":
    run((HERE / "SEED").read_text().strip())
