import csv
import json
import statistics
import math
import sys
from pathlib import Path

def check(ok):
    if not ok:
        raise ValueError("ledger mismatch")

def load(path):
    return json.loads(Path(path).read_bytes())

def terminal(b):
    x=int(b["value"],16)
    y=x+(1<<40)*(-1 if b["down"] else 1)
    ram=sum(((y>>(4*i))&15)<<(4*j) for i,j in enumerate(b["order"]))
    v=(~x if b["down"] else x)&((1<<64)-1)
    counts=[((v+(1<<40))>>(4*j))-(v>>(4*j)) for j in range(16)]
    clocks=5*counts[0]+(8 if b["down"] else 7)*sum(counts[1:])
    last=max(j for j in range(16) if not ((v+(1<<40))%16**j))
    low=(y>>(4*last))&15
    carry=(low!=15) if b["down"] else (low==0)
    flags=(low==0)+2*carry+4*(low>=8)+8*(low==(7 if b["down"] else 8))
    return [clocks,b["offset"],0xac10+low,flags,ram]

def verify(rows,setup):
    records=load("../tests/results.json")["records"]
    check(len(records)==8)
    m=statistics.median
    costs=[[] for _ in records]
    sizes={}
    check(len(setup)==24)
    for j,(r,k,emit,start,size,answer) in enumerate(setup):
        check(r==j//8 and k==(j+3*r)%8)
        check(all(type(v) is int and v>0 for v in [emit,start,size]))
        check(answer==terminal(records[k]) and sizes.setdefault(k,size)==size)
        costs[k].append(emit+start)
    check(len(rows)==224)
    stats={}
    images={}
    for j,row in enumerate(rows):
        check(len(row)==8)
        k,h,r,n,a,b,v,size=row
        check(k==j//28 and h==(64,4096,131072,1048576)[(j//7)%4] and r==j%7 and n==32)
        check(min(a,b,v,size)>0 and images.setdefault(k,(v,size))==(v,size))
        if r:
            stats.setdefault(h,[[] for _ in records])[k].append([a/n,b/n])
    out={}
    for h,cases in stats.items():
        pairs=[(m(a for a,b in t),m(b for a,b in t)) for t in cases]
        cross=[math.ceil(m(costs[i])/(a-b)) if a>b else None for i,(a,b) in enumerate(pairs)]
        out[h]={"median_scalar_ns":m(a for a,b in pairs),"median_prefix_ns":m(b for a,b in pairs),
                "paired_median":m(a/b for a,b in pairs),"crossings":cross,
                "finite_median":m(i for i in cross if i) if any(cross) else None}
    return {"median_deploy_ns":m(m(c) for c in costs),"median_verification_ns":m(v for v,size in images.values()),
            "min_bytes":min(size for v,size in images.values()),"max_bytes":max(size for v,size in images.values()),
            "horizons":out}

if __name__=="__main__":
    with open(sys.argv[1],encoding="utf8") as f:
        reader=csv.reader(f)
        check(next(reader)=="board horizon trial batch scalar_ns prefix_ns verify_ns rule_bytes".split())
        rows=[list(map(int,row)) for row in reader]
    setup=load(sys.argv[2])["runs"]
    summary=verify(rows,setup)
    for bad,ledger in [(rows[1:],setup),(list(reversed(rows)),setup),(rows,setup[:-1]),(rows,setup[::-1])]:
        try:
            verify(bad,ledger)
        except ValueError:
            continue
        raise RuntimeError("undetected corruption")
    print(json.dumps(summary,indent=2))
