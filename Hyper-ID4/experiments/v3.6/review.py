from functools import cache
import hashlib
import json
from pathlib import Path
from statistics import median,geometric_mean
import sys

from arena import cases
from collect import LABELS,VERSIONS
from freeze import verify,sha,PIN
from predictions import HERE,BASE,ROMS,BUDGET,EXACT,COLD,OLD,CAPS,BATCH,CASCADES,CONTROLLERS,HEADS
from predictions import oracle,checks,edge,requests,encoded,hash64,require,state
from race import query_sequence,schedule,rows,REPEATS,SAMPLES
from sdk.runtime import _check

METHOD = {k:("affine" if k=="lfsr32" else "packed" if k in OLD else
             "cascade" if k in CASCADES else "controller" if k in CONTROLLERS else "stride") for k in EXACT}
FROZEN=verify()


def current(row,n,mode):
    value=_check(row,n,mode)
    if mode=="jit":
        for key in ("l4_exact_rounds","l4_edge_rounds","l4_edge_cycles"):
            require(type(row.get(key)) is int and row[key]==0,"native counter")
    return value


def validate(data):
    scalar={}
    for k,r in zip(ROMS,data["scalar"],strict=True):
        require((r["hex"],r["name"])==(ROMS[k],k),"scalar input")
        scalar[k]=_check(r["result"],BUDGET[k],"scalar")
        if k in EXACT:
            require(scalar[k]==oracle(k,BUDGET[k])[0],k+" independent endpoint")
    modules={}
    sources={}
    for key,m in zip(((k,v) for k in ROMS for v in VERSIONS),data["modules"],strict=True):
        name,v=key
        n=BUDGET[name]
        require((m["name"],m["label"],m["hex"])==(name,v,ROMS[name]),"module identity")
        new=v in ("3.6","E36")
        exact=v.startswith("E")
        cli=m["cli"]
        a=m["audit"]["counts"]
        require(m["inputs"]==sources.setdefault(new,m["inputs"]),"mixed binaries")
        require(all(type(x) is int and 0<=x<=n for x in a.values()),"counter bounds")
        require((a["dynamic_rounds"]==0)==(a["dynamic_cycles"]==0),"native rounds")
        require(a["plain"]+a["region_cycles"]+a["dynamic_cycles"]+a.get("exact_cycles",0)==n,"debit")
        require(all(type(m[q]) is int and m[q]>=0 for q in ("text","data","bss")),"module size")
        require(set(m["sha256"])=={"source.c","code","native.so","audit.so"},"capture")
        require(all(len(bytes.fromhex(h))==32 for h in m["sha256"].values()),"hash length")
        mode="exact" if exact else "jit"
        if new:
            st=current(cli,n,mode)
        else:
            legacy=dict(cli)
            if exact:
                legacy.update(l4_exact_rounds=a["exact_rounds"],l4_edge_cycles=0,l4_edge_rounds=0)
            st=_check(legacy,n,mode)
        require(st==scalar[name]==tuple(m["audit"]["state"]),"module state")
        accepted=exact and name in (EXACT if new else OLD)
        r,d=oracle(name,n)[1:] if accepted else (0,0)
        require((a.get("exact_rounds",0),a.get("exact_cycles",0))==(r,d) and cli["skipped_cycles"]==d,"debit oracle")
        if new and exact:
            e,w=edge(name,r,d)
            require((a["edge_rounds"],a["edge_cycles"])==(e,w)==
                    (cli["l4_edge_rounds"],cli["l4_edge_cycles"]),"weighted update count")
            require(cli["l4_exact_rounds"]==r,"round count")
            h=HEADS.get(name,9 if name=="lfsr32" else 2)
            require(m["plans"]==({str(h):METHOD[name]} if accepted else {}),"plan coverage")
        if not exact:
            require(m["packed"]==(name in OLD and name!="lfsr32"),"packed native")
            if name=="lfsr32":
                require(59*a["rounds"]==a["region_cycles"]==((n-9)//59)*59,"fixed audit")
            if m["packed"]:
                require(oracle(name,n-a["plain"]+2)[1:]==(a["dynamic_rounds"],a["dynamic_cycles"]),"native charge")
        modules[key]=m
    for name in ROMS:
        require(modules[name,"3.5"]["sha256"]==modules[name,"3.6"]["sha256"],"native drift")
    for k,h in sources[True].items():
        if not k.startswith("build/"):
            require(FROZEN["sources"][k]==h,"frozen input")
    return scalar,modules


def timing(r,cpu,count):
    for k in ("start","stop","outer_start","outer_stop","entry","exit","calls","elapsed","low","high"):
        require(type(r.get(k)) is int,"timer type")
    a,b=r["start"],r["stop"]
    require(r["entry"]==r["exit"]==cpu and count==r["calls"],"timer affinity or batch")
    require(0<r["low"]<=a<b<=r["high"] and b-a==r["elapsed"],"timer containment")
    require(0<r["outer_start"]<r["outer_stop"],"outer time")
    return (b-a)/count


@cache
def batch_metadata(name,cap):
    ns=requests(cap)
    _,pairs,keys=checks(name,ns)
    ev=[edge(name,r,d) for _,r,d in pairs]
    keys.update(edge_rounds_sha=hash64([e for e,w in ev]),edge_cycles_sha=hash64([w for e,w in ev]))
    return keys,hashlib.sha256(encoded((0,0,0,n) for n in ns)).hexdigest()


def replay(data):
    scalar,modules=validate(data)
    host=data["host"]
    require(host["commit"]==FROZEN["commit"] and host["labels"]==list(LABELS) and host["bracket"] is True and
            host["repeats"]==REPEATS and host["samples"]==SAMPLES and host["batch"]==BATCH and
            host["timer"]=="CLOCK_MONOTONIC_RAW" and host["omp"]==1,"protocol")
    cpu=host["cpu"]
    series=data["native"]+data["exact"]+data["fallback"]
    require(all(a["stop"]<b["start"] and a["outer_stop"]<b["outer_start"]
                for a,b in zip(series,series[1:])),"chronology")
    native={(k,v):[] for k in ROMS for v in LABELS}
    order=((k,i,v) for k,i,labels in schedule(LABELS) for v in labels)
    for (k,i,v),r in zip(order,data["native"],strict=True):
        require((r["name"],r["run"],r["label"],r["n"])==(k,i,v,BUDGET[k]),"paired order")
        require(r["state"]==encoded([scalar[k]]).hex(),"native endpoint")
        elapsed=timing(r,cpu,1)
        if i:
            native[k,v].append(BUDGET[k]/elapsed)
    exact={}
    order=((k,cap,i,kind) for k,cap,i,ordered in query_sequence() for kind in ordered)
    for (k,cap,i,kind),r in zip(order,data["exact"],strict=True):
        require((r["name"],r["cap"],r["run"],r["kind"])==(k,cap,i,kind),"query order")
        expected,empty=batch_metadata(k,cap)
        require(all(r[z]==val for z,val in expected.items()),"digest")
        require(r["actual"]==(empty if kind=="control" else expected["state_sha"]),"exact endpoint")
        elapsed=timing(r,cpu,BATCH)
        if i:
            exact.setdefault((k,cap,kind),[]).append(elapsed)
    fallback={}
    for (i,k),r in zip(((i,k) for i in range(REPEATS+1) for k in COLD),data["fallback"],strict=True):
        require((r["name"],r["run"],r["n"])==(k,i,BUDGET[k]) and
                r["state"]==encoded([scalar[k]]).hex(),"fallback")
        elapsed=timing(r,cpu,1)
        if i:
            fallback.setdefault(k,[]).append(elapsed/1e6)
    cold={}
    order=((i,k,mode) for i in range(3) for k in ROMS for mode in (("exact","jit") if i%2 else ("jit","exact")))
    for (i,k,mode),r in zip(order,data["cold"],strict=True):
        require((r["run"],r["name"],r["mode"])==(i,k,mode),"cold order")
        sample=r["result"]
        require(current(sample,BUDGET[k],mode)==scalar[k],"cold endpoint")
        other=modules[k,"E36" if mode=="exact" else "3.6"]["cli"]
        for field in ("skipped_cycles","l4_jit_cycles","l4_exact_rounds","l4_edge_rounds","l4_edge_cycles"):
            require(sample[field]==other[field],"cold debit")
        require(type(r["process_ns"]) is int and 0<sample["compile_s"]<=sample["wall_s"]<=r["process_ns"]/1e9 and
                0<=sample["jit_s"]+sample["verify_s"]<=sample["wall_s"],"cold times")
        cold.setdefault((k,mode),[]).append((1e3*sample["compile_s"],r["process_ns"]/1e6))
    return native,exact,fallback,cold,modules


def load(path):
    return dict(host=json.loads((path/"host.json").read_text()),
                **{k:rows(path/(k+".jsonl")) for k in ("scalar","modules","native","exact","fallback","cold")})


def controls(data):
    changes=[
        ("scalar",2,"hex","00"),("modules",0,"name","other"),("modules",1,"sha256",{}),
        ("native",3,"run",99),("native",13,"calls",False),("native",22,"entry",-1),
        ("native",27,"stop",0),("native",33,"low",1<<63),("native",40,"outer_stop",0),
        ("native",110,"state","00"),("exact",1,"actual","f"*64),("exact",4,"budgets_sha",""),
        ("exact",31,"rounds_sha",""),("exact",62,"debit_sha",""),("exact",223,"edge_cycles_sha",""),
        ("exact",293,"kind","controlx"),("exact",121,"elapsed",1),("exact",13,"elapsed",True),
        ("fallback",3,"n",1),("cold",6,"process_ns",1)]
    for group,i,key,val in changes:
        row=data[group][i]
        backup=row[key]
        row[key]=val
        try:
            replay(data)
        except (ValueError,RuntimeError):
            pass
        else:
            raise ValueError(("missed bad record",group,i,key))
        finally:
            row[key]=backup
    extra=0
    for field in ("l4_edge_cycles","l4_edge_rounds","l4_exact_rounds","skipped_cycles","l4_jit_cycles","pc","flags","registers","ram"):
        row=next(v["cli"] for v in data["modules"] if v["name"]=="hist32" and v["label"]=="E36")
        prev=row[field]
        row[field]=prev^1 if field!="ram" else f"{int(prev,16)^1:016x}"
        try:
            validate(data)
        except (ValueError,RuntimeError):
            extra+=1
        else:
            raise ValueError(("missed bad telemetry",field))
        finally:
            row[field]=prev
    print("PASS rejected",len(changes)+extra,"alterations")


def report(data):
    native,exact,fallback,cold,modules=replay(data)
    print("Native Gcyc/s v3.5 v3.6, paired median [min,max]")
    for k in ROMS:
        a,b=(native[k,v] for v in LABELS)
        ratios=[y/x for x,y in zip(a,b)]
        print(f"{k:11} {median(a):7.3f} {median(b):7.3f} {median(ratios):.3f} [{min(ratios):.3f},{max(ratios):.3f}]")
    print("Native geometric means",*[geometric_mean(median(native[k,v]) for k in ROMS) for v in LABELS])
    print("Exact ns/query by ceiling",*CAPS)
    for k in EXACT:
        for v in (("E35","E36") if k in OLD else ("E36",)):
            print(f"{k:11} {v}",*[f"{median(exact[k,c,v]):10.2f}" for c in CAPS])
    print("Control ns",median(t for g,v in exact.items() if g[2]=="control" for t in v))
    print("Exact fallback ms",{k:median(v) for k,v in fallback.items()})
    print("Cold median ms compile and process, module text data bss in bytes")
    for (k,m),values in cold.items():
        s=modules[k,"3.6" if m=="jit" else "E36"]
        print(f"{k:11} {m:5}",*[f"{median(x):8.2f}" for x in zip(*values)],s["text"],s["data"],s["bss"])
    controls(data)


if __name__=="__main__":
    report(load(Path(sys.argv[1])))
