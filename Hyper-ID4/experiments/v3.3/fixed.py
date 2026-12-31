import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from statistics import median
import subprocess
import sys
from tempfile import TemporaryDirectory

import paired


COUNT = 50_000_000_000


def capture(tree, dest):
    env = dict(os.environ, PYTHONPATH=str(tree.resolve()))
    src = """from pathlib import Path
from tests.test_codegen import capture
from benchmarks.lfsr import ROM
import sys
capture(Path(sys.argv[1]),ROM)
"""
    subprocess.run([sys.executable,"-B","-c",src,str(dest)],check=True,env=env)
    subprocess.run(["objcopy","--dump-section",".text=text.bin","native.so","copy.so"],cwd=dest,check=True)
    return {k:sha256((dest/k).read_bytes()).hexdigest() for k in ("emitted.c","native.so","text.bin")}


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions")
    p = argparse.ArgumentParser()
    p.add_argument("base",type=Path)
    p.add_argument("trial",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--cpu",type=int,required=True)
    a=p.parse_args()
    sys.path.insert(0,str(a.base.resolve()))
    from benchmarks.lfsr import ROM, state
    os.environ["OMP_NUM_THREADS"] = "1"
    os.sched_setaffinity(0,{a.cpu})
    trees = dict(zip(paired.BUILDS,(a.base.resolve(),a.trial.resolve())))
    with TemporaryDirectory() as tmp:
        hashes = {k:capture(t,Path(tmp)/k) for k,t in trees.items()}
    print(hashes,flush=True)
    expected = state(COUNT)
    args = ["--hex",ROM.hex(),"--cycles",str(COUNT),"--jit-only","--no-skip","--repeat","6"]
    records = []
    rates = {k:[] for k in trees}
    for sweep in range(1,5):
        for k in (paired.BUILDS if sweep%2 else paired.BUILDS[::-1]):
            result = subprocess.check_output([trees[k]/"build/hyper_cpu",*args],text=True,timeout=600)
            rows = list(map(json.loads,result.splitlines()))
            assert len(rows) == 6
            for i,s in enumerate(rows):
                assert s["mode"]=="jit_native" and s["run"]==i+1
                assert s["cycles"]==COUNT==s["l4_jit_cycles"] and paired.state(s)==expected
                assert s["scalar_cycles"]==s["spec_committed"]==0
                assert all(s[key]==0 for key in paired.SILENT) and not s["cache_loaded"]
                assert (s["compile_s"]>0)==(i==0)
                assert s["wall_s"]>0 and abs(s["eff_ghz"]-COUNT/s["wall_s"]/1e9)<0.0001
                if i:
                    rates[k].append(COUNT/s["wall_s"]/1e9)
            records.append(dict(sweep=sweep,build=k,samples=rows))
            print(sweep,k,median(rates[k][-5:]),flush=True)
    warm = {k:median(v) for k,v in rates.items()}
    print("Warm medians",warm)
    with a.output.open("x") as f:
        json.dump(dict(cpu=a.cpu,hashes=hashes,args=args,expected=expected,warm=warm,records=records),f,indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
