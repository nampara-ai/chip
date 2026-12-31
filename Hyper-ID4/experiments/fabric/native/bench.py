import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from emit import emit, init

HERE = Path(__file__).resolve().parent
H = HERE.parents[1] / "hierarchy"
data = json.loads((H / "bench/results.json").read_text())
roms = json.loads((HERE.parents[2] / "tests/weighted.json").read_text())
names = data["names"][:18]
tasks = data["tasks"][:18]
spec = [dict(rom=roms[name.split("/")[0]], watch=t["watches"][0]) for name, t in zip(names,tasks,strict=True)]
methods = ["direct", "register", "adaptive", "bundle", "prior"]
keys = "image round mode n wall_ns cpu_ns certified blocks native_total scalar_total certified_total builds bytes".split()
flags = "-std=c17 -O3 -march=native -Wall -Wextra -Wpedantic -Werror".split()


def count(t):
    return min(65536, (2000005+t["elapsed"])//t["elapsed"])


def require(x):
    if not x:
        raise ValueError("benchmark mismatch")


def generate(folder):
    cases = [[t[k] for k in ("initial","final","limit","elapsed","hits")]+[count(t)] for t in tasks]
    (folder/"cases.h").write_text("static const Case cases[] = "+init(cases)+";\n")
    start = time.monotonic_ns()
    emit(spec,folder/"aot.h")
    at = time.monotonic_ns()
    exe = folder/"trial"
    subprocess.run(["gcc",*flags,"-DID4_AOT","-I",folder,HERE/"compare.c",H/"runtime.c","-o",exe],check=True)
    return exe, dict(emit_ns=at-start,compile_ns=time.monotonic_ns()-at,executable_bytes=exe.stat().st_size)


def summary(rows):
    result = {}
    require(len(rows) == 30*len(tasks))
    for i,t in enumerate(tasks):
        result[names[i]] = {}
        for m,name in enumerate(methods):
            series = []
            work = [0]*3
            for j in range(6):
                row = rows[30*i+5*j+(m-i-j)%5]
                require(len(row) == len(keys) and all(type(x) is int and x >= 0 for x in row))
                idx,k,policy,n,wall,cpu,cert,blocks,nat,scalar,credit,builds,size = row
                require((idx,k,policy,n)==(i,j,m,count(t) if j else 1))
                require(min(wall,cpu) > 0 and blocks <= cert <= t["elapsed"]*n and bool(cert)==bool(blocks))
                require(builds <= 1 and (size>0)==(m!=0))
                if m in (0,1):
                    require(not (cert or builds))
                if m in (0,4):
                    require(nat+scalar+credit == 0)
                else:
                    new = [nat,scalar,credit]
                    require(all(a<=b for a,b in zip(work,new)) and credit-work[2]==cert)
                    require(sum(new)-sum(work)==n*t["elapsed"])
                    work = new
                series.append(row)
            stats = dict(calls=sum(r[3] for r in series),certified=sum(r[6] for r in series),
                         builds=series[-1][-2],bytes=series[-1][-1])
            for col,label in ((4,"wall"),(5,"cpu")):
                stats[label+"_first_ns"] = series[0][col]
                stats[label+"_total_ns"] = sum(r[col] for r in series)
                stats[label+"_warm_ns"] = statistics.median(r[col]/r[3] for r in series[1:])
            result[names[i]][name] = stats
    return result


def verify(d):
    require(d["methods"]==methods and d["columns"]==keys and d["flags"]==flags)
    require(d["summary"] == summary(d["rows"]))
    require(d["seed"] == (HERE/"SEED").read_text().strip())
    for i in (0,1,2,3,4,5,6,7,8,9,10,11,12):
        rows = [d["rows"][0].copy(),*d["rows"][1:]]
        rows[0][i] = 0 if i in (3,4,5) else 2
        try:
            summary(rows)
        except ValueError:
            continue
        raise ValueError("missed mutation")


if __name__ == "__main__":
    if len(sys.argv)==2:
        record = json.loads(Path(sys.argv[1]).read_text())
        verify(record)
        print("native trials checked",len(record["rows"]),"batches, 13 mutations")
    else:
        cpus = os.sched_getaffinity(0)
        require(len(cpus)==1)
        seed = (HERE/"SEED").read_text().strip()
        with tempfile.TemporaryDirectory() as tmp:
            exe,setup = generate(Path(tmp))
            raw = subprocess.check_output([exe,seed],text=True)
        rows = [list(map(int,line.split())) for line in raw.splitlines()]
        d = dict(seed=seed,methods=methods,columns=keys,flags=flags,rows=rows,summary=summary(rows),setup=setup,
                 cpu_id=next(iter(cpus)),gcc=subprocess.check_output(["gcc","--version"],text=True).splitlines()[0])
        verify(d)
        print(json.dumps(d))
