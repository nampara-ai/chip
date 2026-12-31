from collections import Counter,defaultdict
from itertools import permutations
import json
from math import isclose
from pathlib import Path
from statistics import median
import sys


def check(actual,wanted):
    ok=isclose(actual,wanted,rel_tol=1e-13) if isinstance(wanted,float) else actual==wanted
    if not ok:
        raise ValueError((actual,wanted))


def distribution(series):
    mid=median(series)
    return dict(min=min(series),max=max(series),median=mid,mad=median(abs(x-mid) for x in series))


def balance(orders,names,methods):
    for name in names:
        for trial in range(-1,8):
            check(sorted(orders[name,trial]),sorted(methods))
        for i in range(4):
            check(Counter(orders[name,t][i] for t in range(8)),Counter({k:2 for k in methods}))
        pairs=Counter()
        for i in range(8):
            row=orders[name,i]
            pairs.update(zip(row,row[1:]))
        check(pairs,Counter({k:2 for k in permutations(methods,2)}))


def inspect(ledger,summary,heap,sizes,live,one):
    methods=["confluence","edge","tight","weave"]
    blocks=defaultdict(list)
    series=defaultdict(dict)
    data=ledger["data"]
    check(summary["digest"],ledger["digest"])
    check(len(data["rows"]),1440)
    check(summary["calls"],25920)
    for row in data["rows"]:
        name,trial,method=row["id"],row["trial"],row["method"]
        blocks[name,trial].append(method)
        if trial<0:
            continue
        ns=row["ns"]
        dt=[b-a for a,b in zip(ns,ns[1:])]
        check(len(dt),19)
        check(min(dt)>0,True)
        times=dict(total=sum(dt),construction=dt[0],first=sum(dt[:2]),nextFive=sum(dt[2:7]),lastTwelve=sum(dt[7:]))
        for field,value in times.items():
            series[name,method,field][trial]=value
    names=sorted({x[0] for x in blocks})
    check(len(names),40)
    balance(blocks,names,methods)
    sections=[(names,summary["panel"])]
    sections.extend(([n for n in names if n.split(".")[-1]==tag],res) for tag,res in summary["tracks"].items())
    check(len(sections),6)
    for group,out in sections:
        check(out["n"],len(group))
        for m in methods:
            bodies=[data["plans"][n+"/"+m] for n in group]
            metrics=out["work"][m]
            for k in bodies[0]["work"]:
                check(metrics[k],sum(x["work"][k] for x in bodies))
            check(metrics["slots"],sum(b["final"]["live"]+(b["final"]["roots"] if m=="confluence" else 0) for b in bodies))
            if m!="confluence":
                check(int(metrics["suffix"]),sum(int(b["suffix"]) for b in bodies))
        for field in times:
            sums={}
            for m in methods:
                values=[list(series[n,m,field].values()) for n in group]
                sums[m]=sum(map(median,values))
                check(out[field][m],sums[m])
                for n,v in zip(group,values,strict=True):
                    check(summary["detail"][n]["medians"][m][field],distribution(v))
            for m in methods:
                check(out[field]["ratio"][m],sums[m]/sums["weave"])
                ratios=[median(series[n,m,field][j]/series[n,"weave",field][j] for j in range(8)) for n in group]
                check(out[field]["wins"][m],sum(r>1 for r in ratios))
                for k,v in distribution(ratios).items():
                    check(out[field]["paired"][m][k],v)
    check(sizes["digest"],heap["digest"])
    check(heap["data"]["ledger"],ledger["digest"])
    trials=heap["data"]["rows"]
    check(Counter(x["method"] for x in trials),Counter({m:4 for m in methods}))
    for m in methods:
        for metric in ["heapUsed","external","rss","arrayBuffers"]:
            for k,a,b in [("retained","retained","initial"),("released","retained","released"),("drift","released","initial")]:
                v=[x[a][metric]-x[b][metric] for x in trials if x["method"]==m]
                check(sizes["summary"][m][metric][k],distribution(v))
    check(live["digest"],one["digest"])
    check(live["data"]["machine"],data["machine"] if data["measured"] else None)
    groups=defaultdict(list)
    costs=defaultdict(list)
    check(len(live["data"]["rows"]),288)
    for r in live["data"]["rows"]:
        n,m=r["key"].split("/")
        groups[n,r["trial"]].append(m)
        if r["trial"]>=0:
            costs[n,m].append(r["ns"])
    panels=[n for n in names if n.endswith(".live")]
    balance(groups,panels,["confluence","weave","dense","auto"])
    for m,item in one["scored"].items():
        check(item["sum"],sum(median(costs[n,m]) for n in panels))
    print("Independent timing, order, work, heap and live checks passed")


if __name__=="__main__":
    inspect(*(json.loads(Path(p).read_text()) for p in sys.argv[1:]))
