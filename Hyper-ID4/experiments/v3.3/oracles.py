from pathlib import Path
import os, sys, json, subprocess, hashlib, argparse
from concurrent.futures import ThreadPoolExecutor

def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    p = argparse.ArgumentParser()
    p.add_argument("base",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--jobs",type=int,default=2)
    a = p.parse_args()
    sys.path.insert(0,str(a.base.resolve()))
    import workloads, blind, reserve
    from benchmarks.workloads import ROMS, STATES
    from benchmarks.bench_realtime import state, check_accounting
    os.environ["OMP_NUM_THREADS"] = "1"
    images = {**workloads.ROMS, **blind.ROMS, **reserve.ROMS, **{k:v for k,v in ROMS.items() if k != 'fib'}}
    def baseline(k):
        n = 5_000_000_000 if k == "lfsr32" else 1_000_000_000
        rom = images[k]
        args = ["--hex",rom.hex(),"--cycles",str(n),"--baseline"]
        row = json.loads(subprocess.check_output([a.base/"build/hyper_cpu",*args],timeout=600))
        check_accounting(row)
        assert row["mode"]=="baseline" and row["cycles"]==row["scalar_cycles"]==n
        assert row["skipped_cycles"]==0
        if k in STATES:
            assert state(row)==STATES[k](n)
        print(k, n, state(row), flush=True)
        return dict(rom=k, hex=rom.hex(), sha256=hashlib.sha256(rom).hexdigest(), command=args, sample=row)
    with ThreadPoolExecutor(a.jobs) as pool:
        results=list(pool.map(baseline,images))
    with a.output.open("x") as f:
        json.dump(results, f, indent=2)
        f.write("\n")

if __name__ == "__main__":
    main()
