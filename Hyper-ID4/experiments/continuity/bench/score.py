from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import sys


def digest(x):
    return sha256(json.dumps(x,sort_keys=True,separators=(",",":")).encode()).hexdigest()


def need(v):
    if not v:
        raise ValueError("ledger consistency")


def check(data,panel,live):
    cases=panel["cases"]
    ids=[g["id"] for g in cases]
    need(len(set(ids))==56 and ids==data["ids"])
    need(data["inputs"]==digest(panel))
    need(data["methods"]==["prism","continuity"])
    machine=data["machine"]
    if live:
        need(machine["omp"]=="1" and machine["pin"].isdigit())
    else:
        need(machine is None)
    need(len(data["proof"])==112)
    for i,g in enumerate(cases):
        need(len(g["frames"])==24)
        expected=[f["expected"] for f in g["frames"]]
        answer=digest(expected)
        for record in data["proof"][2*i:2*i+2]:
            need(record["answer"]==answer)
            for (mode,steps),r in zip(record["charges"],expected,strict=True):
                need(type(mode)==str and mode and steps.isdigit() and int(steps)<=int(r["elapsed"]))
    need(len(data["rows"])==784)
    seen=Counter()
    for k in range(-1,6):
        start=(k+1)*112
        order=sorted(range(56),key=lambda i:digest([k,ids[i]]))
        for j,i in enumerate(order):
            for pos in range(2):
                method=(int(digest(ids[i])[:4],16)+k+pos)%2
                row=data["rows"][start+2*j+pos]
                need(all(type(x)==int for x in row))
                need(row[:3]==[k,i,method])
                a,b,c=row[3:]
                need(0<a<b<c<2**53)
                if not live:
                    need([a,b,c]==[v*(method+1)*(k+2) for v in (1,4,15)])
                if k>=0:
                    seen[i,method,pos]+=1
    need(len(seen)==224 and set(seen.values())=={3})


def contrast(a,b):
    n=len(a)
    need(n==len(b) and n>0)
    pairs=list(zip(a,b))
    return dict(pairs=n,wins=sum(y<x for x,y in pairs),ties=sum(y==x for x,y in pairs),
                prism_ns=sum(a),continuity_ns=sum(b),ratio=sum(a)/sum(b),
                median_ratio=median(x/y for x,y in pairs))


def section(ids,times,tag):
    a,b=([times[i,m,k][tag] for i in ids for k in range(6)] for m in range(2))
    raw=contrast(a,b)
    grouped=[(a[j:j+6],b[j:j+6]) for j in range(0,len(a),6)]
    sums=contrast([median(x) for x,y in grouped],[median(y) for x,y in grouped])
    paired=[median(p/q for p,q in zip(x,y)) for x,y in grouped]
    return dict(samples=raw,episodes=sums,paired_wins=sum(x>1 for x in paired),
                paired_ties=sum(x==1 for x in paired),paired_median=median(paired))


def report(panel,ledger,live):
    data=ledger["data"]
    need(ledger["digest"]==digest(data))
    check(data,panel,live)
    cases=panel["cases"]
    times={(i,j,k):[start,first,total-first,total] for k,i,j,start,first,total in data["rows"] if k>=0}
    groups={}
    for label in ["all","prior","independent","feedback","mutual","ordinary","distant","window","erase","rotate","translate","clock"]:
        ids=[i for i,g in enumerate(cases) if label in ("all",g["family"],g["track"]) or
             (label=="prior" and g["family"]!="mutual")]
        values={key:section(ids,times,j) for j,key in enumerate(["setup","cold","reuse","total"])}
        routes={}
        for m,name in enumerate(data["methods"]):
            charges=[pair for i in ids for pair in data["proof"][2*i+m]["charges"]]
            routes[name]=dict(modes=Counter(route for route,_ in charges),direct=sum(int(t) for _,t in charges))
        groups[label]=dict(work=routes,**values)
    return dict(digest=ledger["digest"],machine=data["machine"],queries=len(data["rows"])*24,
                scored=len(times)*24,prior_reference=panel["stats"],mutual_reference=panel["mutual"],groups=groups)


def negatives(panel,ledger,live):
    for k in range(7):
        d=json.loads(json.dumps(ledger["data"]))
        rows=d["rows"]
        if k==0:
            rows[-1],rows[-2]=rows[-2],rows[-1]
        elif k==1:
            rows.pop()
        elif k==2:
            rows[-1][4]=rows[-1][5]
        elif k==3:
            rows[-1][3]=0
        elif k==4:
            d["proof"][10]["answer"]="0"*64
        elif k==5:
            d["proof"][-1]["charges"][-1][1]=str(1<<140)
        else:
            d["inputs"]="0"*64
        try:
            check(d,panel,live)
        except ValueError:
            continue
        raise ValueError("surviving ledger fault")


if __name__=="__main__":
    mode,payload,source=sys.argv[1:]
    need(mode in ("dev","live"))
    panel=json.loads(Path(payload).read_text())
    ledger=json.loads(Path(source).read_text())
    result=report(panel,ledger,mode=="live")
    negatives(panel,ledger,mode=="live")
    if mode=="dev":
        for name,g in result["groups"].items():
            for stage in ("setup","cold","reuse","total"):
                need(g[stage]["paired_wins"]==0 and g[stage]["paired_median"]==0.5)
                need(g[stage]["episodes"]["ratio"]==g[stage]["samples"]["ratio"]==0.5)
    print(json.dumps(result,sort_keys=True,separators=(",",":")))
