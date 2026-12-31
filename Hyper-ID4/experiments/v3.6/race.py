import argparse
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import time

from collect import LABELS, VERSIONS
from freeze import verify
from predictions import (HERE,BASE,ROMS,BUDGET,EXACT,OLD,CAPS,COLD,BATCH,checks,
                         edge,requests,encoded,state,require,oracle,hash64)
from measure import schedule, rows, sample, timer, REPEATS, SAMPLES
from prepare import library, direct, get, digest
from sdk.runtime import _check


def dump(f,**data):
    print(json.dumps(data),file=f,flush=True)


def query_sequence():
    for i,name in enumerate(EXACT):
        for j,cap in enumerate(CAPS):
            versions=("E35","E36") if name in OLD else ("E36",)
            for run in range(SAMPLES+1):
                order=versions[::-1] if (i+j+run)%2 else versions
                yield name,cap,run,("control",*order)


def check_calls(key,version,path,fn,ns,pairs):
    plugin=c.CDLL(str(path))
    names=["exact_rounds","exact_cycles"]
    if version=="E36":
        names+=["stride_edge_rounds","stride_edge_cycles"]
    values=[get(plugin,name) for name in names]
    for n,(st,r,d) in zip(ns,pairs,strict=True):
        expected=(r,d,*edge(key,r,d)) if version=="E36" else (r,d)
        got=direct(fn,n)
        actual=tuple(v.value for v in values)
        require(got==st and actual==expected,(key,version,n,st,got,expected,actual))
    require(direct(fn,0)==(0,0,0,0) and all(v.value==0 for v in values),"stale debit")


def main():
    p=argparse.ArgumentParser()
    p.add_argument("work",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--cpu",type=int,required=True)
    p.add_argument("--check-only",action="store_true")
    a=p.parse_args()
    work,out=a.work.resolve(),a.output.resolve()
    os.environ["OMP_NUM_THREADS"]="1"
    os.sched_setaffinity(0,{a.cpu})
    mods=rows(out/"modules.jsonl")
    pin=verify()
    refs={r["name"]:state(r["result"]) for r in rows(out/"scalar.jsonl")}
    funcs={}
    lib=timer(work)
    for m in mods:
        name,v=m["name"],m["label"]
        path=work/(name+"-"+v)
        require(all(digest(path/k)==d for k,d in m["sha256"].items()),(name,v,"module drift"))
        if v in ("3.6","E36"):
            require(m["inputs"]["build/hyper_cpu"]==digest(BASE/"build/hyper_cpu"),"wrong executable")
        require(refs[name]==state(m["cli"])==tuple(m["audit"]["state"]),(name,v))
        funcs[name,v]=library(path/"native.so")
    require(len(funcs)==len(ROMS)*len(VERSIONS),"missing module")
    expected={}
    for name in EXACT:
        for cap in CAPS:
            ns=requests(cap)
            raw,pairs,keys=checks(name,ns)
            for v in (("E35","E36") if name in OLD else ("E36",)):
                check_calls(name,v,work/f"{name}-{v}/native.so",funcs[name,v],ns,pairs)
            ev=[edge(name,r,d) for _,r,d in pairs]
            keys.update(edge_rounds_sha=hash64([e for e,w in ev]),edge_cycles_sha=hash64([w for e,w in ev]))
            expected[name,cap]=(ns,raw,encoded((0,0,0,n) for n in ns),keys)
        print(name,"queries calibrated",flush=True)
    if a.check_only:
        return
    host=dict(cpu=a.cpu,labels=LABELS,batch=BATCH,timer="CLOCK_MONOTONIC_RAW",system=platform.platform(),
              model=next(x.split(":")[-1].strip() for x in Path("/proc/cpuinfo").read_text().splitlines()
                         if x.startswith("model name")),gcc=subprocess.check_output(["gcc","--version"],
              text=True).splitlines()[0],python=platform.python_version(),omp=1,timer_sha=digest(work/"timer.so"),
              repeats=REPEATS,samples=SAMPLES,bracket=True,commit=pin["commit"])
    with (out/"host.json").open("x") as f:
        print(json.dumps(host,indent=2),file=f)
    with (out/"native.jsonl").open("x") as f:
        for key,block,order in schedule(LABELS):
            for v in order:
                n=BUDGET[key]
                rec,raw=sample(lib,funcs[key,v],[n],a.cpu,True)
                require(raw==encoded([refs[key]]),(key,v))
                dump(f,name=key,label=v,run=block,n=n,state=raw.hex(),**rec)
            if block==REPEATS:
                print(key,"native",flush=True)
    with (out/"exact.jsonl").open("x") as f:
        for name,cap,run,order in query_sequence():
            ns,want,control,keys=expected[name,cap]
            for kind in order:
                empty=kind=="control"
                rec,raw=sample(lib,lib.control if empty else funcs[name,kind],ns,a.cpu,True)
                require(raw==(control if empty else want),(name,cap,run,kind))
                dump(f,name=name,cap=cap,run=run,kind=kind,actual=hashlib.sha256(raw).hexdigest(),**rec,**keys)
    with (out/"fallback.jsonl").open("x") as f:
        for i in range(REPEATS+1):
            for key in COLD:
                n=BUDGET[key]
                rec,raw=sample(lib,funcs[key,"E36"],[n],a.cpu,True)
                require(raw==encoded([refs[key]]) and not get(c.CDLL(str(work/f"{key}-E36/native.so")),
                        "exact_cycles").value,key)
                dump(f,name=key,run=i,n=n,state=raw.hex(),**rec)
    with (out/"cold.jsonl").open("x") as f:
        for i in range(3):
            for key in ROMS:
                n=BUDGET[key]
                for mode in (("jit","exact") if i%2==0 else ("exact","jit")):
                    flags=["--exact"] if mode=="exact" else ["--jit-only","--no-skip"]
                    cmd=[BASE/"build/hyper_cpu","--cycles",str(n),"--hex",ROMS[key],*flags]
                    ts=time.perf_counter_ns()
                    proc=subprocess.check_output(cmd,timeout=120)
                    elapsed=time.perf_counter_ns()-ts
                    row=json.loads(proc)
                    require(_check(row,n,mode)==refs[key],"cold endpoint")
                    dump(f,name=key,mode=mode,run=i,result=row,process_ns=elapsed)
            print("cold",i,flush=True)


if __name__=="__main__":
    main()
