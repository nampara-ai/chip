import csv
import json
import math
import statistics
import sys

def check(valid):
    if not valid:
        raise ValueError("invalid native measurement")

def verify(rows,deploy):
    check(len(rows)==252 and len(deploy)==18)
    builds={}
    times={}
    shape={}
    groups=((0,12),(0,16),(0,48),(1,12),(1,16),(1,40))
    for k,row in enumerate(rows):
        check(len(row)==11)
        case,mode,bits,trial,n,a,b,cost,size,clock,rounds=row
        check(case==k//42 and (mode,bits)==groups[(k//7)%6] and trial==k%7)
        check(n==32 and b>0 and cost>0 and size>0 and (a>0 if bits<=16 else a==0))
        goal=rounds if mode else clock
        check(n*(1<<(bits-1))<=goal<=n*(1<<bits))
        check(6*rounds<=clock<=111*rounds+110*n)
        check(not mode or (clock-6*rounds)%7==0)
        check(builds.setdefault(case,(cost,size))==(cost,size))
        key=(case,mode,bits)
        check(shape.setdefault(key,(clock,rounds))==(clock,rounds))
        if trial:
            times.setdefault(key,[]).append((a/n,b/n))
    startup={}
    for q,(case,size,heap,launch,load) in enumerate(deploy):
        check(case==(q+2*(q//6))%6 and heap==builds[case][1])
        check(min(size,launch,load)>0)
        startup.setdefault(case,[]).append(launch+load)
    median=statistics.median
    out=[]
    for case in range(6):
        prep=median(startup[case])
        data={"index":case,"resident_bytes":builds[case][1],"build_ns":builds[case][0],
              "deploy_ns":prep,"query":[]}
        for mode,bits in groups:
            key=(case,mode,bits)
            t=times[key]
            a=median(x for x,y in t)
            b=median(y for x,y in t)
            query={"unit":"rounds" if mode else "clocks","bits":bits,
                   "min_ns":min(y for x,y in t),"lifted_ns":b,"max_ns":max(y for x,y in t)}
            if a:
                query.update({"scalar_ns":a,"scalar_over_lifted":a/b,
                              "build_crossover":math.ceil(builds[case][0]/(a-b)) if a>b else None,
                              "deploy_crossover":math.ceil(prep/(a-b)) if a>b else None})
            data["query"].append(query)
        out.append(data)
    return out

if __name__=="__main__":
    with open(sys.argv[1],encoding="utf8") as f:
        reader=csv.reader(f)
        check(next(reader)=="case rounds_mode bits trial batch scalar_ns lifted_ns build_ns bytes elapsed rounds".split())
        rows=[list(map(int,row)) for row in reader]
    with open(sys.argv[2],encoding="utf8") as f:
        setup=json.load(f)["runs"]
    result=verify(rows,setup)
    for bad,ledger in ((rows[:-1],setup),(rows[::-1],setup),(rows,setup[:-1]),(rows,setup[::-1])):
        try:
            verify(bad,ledger)
        except ValueError:
            continue
        raise RuntimeError("missed order or size mutation")
    for col in range(11):
        changed=[r[:] for r in rows]
        changed[1][col]=-1
        try:
            verify(changed,setup)
        except ValueError:
            continue
        raise RuntimeError("missed scalar mutation")
    print(json.dumps(result,indent=2))
