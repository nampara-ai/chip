import argparse
import ctypes as c
from hashlib import sha256
import json
import os
from pathlib import Path
import random
import sys
from tempfile import TemporaryDirectory


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    p = argparse.ArgumentParser()
    p.add_argument("trial", type=Path)
    p.add_argument("expected", type=Path)
    p.add_argument("output", type=Path)
    a = p.parse_args()
    os.environ["OMP_NUM_THREADS"] = "1"
    sys.path.insert(0, str(a.trial.resolve()))
    import workloads, blind, reserve
    from tests.test_codegen import capture, State, cpu_from
    from benchmarks.bench_realtime import state
    images = {**workloads.ROMS, **blind.ROMS, **reserve.ROMS}
    heads = {**workloads.HEADS, **blind.HEADS, **reserve.HEADS}
    base = {d["rom"]:d for d in json.loads(a.expected.read_text())}
    results = {}
    for name, data in images.items():
        with TemporaryDirectory() as tmp:
            dest = Path(tmp)/name
            raw, counted = capture(dest, data)
            source = (dest/"emitted.c").read_text()
            vars_ = ("id4_rounds","id4_region_cycles","id4_plain","id4_dynamic_rounds","id4_dynamic_cycles")
            fields = [c.c_uint64.in_dll(counted.lib,k) if k in source else None for k in vars_]
            def run(s, n, mode):
                trial = State(s[3],s[1],s[0],s[2])
                if mode is counted:
                    for f in fields:
                        if f is not None:
                            f.value = 0
                mode.fn(c.byref(trial), n)
                out = trial.pc,trial.regs,trial.flags,trial.ram
                if mode is raw:
                    return out, ()
                seen = tuple(f.value if f is not None else 0 for f in fields)
                assert seen[1] + seen[2] + seen[4] == n, (name,n,seen)
                assert seen[3] <= seen[4] and seen[0] <= seen[1]
                return out,seen
            rng = random.Random(0x33d173)
            code = data.ljust(256, b"\0")
            cpu = cpu_from((0,0,0,0))
            starts = []
            for _ in range(128):
                while cpu.pc != heads[name]:
                    cpu.step(code[cpu.pc])
                starts.append(cpu.state())
                cpu.step(code[cpu.pc])
            for i in range(128):
                pc = heads[name] if i < 96 else rng.randrange(256)
                regs = starts[i][1] if i<64 else rng.randrange(65536)
                starts.append((pc,regs,i&15,rng.getrandbits(64)))
            tests = split = 0
            hits = set()
            for i,start in enumerate(starts):
                ref = cpu_from(start)
                for n in range(289):
                    if n:
                        ref.step(code[ref.pc])
                    want = ref.state()
                    for mod in (raw,counted):
                        actual,counts = run(start,n,mod)
                        assert actual == want,(name,start,n,want,actual)
                        tests += 1
                        if counts and counts[3] and start[0]==heads[name]:
                            hits.add(counts[3])
                        if n in (31,32,33,69,88,124,255,256,288):
                            cut = rng.randint(0,n)
                            half,_ = run(start,cut,mod)
                            assert run(half,n-cut,mod)[0] == want
                            split += 1
            d = base[name]
            assert bytes.fromhex(d["hex"]) == data
            end = state(d["sample"])
            n = d["sample"]["cycles"]
            for mod in (raw,counted):
                got,counts = run((0,0,0,0),n,mod)
                assert got == end,(name,got,end)
            if fields[-1] is not None:
                assert hits and counts[-1] > 0
            results[name] = dict(starts=len(starts), short_comparisons=tests, split_comparisons=split,
                                 digest=sha256(source.encode()).hexdigest(), cycles=n, expected=end,
                                 counts=dict(zip(vars_,counts)), entries=[x.strip() for x in source.splitlines()
                                                                       if x.startswith("  if (cycles >=")])
            print("PASS",name,tests,split,n,counts,flush=True)
    with a.output.open("x") as fp:
        json.dump(results,fp,indent=2)
        fp.write("\n")


if __name__=="__main__":
    main()
