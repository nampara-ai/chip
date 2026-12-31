import ctypes as c
import json
import os
from pathlib import Path
import statistics
import sys
import time
from oracle import Oracle, State, ORDER, require, mark_hash
from freeze import verify
from race_cases import history

def predict(oracle,name,cost,pieces):
    first=0
    for i in range(1,pieces+1):
        t=cost*i//pieces
        state,whole,spent=oracle.check(name,t)
        require(oracle.charge(name,whole)==spent and spent+9<=t,"whole")
        last=whole-1
        steps=last-first
        clocks=oracle.charge(name,last)-oracle.charge(name,first)
        visits=history(name,steps,oracle.word(last))
        yield state,steps,clocks,visits
        first=whole+int(t>9+spent)

def main(work,cache,cpu):
    pin=verify(True)
    os.sched_setaffinity(0,{cpu})
    oracle=Oracle(cache)
    cost=10**9
    pieces=16
    captures={(r["name"],r["label"]):r for r in map(json.loads,(work/"3.7.jsonl").read_text().splitlines())}
    ns=time.CLOCK_MONOTONIC_RAW
    for name in ORDER:
        binary=work/(name+"-E37")/"native.so"
        digest=mark_hash(binary)
        require(captures[name,'E37']['sha256']['native.so']==digest,'native image')
        lib=c.CDLL(str(binary))
        run=lib.id4_jit_exec
        run.argtypes=c.POINTER(State),c.c_uint64
        run.restype=None
        keys=['exact_rounds','exact_cycles','stride_edge_rounds','stride_edge_cycles','stream_probes','stream_history','stream_bytes','stream_build_ns']
        counts=[c.c_uint64.in_dll(lib,'id4_'+key) for key in keys]
        targets=list(predict(oracle,name,cost,pieces))
        metadata=[]
        ptr=State()
        for expected,steps,clocks,visits in targets:
            run(c.byref(ptr),cost//pieces)
            r,d,edge,edgecost,p,h,b,t=(z.value for z in counts)
            require((r,d,h)==(steps,clocks,visits),(name,len(metadata),r,d,h,steps,clocks,visits))
            require(ptr.fields()==expected and r==edge>0 and 0<d==edgecost<cost//pieces and not(p or b or t),'chunk')
            metadata.append(dict(fields=expected,rounds=r,clocks=d,history=h))
        trials=[]
        for i in range(12):
            p=State()
            addr=c.byref(p)
            outer=time.perf_counter_ns()
            before=time.clock_gettime_ns(ns)
            for _ in range(pieces):
                run(addr,cost//pieces)
            after=time.clock_gettime_ns(ns)
            envelope=time.perf_counter_ns()-outer
            require(0<after-before<=envelope and os.sched_getaffinity(0)=={cpu},'timer')
            require(p.fields()==targets[-1][0] and all(not v.value for v in counts[-2:]),'state')
            trials.append(dict(trial=i,wall=after-before,bracket=envelope,state=p.fields()))
        print(json.dumps(dict(commit=pin['commit'],name=name,module=digest,cpu=cpu,total=cost,
                              chunks=metadata,observations=trials,median_ns=statistics.median(t['wall'] for t in trials[1:]))),
              flush=True)

if __name__=="__main__":
    main(Path(sys.argv[1]),Path(sys.argv[2]),int(sys.argv[3]))
