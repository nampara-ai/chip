from statistics import median
from math import fsum, log, exp, isfinite
import sys
import json

def validate(ok):
    if not ok:
        raise ValueError("invalid calibration")

def samples(data):
    x, y, seen = [], [], set()
    for k, t, f, s in data["rows"]:
        validate((k,t) not in seen and len(s)==3 and len(f)==10)
        validate(all(isfinite(z) and z>=0 for z in f))
        seen.add((k,t))
        x.append(f+[t])
        values=[]
        for trials in s:
            validate(len(trials)==3 and all(len(z)==4 for z in trials))
            validate(all(type(q) is int and q>0 for a in trials for q in a))
            cold=median(a[0]+a[1] for a in trials)
            hot=median(v for a in trials for v in a[2:])
            values.extend([log(cold),log(hot)])
        y.append(values)
    validate(seen=={(k,t) for k in range(80) for t in (64,256,1024,4096,16384,65536,262144)})
    return x,y

def grow(x,y,ids,depth):
    n=len(ids)
    score=[[r[i]-r[i%2] for i in range(2,6)] + [r[0]/2,r[1]/2] for r in y]
    total=[fsum(score[i][k] for i in ids) for k in range(6)]
    best=None
    if depth and n>=12:
        for j in range(len(x[0])):
            if j==4:
                continue
            order=sorted(ids,key=lambda i:x[i][j])
            a=[0.0]*6
            for cut,i in enumerate(order[:-1],1):
                a=[s+v for s,v in zip(a,score[i])]
                if cut<6 or n-cut<6 or x[i][j]==x[order[cut]][j]:
                    continue
                gain=fsum((n*s-cut*v)**2 for s,v in zip(a,total))/(n*cut*(n-cut))
                if not best or gain>best[0]:
                    best=(gain,j,(x[i][j]+x[order[cut]][j])/2,order[:cut],order[cut:])
    if not best or best[0]<1:
        return [round(exp(median(y[i][j] for i in ids))) for j in range(6)]
    _,j,midpoint,a,b=best
    return [j,midpoint,grow(x,y,a,depth-1),grow(x,y,b,depth-1)]

if __name__=="__main__":
    with open(sys.argv[1],encoding="utf-8") as f:
        x,y=samples(json.load(f))
    tree=grow(x,y,list(range(len(x))),7)
    print(json.dumps({"cap":max(r[-1] for r in x),"tree":tree},separators=(",",":")))
