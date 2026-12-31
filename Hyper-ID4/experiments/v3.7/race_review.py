import argparse
from collections import defaultdict
import json
from math import ceil, isfinite
from pathlib import Path
from statistics import geometric_mean, median

from race_cases import (Cases,HERE,LABELS,COLD,VARIANTS,ROMS,BUDGET,CAPS,BATCH,REPEATS,
                        SAMPLES,PASSES,FRESH,SMALL,CALL,STREAM_BYTES,require,digest,rows,dig,
                        pin,encoded,exact_order,schedule,fixed_order,cold_order,positive,meta)


def load(root):
    files=["captures","setup","calibration","cold"]+[k+str(i) for i in range(PASSES)
                                                        for k in ("native","exact","matched")]
    return dict(host=json.loads((root/"host.json").read_bytes()),
                **{k:rows(root/(k+".jsonl.gz")) for k in files})


def stats(values):
    return dict(median=median(values),minimum=min(values),maximum=max(values),samples=len(values))


def charges(r,expected):
    got=r["last"]
    require(type(got) is list and all(type(v) is int for v in got)
            and tuple(got)==expected,"observed credit")


def timing(r,cpu,calls,previous):
    for k in ("entry","exit","calls","elapsed","start","stop","low","high","outer_start","outer_stop","thread_ns"):
        require(type(r[k]) is int,"timing field type")
    require(cpu==r["entry"]==r["exit"] and calls==r["calls"],"placement")
    require(previous[0]<r["low"]<=r["start"]<r["stop"]<=r["high"] and
            r["elapsed"]==r["stop"]-r["start"],"raw bracket")
    require(previous[1]<r["outer_start"]<r["outer_stop"] and r["thread_ns"]>0,"outer chronology")
    previous[:]=[r["high"],r["outer_stop"]]
    return r["elapsed"]/calls


def validate(data,cases,official=False,work=None):
    host=data["host"]
    cpu=host["cpu"]
    require(host["labels"]==list(LABELS) and host["batch"]==BATCH and host["timer"]=="CLOCK_MONOTONIC_RAW" and
            host["commit"]==pin("3.7")["commit"] and host["omp"]==1 and
            host["timer_source"]==digest(HERE.parent/"v3.5/timer.c") and type(cpu) is int and
            host["repeats"]==REPEATS and host["passes"]==PASSES and host["cold"]==FRESH and
            host["samples"]==SAMPLES,"host")
    if official:
        require(host["engines"]=={v:pin(v)["binary"] for v in LABELS},"release binaries")
    records=cases.modules(data["captures"])
    if work:
        require(host["timer_sha"]==digest(work/"timer.so"),"timer binary")
    for (k,v),m in records.items():
        version=LABELS[int(v in VARIANTS[2:])]
        require(m["inputs"]["build/hyper_cpu"]==host["engines"][version],"host binary")
        if work:
            for name,h in m["sha256"].items():
                require(digest(work/(k+"-"+v)/name)==h,"work file")
    previous=[0,0]
    setup={}
    for (k,n),r in zip(((k,n) for k in COLD for n in (SMALL,BUDGET[k])),data["setup"],strict=True):
        require((r["name"],r["n"])==(k,n),"setup ordering")
        ready=n!=SMALL
        st,credit=cases.expected(k,n,ready)
        charges(r,credit)
        require(r["state"]==encoded([st]).hex(),"setup endpoint")
        duration=timing(r,cpu,1,previous)
        require(positive(r["before_bytes"]) and positive(r["after_bytes"]),"RSS")
        size,build=r["index_bytes"],r["build_ns"]
        require(type(size) is int and type(build) is int and
                ((size==STREAM_BYTES and 0<build<=duration) if ready else size==build==0),"index activation")
        setup.setdefault(k,{})[str(n)]=dict(elapsed_ns=duration,index_bytes=size,build_ns=build,
                                        rss_change=r["after_bytes"]-r["before_bytes"],last=credit)
    series=((k,v,cap) for k in ROMS for v in (("E37",) if k in COLD else ("E36","E37")) for cap in CAPS)
    for (k,v,cap),r in zip(series,data["calibration"],strict=True):
        expected=cases.batch(k,cap)[-1]
        require(r==dict(label=v,**expected),"calibration digest")
    passes=[]
    for attempt in range(PASSES):
        native={k:{v:[] for v in LABELS} for k in ROMS}
        order=((k,i,v) for k,i,labels in schedule(LABELS) for v in labels)
        for (k,i,v),r in zip(order,data["native"+str(attempt)],strict=True):
            n=BUDGET[k]
            require((r["name"],r["label"],r["run"],r["n"])==(k,v,i,n),"native ordering")
            require(r["state"]==encoded([cases.expected(k,n)[0]]).hex(),"native state")
            duration=timing(r,cpu,1,previous)
            if i:
                native[k][v].append(n/duration)
        native_stats={}
        for k,w in native.items():
            native_stats[k]={v:stats(seq) for v,seq in w.items()}
            native_stats[k]["paired_ratio"]=stats([x/y for x,y in zip(w["3.7"],w["3.6"],strict=True)])
        geomeans={v:geometric_mean(native_stats[k][v]["median"] for k in ROMS) for v in LABELS}
        exact=defaultdict(lambda:defaultdict(lambda:defaultdict(list)))
        for (k,cap,i,kind),r in zip(exact_order(),data["exact"+str(attempt)],strict=True):
            require((r["name"],r["cap"],r["run"],r["kind"])==(k,cap,i,kind),"exact ordering")
            _,entries,_,_,metadata=cases.batch(k,cap)
            empty=kind=="control"
            require(r["actual"]==metadata["control" if empty else "states"],"exact state digest")
            if not empty:
                charges(r,entries[-1][1])
            duration=timing(r,cpu,BATCH,previous)
            if i:
                exact[k][kind][str(cap)].append(duration)
        exact_stats={k:{v:{cap:stats(values) for cap,values in caps.items()} for v,caps in m.items()}
                     for k,m in exact.items()}
        matched={k:{v:[] for v in ("E36","E37")} for k in COLD}
        for (k,i,v),r in zip(fixed_order(),data["matched"+str(attempt)],strict=True):
            require((r["name"],r["kind"],r["run"],r["n"])==(k,v,i,BUDGET[k]),"matched ordering")
            st,charge=cases.targets(k,v,BUDGET[k])
            require(r["state"]==encoded([st]).hex(),"matched state")
            charges(r,charge)
            duration=timing(r,cpu,1,previous)
            if i:
                matched[k][v].append(duration)
        fixed_stats={k:{v:stats(times) for v,times in pair.items()} for k,pair in matched.items()}
        passes.append(dict(native_gcyc_s=native_stats,native_geomean=geomeans,query_ns=exact_stats,fixed_ns=fixed_stats))
    fresh=defaultdict(lambda:defaultdict(lambda:defaultdict(list)))
    for (k,i,v),r in zip(cold_order(),data["cold"],strict=True):
        require((r["name"],r["run"],r["label"])==(k,i,v),"cold ordering")
        observed=r["result"]
        cases.verify_cli(k,v,observed)
        require(all(positive(r[x]) for x in ("start","stop","process_ns")) and
                previous[1]<r["start"]<r["stop"] and r["stop"]-r["start"]==r["process_ns"],"process bracket")
        previous[1]=r["stop"]
        times={x:observed[x+"_s"]*1e9 for x in ("compile","verify","jit","wall")}
        require(all(isfinite(t) and t>=0 for t in times.values()) and times["compile"]>0 and
                times["compile"]+times["verify"]+times["jit"]<=times["wall"]+3 and
                times["wall"]<=r["process_ns"],"process timing")
        build=observed.get("l4_stream_build_ns",0)
        require(build<=times["jit"]+3,"index construction containment")
        for field,val in dict(process=r["process_ns"],build=build,**times).items():
            fresh[k][v][field].append(val)
    cold_stats={k:{v:{field:stats(t) for field,t in values.items()} for v,values in variants.items()}
                for k,variants in fresh.items()}
    for record in passes:
        costs={}
        for k in COLD:
            new=record["fixed_ns"][k]["E37"]["median"]
            prior=record["fixed_ns"][k]["E36"]["median"]
            native=BUDGET[k]/record["native_gcyc_s"][k]["3.7"]["median"]
            a=cold_stats[k]["E37"]["process"]["median"]
            costs[k]={}
            for label,b in (("3.7",native),("E36",prior)):
                gap=a-cold_stats[k][label]["process"]["median"]
                costs[k][label]=max(1,1+ceil(gap/(b-new))) if b>new else None
        record["estimated_matched_break_even"]=costs
    sections={k:{v:{x:records[k,v][x] for x in ("text","data","bss")} for v in VARIANTS} for k in ROMS}
    memory=dict(sections=sections,setup=setup)
    return dict(host=host,passes=passes,cold_ns=cold_stats,memory=memory)


def controls(data,cases):
    failures=[]
    def alter(group,index,key,make,cause,nest=None):
        row=data[group][index]
        if nest:
            for node in nest:
                row=row[node]
        original=row[key]
        row[key]=make(original)
        require(row[key]!=original or type(row[key]) is not type(original),"control copied original")
        try:
            validate(data,cases)
        except (ValueError,RuntimeError) as err:
            require(cause in str(err),(cause,str(err)))
            failures.append([group,index,nest,key,cause])
        else:
            raise ValueError(("undetected fault",group,index,key))
        finally:
            row[key]=original
    flip=lambda n:n^1
    bad=lambda s:"0"*64
    for group,i,key,mutation,cause in (
        ("captures",0,"hex",bad,"program identity"),
        ("captures",0,"sha256",lambda s:{},"capture set"),
        ("setup",0,"index_bytes",flip,"index activation"),
        ("setup",1,"build_ns",lambda x:0,"index activation"),
        ("setup",2,"last",lambda x:[0]*len(x),"observed credit"),
        ("calibration",1,"states",bad,"calibration digest"),
        ("calibration",2,"inputs",bad,"calibration digest"),
        ("native0",3,"run",flip,"native ordering"),
        ("native0",1,"calls",lambda x:True,"timing field type"),
        ("native0",16,"state",bad,"native state"),
        ("native0",18,"elapsed",flip,"raw bracket"),
        ("native1",12,"entry",flip,"placement"),
        ("native1",13,"outer_start",lambda x:0,"outer chronology"),
        ("exact0",1,"kind",bad,"exact ordering"),
        ("exact0",0,"actual",bad,"exact state digest"),
        ("exact0",1,"actual",bad,"exact state digest"),
        ("exact0",1,"calls",flip,"placement"),
        ("exact1",1,"last",lambda x:[0]*len(x),"observed credit"),
        ("exact1",3,"low",lambda x:1<<63,"raw bracket"),
        ("matched0",4,"state",bad,"matched state"),
        ("matched1",1,"n",flip,"matched ordering"),
        ("cold",5,"process_ns",flip,"process bracket"),
        ("cold",6,"run",flip,"cold ordering")):
        alter(group,i,key,mutation,cause)
    for key in CALL:
        alter("calibration",0,key,bad,"calibration digest",["charges"])
    i=next(j for j,r in enumerate(data["captures"]) if meta(r["name"],r["label"]))
    for field in ("pc","flags","registers","ram"):
        change=flip if field!="ram" else lambda x:f"{int(x,16)^1:016x}"
        alter("captures",i,field,change,"cli endpoint",["cli"])
    for field in ("l4_stream_history","l4_stream_probes","l4_stream_bytes","l4_exact_rounds"):
        alter("captures",i,field,flip,"stream index" if field=="l4_stream_bytes" else field,["cli"])
    alter("captures",i,"dynamic_cycles",flip,"audit total",["audit","counts"])
    alter("captures",i,"edge_cycles",flip,"audited edge_cycles",["audit","counts"])
    alter("cold",4,"compile_s",lambda x:1e7,"process timing",["result"])
    return failures


def report(summary):
    for i,p in enumerate(summary["passes"]):
        print("Pass",i+1,"native Gcyc/s 3.6 and 3.7, paired ratios [min, max], exact median ns/query")
        for k in ROMS:
            nv=p["native_gcyc_s"][k]
            s=nv["paired_ratio"]
            x=p["query_ns"][k]
            print(f"{k:11} {nv['3.6']['median']:7.3f} {nv['3.7']['median']:7.3f} {s['median']:.3f}"
                  f" [{s['minimum']:.3f},{s['maximum']:.3f}]")
            for v in ("E36","E37"):
                if v in x:
                    print(" ",v,*[f"{x[v][str(c)]['median']:10.1f}" for c in CAPS])
        print("Geometric means",p["native_geomean"])
        for k in COLD:
            m=p["fixed_ns"][k]
            print(k,"matched 1B ns",m,"estimated break-even calls",p["estimated_matched_break_even"][k])
        print("Control ns",median(x["control"][str(c)]["median"] for x in p["query_ns"].values() for c in CAPS))
    print("Cold medians ms, compile verify jit build process")
    for k in ROMS:
        for v in VARIANTS:
            p=summary["cold_ns"][k][v]
            print(f"{k:11} {v}",*[f"{p[j]['median']/1e6:9.4f}" for j in ("compile","verify","jit","build","process")])
    for k in COLD:
        print(k,summary["memory"]["setup"][k])
    print("Tampered traces rejected",len(summary["negative_controls"]))


def main():
    p=argparse.ArgumentParser()
    p.add_argument("data",type=Path)
    p.add_argument("oracle",type=Path)
    p.add_argument("--official",action="store_true")
    p.add_argument("--modules",type=Path)
    p.add_argument("--save",type=Path)
    a=p.parse_args()
    cases=Cases(a.oracle)
    data=load(a.data)
    summary=validate(data,cases,a.official,a.modules)
    summary["negative_controls"]=controls(data,cases)
    report(summary)
    if a.save:
        with a.save.open("x") as f:
            print(json.dumps(summary,indent=2,allow_nan=False),file=f)

if __name__=="__main__":
    main()
