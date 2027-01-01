from collections import defaultdict
import json
from pathlib import Path
from statistics import median

root=Path(__file__).resolve().parents[1]/"bench"


def read(name):
    return json.loads((root/(name+".json")).read_text())


def check(ok):
    if not ok:
        raise ValueError("timing mismatch")


def grouped(name):
    d=read(name)["data"]
    score=read(name.removesuffix("s")+"-score")
    burst=name!="episodes"
    methods=d["choices"] if burst else d["methods"]
    order=methods.index("auto" if burst else "steward"),methods.index("prior" if burst else "auto")
    samples=defaultdict(dict)
    for i,j,t,*ns in d["rows"]:
        if t<0:
            continue
        r=samples[i,j]
        check(t not in r and 0<=t<8 and ns[-1]>0)
        r[t]=ns[-1]
    cases=defaultdict(list)
    for i,k in enumerate(d["ids"]):
        for j in order:
            check(len(samples[i,j])==8)
        if burst:
            cases["all"].append(i)
            cases[k.rsplit(".",2)[0]].append(i)
            if not k.endswith((".512.16",".4096.1")):
                cases["omit_two"].append(i)
        else:
            track=k.split(".")[-1]
            cases[track].append(i)
            if track!="churn":
                cases["original"].append(i)
    out={}
    for k,ids in cases.items():
        costs=[sum(median(samples[i,j].values()) for i in ids) for j in order]
        ratios=[median(samples[i,order[1]][t]/samples[i,order[0]][t] for t in range(8)) for i in ids]
        out[k]=dict(episodes=len(ids),relay=costs[0],prior=costs[1],ratio=costs[1]/costs[0],wins=sum(x>1 for x in ratios))
        if k in score["panel"]:
            v=score["panel"][k]
            data=v["ns"] if burst else v["total"]["ns"]
            check(costs==[data[methods[j]] for j in order])
            check(out[k]["wins"]==(v["direct"] if burst else v["paired"]["auto"])["wins"])
    return out


print(json.dumps({n:grouped(n) for n in ["known","blind","episodes"]},indent=2,sort_keys=True))
