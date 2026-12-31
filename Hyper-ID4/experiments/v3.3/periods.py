from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse
import json
import os
import subprocess
import sys


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    p = argparse.ArgumentParser()
    p.add_argument("trial",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--jobs", type=int, default=2)
    a=p.parse_args()
    sys.path.insert(0, str(a.trial.resolve()))
    from benchmarks import lfsr
    from benchmarks.bench_realtime import state, check_accounting
    from tests.test_codegen import cpu_from
    import blind, reserve, workloads
    os.environ["OMP_NUM_THREADS"]="1"
    images = {**blind.ROMS, **workloads.ROMS, **reserve.ROMS}
    heads = {**blind.HEADS, **workloads.HEADS, **reserve.HEADS}
    totals = {**workloads.CYCLE_PERIODS, "hist32":301025902064, "timer":reserve.TICKS, "slew":269,"fork16":1839}
    lfsr.verify_period()
    def endpoint(k):
        if k == "hist32":
            return (4,0x210,3,0)
        if k == "timer":
            return (6,0x5910,3,0)
        if k in ("slew","fork16","shift8"):
            cpu = cpu_from((0,0,0,0))
            for _ in range(totals[k]+heads[k]):
                cpu.step(images[k][cpu.pc])
            return cpu.state()
        x = lfsr.advance(lfsr.PERIOD-256)
        auxiliary = {"classify32":0xfff00000000,"scan32":0xf00000000,"ripple32":0xfffffff000000000}
        ends = []
        for prior in (0,auxiliary[k]):
            ram = x | prior
            cpu = cpu_from((heads[k],0x4710,0,ram))
            for _ in range(256):
                ram, cost = workloads.transition(k,ram)
                for j in range(cost):
                    assert (cpu.pc==heads[k]) == (j==0)
                    cpu.step(images[k][cpu.pc])
                assert cpu.pc == heads[k] and cpu.state()[3] == ram
            assert ram & 0xffffffff == lfsr.SEED
            ends.append(cpu.state())
        assert ends[0] == ends[1]
        return ends[0]
    def run(k):
        want = endpoint(k)
        steps = totals[k] + heads[k]
        args=["--hex",images[k].hex(),"--cycles",str(steps),"--jit-only","--no-skip"]
        row = json.loads(subprocess.check_output([a.trial/"build/hyper_cpu", *args],timeout=1800))
        check_accounting(row)
        assert row["cycles"] == row["l4_jit_cycles"] == steps
        assert row["skipped_cycles"] == 0 and row["cache_loaded"] is False
        assert state(row) == want, (k, state(row), want)
        print("PASS",k,steps,want,flush=True)
        return dict(name=k,command=args,expected=want,result=row)
    with ThreadPoolExecutor(a.jobs) as pool:
        results=list(pool.map(run,images))
    with a.output.open("x") as f:
        json.dump(results,f,indent=2)
        f.write("\n")

if __name__ == "__main__":
    main()
