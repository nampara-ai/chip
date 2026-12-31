import argparse
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
import platform
import statistics
import subprocess
import sys

from freeze import BASE, HERE, verify, sha
from transfer_capture import CASES, TARGET, MODES, DEFAULT, modules
from transfer_oracle import STOPS, scalar
from predictions import require, encoded, state
from measure import sample, rows, timer
from prepare import State, direct, get, library
from sdk.runtime import _check

DEST = HERE/"results/transfer.json"
INDEX = (2,0,3,2,1,4)
KEYS = ("exact_cycles","exact_rounds","stride_edge_rounds","stride_edge_cycles")
FIELDS = ("skipped_cycles","l4_exact_rounds","l4_edge_rounds","l4_edge_cycles")
NATIVE = ("plain","region_cycles","dynamic_cycles")


def evidence(record, exact, output):
    row = record["cli"]
    _check(row,TARGET,"exact" if exact else "jit")
    require(tuple(output[2])==state(row)==tuple(record["audit"]["state"]),"CLI state")
    for j, counts in enumerate(record["debits"]):
        plain,fixed,dynamic,d,r,e,w = counts
        require(all(type(x) is int and x>=0 for x in counts),"noninteger counter")
        require(plain+fixed+dynamic+d==STOPS[j],"audit conservation")
        require((exact or not d) and e<=r and e<=w<=d and r-e<=d-w and
                bool(e)==bool(w) and bool(r-e)==bool(d-w),"invalid debit")
        if j==2:
            require([row[k] for k in FIELDS]==[d,r,e,w],"CLI counts")


def check_edges(folder,exact,output):
    release = folder/"native.so"
    audit = folder/"audit.so"
    functions = [library(release),library(audit)]
    libs = [c.CDLL(str(p)) for p in (release,audit)]
    counters = [tuple(get(lib,k) for k in KEYS) for lib in libs] if exact else [(),()]
    work = [get(libs[1],k) for k in NATIVE]
    records=[]
    for n, want in zip(STOPS,output,strict=True):
        for v in work:
            v.value=0
        for fn in functions:
            require(direct(fn,n)==tuple(want),(folder.name,n,"state"))
        a,b = [[v.value for v in group] for group in counters]
        require(a==b,"release vs audit debit")
        records.append([v.value for v in work]+(a or [0]*4))
    return records


def prepare(work, binary=False):
    executable = modules(work,binary)
    source = work/"scalar.json"
    source.write_text(json.dumps(scalar(work)))
    expected = json.loads(source.read_bytes())
    rows_ = rows(work/"modules.jsonl")
    require(len(rows_)==2*len(CASES),"modules")
    timer(work)
    results = []
    for i,case in enumerate(CASES):
        name=case["name"]
        reference=expected[name]
        modes=[]
        for j,label in enumerate(MODES):
            path=work/f"{i}-{label}"
            m=rows_[2*i+j]
            require(all(sha(path/k)==v for k,v in m["sha256"].items()),"module hash")
            record={k:m[k] for k in ("name","label","plans","cli","audit","sha256","text","data","bss")}
            record["debits"]=check_edges(path,j,reference)
            evidence(record,j,reference)
            modes.append(record)
        results.append(dict(name=name,reference=reference,modes=modes))
    require(sha(BASE/"build/hyper_cpu")==executable,"changed executable")
    data=dict(commit=verify(binary)["commit"],binary=executable,blind=sha(HERE/"blind.json"),
              oracle=sha(work/"oracle"),timer=sha(work/"timer.so"),stops=STOPS,results=results)
    (work/"validated.json").write_text(json.dumps(data))
    print("Validated",len(results),"programs",flush=True)


def order(i,run):
    names=["control","native","exact"]
    a=(i+run)%3
    return names[a:]+names[:a]


def sequence(record,kind,run):
    j=INDEX[run]
    batch=kind!="native" and all(sum(d[:3])<=65536 for d in record["modes"][1]["debits"])
    return [(j+k)%5 for k in range(250 if batch else 1)]


def expected_bytes(record,kind,indices):
    return encoded((0,0,0,STOPS[j]) if kind=="control" else record["reference"][j] for j in indices)


def validate(data):
    pin=verify()
    require(data["commit"]==pin["commit"] and len(bytes.fromhex(data["binary"]))==32 and
            data["blind"]==sha(HERE/"blind.json") and data["stops"]==STOPS,"design")
    for case,result in zip(CASES,data["results"],strict=True):
        require(result["name"]==case["name"],"case order")
        for label,m in zip(MODES,result["modes"],strict=True):
            require(m["label"]==label and m["name"]==case["name"],"mode order")
            evidence(m,label=="E36",result["reference"])


def timed(work,path,cpu):
    data=json.loads((work/"validated.json").read_bytes())
    validate(data)
    require(sha(work/"timer.so")==data["timer"] and sha(work/"oracle")==data["oracle"],"helper drift")
    timerlib=c.CDLL(str(work/"timer.so"))
    timerlib.batch.argtypes=[c.c_void_p,c.POINTER(c.c_uint64),c.c_size_t,c.POINTER(State),c.POINTER(c.c_uint64)]
    timerlib.batch.restype=None
    require(c.sizeof(State)==16,"ABI")
    data["host"]=dict(cpu=cpu,model=next(x.split(":")[-1].strip() for x in Path("/proc/cpuinfo").read_text().splitlines()
                      if x.startswith("model name")),clock="CLOCK_MONOTONIC_RAW",omp=1,system=platform.platform(),
                      gcc=subprocess.check_output(["gcc","--version"],text=True).splitlines()[0])
    loaded=[]
    for i,record in enumerate(data["results"]):
        functions={"control":timerlib.control}
        for j,m in enumerate(record["modes"]):
            folder=work/f"{i}-{m['label']}"
            require(all(sha(folder/k)==v for k,v in m["sha256"].items()),"module drift")
            functions[("native","exact")[j]]=library(folder/"native.so")
        tls=c.CDLL(str(work/f"{i}-E36"/"native.so"))
        loaded.append((functions,[get(tls,k) for k in KEYS]))
    for i,record in enumerate(data["results"]):
        functions,counts=loaded[i]
        record["samples"]=[]
        for run in range(6):
            for kind in order(i,run):
                indices=sequence(record,kind,run)
                ns=[STOPS[j] for j in indices]
                rec,raw=sample(timerlib,functions[kind],ns,cpu,True)
                require(raw==expected_bytes(record,kind,indices),"timed state")
                counters=[v.value for v in counts] if kind=="exact" else []
                record["samples"].append(dict(run=run,kind=kind,actual=hashlib.sha256(raw).hexdigest(),
                                                last_counts=counters,**rec))
    analyze(data,False)
    with path.open("x") as f:
        json.dump(data,f)
        print(file=f)
    print("Saved",path)


def analyze(data,display=True):
    validate(data)
    host=data["host"]
    require(host["clock"]=="CLOCK_MONOTONIC_RAW" and host["omp"]==1,"timer")
    last=0
    table=[]
    for i,(case,m) in enumerate(zip(CASES,data["results"],strict=True)):
        measures={"native":[],"exact":[],"control":[]}
        planned=[(r,k) for r in range(6) for k in order(i,r)]
        for (r,k),row in zip(planned,m["samples"],strict=True):
            idx=sequence(m,k,r)
            require((r,k,len(idx))==(row["run"],row["kind"],row["calls"]),"schedule")
            require(row["actual"]==hashlib.sha256(expected_bytes(m,k,idx)).hexdigest(),"timed state digest")
            expected=m["modes"][1]["debits"][idx[-1]][3:] if k=="exact" else []
            require(row["last_counts"]==expected,"final debit")
            require(row["entry"]==row["exit"]==host["cpu"],"migration")
            require(last<=row["low"]<=row["start"]<row["stop"]<=row["high"] and
                    row["outer_start"]<row["outer_stop"] and row["elapsed"]==row["stop"]-row["start"],"clock")
            last=row["high"]
            if r:
                measures[k].append(STOPS[idx[0]]/row["elapsed"] if k=="native" else row["elapsed"]/len(idx))
        summary={k:statistics.median(v) for k,v in measures.items()}
        debit=m["modes"][1]["debits"][2]
        table.append(dict(name=m["name"],family=case["family"],native_gcps=summary["native"],
                          exact_ns=summary["exact"],control_ns=summary["control"],
                          evaluated=debit[3],rounds=debit[4],edge_cycles=debit[6],
                          batch=len(sequence(m,"exact",1)),spread_ns=[min(measures["exact"]),max(measures["exact"])]))
    if display:
        for line in table:
            print(json.dumps(line))
        for family in ["all",*sorted(set(r["family"] for r in table))]:
            group=[r for r in table if family=="all" or r["family"]==family]
            print(family,len(group),sum(bool(r["evaluated"]) for r in group),
                  "median native Gcycles/s",statistics.median(r["native_gcps"] for r in group),
                  "median exact ns",statistics.median(r["exact_ns"] for r in group),file=sys.stderr)
    return table


def main():
    p=argparse.ArgumentParser(description="Exploratory v3.6 transfer benchmark on the fixed 48-program corpus.")
    group=p.add_mutually_exclusive_group(required=True)
    for name in ("prepare","time","analyze","replay"):
        group.add_argument("--"+name,action="store_true")
    p.add_argument("--cpu",type=int)
    p.add_argument("--binary",action="store_true",help="require the original frozen build digest")
    p.add_argument("--work",type=Path,default=DEFAULT)
    p.add_argument("--output",type=Path,default=DEST)
    args=p.parse_args()
    if args.cpu is None and (args.prepare or args.time):
        p.error("choose a permitted CPU with --cpu")
    if args.cpu is not None:
        os.sched_setaffinity(0,{args.cpu})
    os.environ["OMP_NUM_THREADS"]="1"
    work=args.work.resolve()
    pin=verify()
    if args.prepare:
        prepare(work,args.binary)
    elif args.time:
        if args.binary:
            require(json.loads((work/"validated.json").read_bytes())["binary"]==pin["binary"],"recorded binary")
        timed(work,args.output,args.cpu)
    else:
        data=json.loads(args.output.read_bytes())
        if args.binary:
            require(data["binary"]==pin["binary"],"recorded binary")
        analyze(data)
        if args.replay:
            import tempfile
            with tempfile.TemporaryDirectory() as temp:
                oracle=scalar(Path(temp))
            for m in data["results"]:
                require(m["reference"]==oracle[m["name"]],"scalar replay")
            print("Replayed all scalar endpoints",file=sys.stderr)


if __name__=="__main__":
    main()
