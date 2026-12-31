import argparse
import ctypes as c
import gzip
import json
import os
from pathlib import Path
import platform
import subprocess
import time

from race_cases import (Cases,HERE,BASE,LABELS,COLD,VARIANTS,ROMS,BUDGET,CAPS,BATCH,REPEATS,
                        SAMPLES,PASSES,FRESH,SMALL,CALL,STREAM,STREAM_BYTES,require,digest,dig,rows,
                        pin,verify,library,get,direct,encoded,timer,sample,meta,exact_order,
                        schedule,fixed_order,cold_order)


def save(f,**data):
    print(json.dumps(data,separators=(",",":")),file=f)


def writes(folder,key):
    return gzip.open(folder/(key+".jsonl.gz"),"xt",compresslevel=4)


def rss():
    return int(next(s.split()[1] for s in Path("/proc/self/smaps_rollup").read_text().splitlines()
                    if s.startswith("Rss:")))*1024


def prepare(work,records):
    functions={}
    for (k,v),r in records.items():
        folder=work/(k+"-"+v)
        require(all(digest(folder/part)==h for part,h in r["sha256"].items()),(k,v,"capture changed"))
        functions[k,v]=Module(folder/"native.so",k,v)
    return functions


class Module:
    def __init__(self,obj,k,v):
        self.stream=meta(k,v)
        self.fn=library(obj)
        lib=c.CDLL(str(obj))
        self.counters=[]
        self.memory=[]
        self.audit=[]
        if v.startswith("E"):
            for key in CALL[:4]:
                self.counters.append(get(lib,("stride_" if key.startswith("edge") else "")+key))
            if self.stream:
                self.counters.extend(get(lib,key) for key in STREAM[2:])
                self.memory=[get(lib,key) for key in STREAM[:2]]
        if obj.name=="audit.so":
            self.audit=[get(lib,x) for x in ("plain","region_cycles","dynamic_cycles")]

    def observe(self):
        data=tuple(x.value for x in self.counters)
        return data+(0,)*(len(CALL)-len(data))

    def memory_read(self):
        return tuple(x.value for x in self.memory) or (0,0)

    def check(self,n,state,charge):
        for x in self.audit:
            x.value=0
        actual=direct(self.fn,n)
        counts=self.observe()
        require(actual==state and counts==charge,(n,"calibration",actual,state,counts,charge))
        if self.audit:
            require(n==sum(x.value for x in self.audit)+counts[1],"instrumented total")


def checked(lib,cpu,m,ns,raw,debit=None):
    start=time.thread_time_ns()
    record,actual=sample(lib,m.fn if m else lib.control,ns,cpu,True)
    duration=time.thread_time_ns()-start
    require(raw==actual,"timed endpoint buffer")
    if debit is not None:
        got=m.observe()
        require(got==debit,("timed last debit",got,debit))
        record["last"]=got
    return dict(**record,thread_ns=duration)


def initialize(lib,cpu,modules,f,cases):
    for k in COLD:
        mod=modules[k,"E37"]
        require(mod.memory_read()==(0,0),"stream index present before first call")
        for n,ready in ((SMALL,False),(BUDGET[k],True)):
            st,acc=cases.expected(k,n,ready)
            raw=encoded([st])
            before=rss()
            record=checked(lib,cpu,mod,[n],raw,acc)
            after=rss()
            size,build=mod.memory_read()
            require((size==STREAM_BYTES and build>0) if ready else (size,build)==(0,0),"lazy index accounting")
            save(f,name=k,n=n,state=raw.hex(),before_bytes=before,after_bytes=after,
                 index_bytes=size,build_ns=build,**record)
            print(k,n,"index",size,build,"ns",flush=True)


def calibrate(work,modules,f,cases):
    for k in ROMS:
        for v in (("E37",) if k in COLD else ("E36","E37")):
            released=modules[k,v]
            audited=Module(work/(k+"-"+v)/"audit.so",k,v)
            original=released.memory_read()
            if meta(k,v):
                audited.check(BUDGET[k],*cases.expected(k,BUDGET[k]))
            guard=audited.memory_read()
            for cap in CAPS:
                ns,entries,_,_,metadata=cases.batch(k,cap)
                for n,(state,account) in zip(ns,entries,strict=True):
                    released.check(n,state,account)
                    audited.check(n,state,account)
                for m in (released,audited):
                    m.check(0,(0,0,0,0),(0,)*len(CALL))
                require(original==released.memory_read() and guard==audited.memory_read(),"index changed")
                save(f,label=v,**metadata)
        print(k,"all query inputs verified",flush=True)


def warm(lib,cpu,modules,out,cases):
    native={k:encoded([cases.expected(k,BUDGET[k])[0]]) for k in ROMS}
    for attempt in range(PASSES):
        print("Warm pass",attempt,flush=True)
        with writes(out,"native"+str(attempt)) as f:
            for k,run,order in schedule(LABELS):
                for label in order:
                    n=BUDGET[k]
                    record=checked(lib,cpu,modules[k,label],[n],native[k])
                    save(f,name=k,label=label,run=run,n=n,state=native[k].hex(),**record)
                if run==REPEATS:
                    print(k,"native",flush=True)
        with writes(out,"exact"+str(attempt)) as f:
            for k,cap,run,kind in exact_order():
                ns,entries,want,control,_=cases.batch(k,cap)
                empty=kind=="control"
                raw=control if empty else want
                record=checked(lib,cpu,None if empty else modules[k,kind],ns,raw,None if empty else entries[-1][1])
                save(f,name=k,cap=cap,run=run,kind=kind,actual=dig(raw),**record)
        with writes(out,"matched"+str(attempt)) as f:
            for k,run,kind in fixed_order():
                n=BUDGET[k]
                st,acc=cases.targets(k,kind,n)
                raw=encoded([st])
                record=checked(lib,cpu,modules[k,kind],[n],raw,acc)
                save(f,name=k,kind=kind,n=n,run=run,state=raw.hex(),**record)


def cold(parent,out,cases):
    with writes(out,"cold") as f:
        for name,run,v in cold_order():
            n=BUDGET[name]
            path=parent if v in VARIANTS[:2] else BASE
            flags=["--exact"] if v.startswith("E") else ["--jit-only","--no-skip"]
            args=[path/"build/hyper_cpu","--hex",ROMS[name],"--cycles",str(n),*flags]
            first=time.perf_counter_ns()
            proc=subprocess.check_output(args,timeout=180)
            last=time.perf_counter_ns()
            r=json.loads(proc)
            cases.verify_cli(name,v,r)
            save(f,name=name,label=v,run=run,start=first,stop=last,process_ns=last-first,result=r)
            if name in COLD and meta(name,v):
                print("cold",run,name,r["compile_s"],r["l4_stream_build_ns"],flush=True)


def main():
    p=argparse.ArgumentParser()
    p.add_argument("parent",type=Path)
    p.add_argument("work",type=Path)
    p.add_argument("oracle",type=Path)
    p.add_argument("out",type=Path)
    p.add_argument("--cpu",type=int,required=True)
    a=p.parse_args()
    parent,work,out=a.parent.resolve(),a.work.resolve(),a.out.resolve()
    os.environ["OMP_NUM_THREADS"]="1"
    os.sched_setaffinity(0,{a.cpu})
    require(os.sched_getaffinity(0)=={a.cpu},"affinity")
    engines={v:verify(tree,v) for v,tree in zip(LABELS,(parent,BASE))}
    captures=[r for v in LABELS for r in rows(work/(v+".jsonl"))]
    cases=Cases(a.oracle)
    records=cases.modules(captures)
    for (_,v),row in records.items():
        require(row["inputs"]["build/hyper_cpu"]==engines[LABELS[int(v in VARIANTS[2:])]],"image mismatch")
    out.mkdir()
    with writes(out,"captures") as f:
        for r in captures:
            save(f,**r)
    modules=prepare(work,records)
    lib=timer(work)
    host=dict(cpu=a.cpu,labels=LABELS,batch=BATCH,timer="CLOCK_MONOTONIC_RAW",system=platform.platform(),
              model=next(x.split(":")[-1].strip() for x in Path("/proc/cpuinfo").read_text().splitlines()
                         if x.startswith("model name")),gcc=subprocess.check_output(["gcc","--version"],
              text=True).splitlines()[0],python=platform.python_version(),omp=1,timer_sha=digest(work/"timer.so"),
              timer_source=digest(HERE.parent/"v3.5/timer.c"),repeats=REPEATS,samples=SAMPLES,
              passes=PASSES,cold=FRESH,engines=engines,commit=pin("3.7")["commit"])
    with (out/"host.json").open("x") as f:
        print(json.dumps(host,indent=2),file=f)
    with writes(out,"setup") as f:
        initialize(lib,a.cpu,modules,f,cases)
    with writes(out,"calibration") as f:
        calibrate(work,modules,f,cases)
    warm(lib,a.cpu,modules,out,cases)
    cold(parent,out,cases)
    require(engines=={v:verify(tree,v) for v,tree in zip(LABELS,(parent,BASE))},"changed engine")
    print("Complete",flush=True)


if __name__=="__main__":
    main()
