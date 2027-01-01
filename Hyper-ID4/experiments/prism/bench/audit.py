from collections import Counter,defaultdict
from copy import deepcopy
from hashlib import sha256
from itertools import permutations
import json
from math import isclose
from pathlib import Path
from statistics import median
import sys

methods=["relay","auto","prism","noErase","noSymmetry","noSplit"]
families=["independent","feedback"]
tracks=["window","erase","translate","rotate","clock"]
windows=["setup","cold","reuse","total"]
episodes=[f"{families[i//4]}.{i}.{name}" for i in range(8) for name in tracks]
work=["dense","partial","steps","built","reused","suffix","probes","profiles","components","erased","rank"]


def digest(x):
    return sha256(json.dumps(x,sort_keys=True,separators=(",",":")).encode()).hexdigest()


def check(x,y):
    if isinstance(y,float):
        equal=type(x) in (int,float) and isclose(x,y,rel_tol=1e-13)
    else:
        equal=type(x) is type(y) and x==y
    if not equal:
        raise ValueError((x,y))


def order(rows,live):
    sequence=defaultdict(list)
    raw=defaultdict(dict)
    check(len(rows),1680)
    for k,row in enumerate(rows):
        i,j,t,setup,cold,total=row
        check(all(type(x) is int for x in row),True)
        check(-1<=t<=5 and 0<=j<6 and 0<=i<40,True)
        check(0<setup<cold<total<=2**53-1,True)
        check(t,k//240-1)
        sequence[i,t].append(j)
        if not live:
            check([setup,cold,total],[x*(j+1)*(t+2) for x in (1,3,10)])
        if t>=0:
            for field,x in zip(windows,[setup,cold,total-cold,total],strict=True):
                raw[i,methods[j],field][t]=x
    for t in range(-1,6):
        ids=sorted(range(40),key=lambda i:digest([episodes[i],t]))
        offset=(t+1)*240
        check([r[0] for r in rows[offset:offset+240]],[i for i in ids for _ in range(6)])
    for i,name in enumerate(episodes):
        for t in range(-1,6):
            first=(int(digest(name)[:4],16)+t)%6
            check(sequence[i,t],[(first+k)%6 for k in [0,1,-1,2,-2,3]])
        orders=[sequence[i,t] for t in range(6)]
        for column in zip(*orders,strict=True):
            check(sorted(column),list(range(6)))
        pairs=Counter(p for row in orders for p in zip(row,row[1:]))
        check(pairs,Counter(permutations(range(6),2)))
    return raw


def distribution(xs):
    mid=median(xs)
    return dict(min=min(xs),max=max(xs),median=mid,mad=median(abs(x-mid) for x in xs))


def inspect(ledger,summary,live):
    data=ledger["data"]
    check(ledger["digest"],digest(data))
    check(summary["digest"],ledger["digest"])
    check(data["methods"],methods)
    check(data["ids"],episodes)
    check(summary["machine"],data["machine"])
    check(data["machine"] is not None,live)
    check(summary["calls"],40320)
    check(summary["faults"],8*(6*11+4*7)+10)
    check(len(summary["work"]),40)
    check(len(summary["control"]),40)
    check(set(summary["groups"]),{"all",*families,*tracks})
    raw=order(data["rows"],live)
    for tag,group in summary["groups"].items():
        ids=[i for i,name in enumerate(episodes) if tag=="all" or tag in name.split(".")]
        check(group["episodes"],len(ids))
        for method in [*methods,"prismAuto"]:
            if method=="prismAuto":
                charge=group[method]
                items=[summary["control"][i] for i in ids]
            else:
                charge=group["work"][method]
                items=[summary["work"][i][method] for i in ids]
            for field in work:
                check(charge[field],sum(item[field] for item in items))
        for field in windows:
            out=group[field]
            values={method:sum(median(raw[i,method,field].values()) for i in ids) for method in methods}
            for method in methods:
                check(out["ns"][method],values[method])
                scores=out["comparison"][method]
                check(scores["speedup"],values[method]/values["prism"])
                ratios=[median(raw[i,method,field][t]/raw[i,"prism",field][t] for t in range(6)) for i in ids]
                check(scores["wins"],sum(r>1 for r in ratios))
                for metric,x in distribution(ratios).items():
                    check(scores["paired"][metric],x)


def challenge(ledger,summary,live):
    edits=[
        "all.total.ns.relay","all.reuse.comparison.noErase.paired.mad","clock.cold.comparison.noSplit.wins",
        "erase.setup.comparison.auto.speedup","independent.work.noSymmetry.built","feedback.prismAuto.steps"
    ]
    def reject(l,s):
        try:
            inspect(l,s,live)
        except ValueError:
            return
        raise ValueError("missed mutation")
    for edit in edits:
        trial=deepcopy(summary)
        node=trial["groups"]
        *keys,last=edit.split(".")
        for key in keys:
            node=node[key]
        node[last]+=1
        reject(ledger,trial)
    a,b=deepcopy(ledger),deepcopy(summary)
    rows=a["data"]["rows"]
    rows[-1],rows[-2]=rows[-2],rows[-1]
    a["digest"]=b["digest"]=digest(a["data"])
    reject(a,b)
    return len(edits)+1


if __name__=="__main__":
    files=[json.loads(Path(p).read_text()) for p in sys.argv[1:]]
    live=len(files)!=1
    if live:
        ledger,summary=files
    else:
        ledger,summary=files[0]["ledger"],files[0]["summary"]
    inspect(ledger,summary,live)
    print("Python verified schedules, work and scores. Caught",challenge(ledger,summary,live),"extra mutations.")
