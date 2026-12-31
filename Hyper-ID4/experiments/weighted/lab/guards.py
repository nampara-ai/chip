import json
import subprocess
from itertools import product

from study import HERE, alu, encode, require
from id4 import CPU, pack

RUNNER = """
"use strict";
const assert=require("node:assert/strict");
const {compile}=require("../web/weighted.js");
const cases=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const out=[];
let reused=0,built=0;
for(const [op,rows] of cases){
  const device={rom:Array(256).fill(op),watches:[],publish:0n};
  const plan=compile([device],[],"weighted");
  for(const [j,[pc,regs,flags,...ram]] of rows.entries()){
    const call=j%2?plan.measure:plan.run;
    const q=call([{pc,regs,flags,ram}],1);
    const w=q.work;
    assert.ok(w.mode==="weighted"&&w.rounds===1&&w.partial===0&&w.cuts===0);
    assert.ok(q.elapsed===1&&q.hits.length===1&&q.hits[0]===0n&&q.counts.length===0);
    if(j%2)assert.equal(w.reuses,1);
    reused+=w.reuses;
    built+=w.builds;
    const s=q.states[0];
    out.push([s.pc,s.regs,s.flags,...s.ram]);
  }
}
process.stdout.write(JSON.stringify({out,reused,built}));
"""


def domain(op):
    k, x = divmod(op, 16)
    a, b = divmod(x, 4)
    if k in (1, 2):
        return {a, b}
    if k in (3, 4, 5):
        return {a, b, 4}
    if k in (6, 7, 8):
        return {a, 4}
    if k == 10:
        return {b}
    if k == 11:
        return {x+5, 4}
    if k == 12:
        return {0}
    if k in (13, 14):
        return {4}
    return set()


def row(pc, v):
    return [pc, pack(v[:4]), *v[4:]]


def evaluate(op, pc, v):
    cpu = CPU()
    cpu.pc, cpu.r, cpu.flags, cpu.ram = pc, v[:4], v[4], v[5:]
    cpu.step(op)
    k, x = divmod(op, 16)
    if 1 <= k <= 8:
        a, b = divmod(x, 4)
        require((cpu.r[a], cpu.flags) == alu(v[a], v[b], k, v[4]))
    return cpu.pc, [*cpu.r, cpu.flags, *cpu.ram]


def probes(op):
    inputs, expected = [], []
    used = sorted(domain(op))
    for vals in product(range(16), repeat=len(used)):
        base = [(j+op) % 16 for j in range(21)]
        for j, value in zip(used, vals, strict=True):
            base[j] = value
        _, initial = evaluate(op, 255, base)
        for j in used:
            initial[j] = base[j]
        changed = [z if j in used else 15-z for j, z in enumerate(initial)]
        for pc, v in ((255, initial), (0, changed)):
            inputs.append(row(pc, v))
            expected.append(row(*evaluate(op, pc, v)))
    return inputs, expected


def sweep():
    total, warm, cold = 0, 0, 0
    for k in range(16):
        cases, expected = [], []
        for op in range(k*16, (k+1)*16):
            asks, wants = probes(op)
            cases.append((op, asks))
            expected.extend(wants)
        raw = subprocess.check_output(["node", "-e", RUNNER], cwd=HERE, input=encode(cases), timeout=120)
        result = json.loads(raw)
        for j, (got, want) in enumerate(zip(result["out"], expected, strict=True)):
            require(got == want, k, j, got, want)
        total += len(expected)
        warm += result["reused"]
        cold += result["built"]
        print("opcodes", f"{k:x}0-{k:x}f", "paired inputs", len(expected)//2)
    require(total == warm+cold and warm >= total//2 and cold >= 256)
    print("states", total, "built", cold, "reused", warm)


if __name__ == "__main__":
    sweep()
