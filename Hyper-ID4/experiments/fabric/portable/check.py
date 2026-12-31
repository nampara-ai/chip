import json
from pathlib import Path
import random
import subprocess
import sys
import tempfile

from build import APP, BASE, render

sys.path.insert(0, str(APP))
sys.path.insert(0, str(APP.parents[2]/"reference/ID4-3G/verify"))
from id4 import CPU
from server import solve


def verify(binary):
    page = (BASE/"Split.html").read_text()
    if page != render(binary):
        raise ValueError("stale portable build")
    code = page.split("<script>\n", 1)[1].split("const $ = id", 1)[0]
    rng = random.Random(924262)
    specs = [([65535, 20865], 1, 1), ([1], 99, 0), ([4, 2], 12, 2), ([5, 2, 7, 1], 3, 13)]
    for x in (1, 15, 16, 17, 255, 256, 257, 4095, 4096, 4097, 65535):
        for cue in (0, x, x-1, min(x+1, 65535)):
            specs.append(([x], 1, cue))
    for _ in range(96):
        ds = [rng.randint(1, 330) for _ in range(rng.randint(1, 12))]
        specs.append((ds, rng.randint(1, 12), rng.randint(0, 999)))
    jobs = [dict(durations=d, rounds=r, cue=c) for d, r, c in specs]
    inputs, expected = [], []
    for op in range(256):
        for flags in range(16):
            cpu = CPU()
            cpu.pc = rng.choice([0, 255, rng.randrange(256)])
            cpu.flags = flags
            cpu.r = [rng.randrange(16) for _ in range(4)]
            cpu.ram = [rng.randrange(16) for _ in range(16)]
            inputs.append([op, cpu.pc, flags, cpu.r.copy(), cpu.ram.copy()])
            cpu.step(op)
            expected.append([op, cpu.pc, cpu.flags, cpu.r, cpu.ram])
    script = code+"""
const {cases, jobs}=JSON.parse(require("fs").readFileSync(0,"utf8"));
for(const [op,pc,flags,r,ram] of cases) {
  const p=new Processor(new Uint8Array(256));
  p.rom[pc]=op;
  p.pc=pc;
  p.flags=flags;
  p.r.set(r);
  p.ram.set(ram);
  console.log(JSON.stringify([p.step(),p.pc,p.flags,[...p.r],[...p.ram]]));
}
for(const job of jobs)console.log(JSON.stringify(makeSchedule(job)));
"""
    rows = iter(subprocess.check_output(["node", "-e", script], text=True,
                                       input=json.dumps(dict(cases=inputs, jobs=jobs))).splitlines())
    for case, result in zip(inputs, expected, strict=True):
        if json.loads(next(rows)) != result:
            raise ValueError(case)
    total = 0
    for job in jobs:
        plan = json.loads(next(rows))
        verified = solve(job, binary)
        if any(plan[key] != verified[key] for key in ("rate", "events", "routed")):
            raise ValueError(job)
        total += len(plan["events"])
    if next(rows, None) is not None:
        raise ValueError("trailing data")
    print(f"offline opcode_cases={len(inputs)} sessions={len(jobs)} alarm_rows={total} bytes={len(page.encode())}")


if __name__ == "__main__":
    if sys.argv[1] == "browser":
        from browser_test import run
        with tempfile.TemporaryDirectory() as folder:
            run((BASE/"Split.html").as_uri(), Path(folder)/"plan.csv")
    else:
        verify(str(Path(sys.argv[1]).resolve()))
