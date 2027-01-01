from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from statistics import median
import sys


sys.path.insert(0,str(Path(__file__).resolve().parents[2]/"weave/bench"))
from audit import check,distribution,balance


def fingerprint(x):
    return sha256(json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()).hexdigest()


def examine(ledger,summary,heap=None,sizes=None):
    data=ledger["data"]
    check(fingerprint(data),ledger["digest"])
    check(summary["digest"],ledger["digest"])
    check(summary["machine"],data["machine"])
    check(summary["calls"],48*4*9*18)
    if heap:
        methods=["weave","auto","control","steward"]
        versions=methods+["noProjection","fixed","bothOff"]
    else:
        methods=versions=["bothOff","fixed","noProjection","steward"]
    check(summary["checks"],48*len(versions)*18)
    check(data["methods"],methods)
    names=data["ids"]
    check(len(names),48)
    check(len(set(names)),48)
    check(len(data["rows"]),48*4*9)
    order=defaultdict(list)
    times=defaultdict(dict)
    for i,j,t,a,b,c,d in data["rows"]:
        check(0<=i<48 and 0<=j<4 and -1<=t<8 and 0<a<b<c<d,True)
        order[i,t].append(methods[j])
        if t==-1:
            continue
        dt=[a,b-a,c-b,d-c]
        for k,n in dict(construction=a,first=sum(dt[:2]),lastThree=dt[-1],total=sum(dt)).items():
            times[i,methods[j],k][t]=n
    balance(order,range(48),methods)
    panel=summary["panel"]
    check(sorted(panel),sorted(["original","live","flight","pressure","rewind","fork","churn"]))
    check(sorted(summary["rows"]),sorted(versions))
    for tag,target in panel.items():
        group=[i for i,n in enumerate(names) if (not n.endswith(".churn") if tag=="original" else n.endswith("."+tag))]
        check(len(group),40 if tag=="original" else 8)
        check(target["episodes"],len(group))
        for k in ("construction","first","lastThree","total"):
            totals={m:sum(median(times[i,m,k].values()) for i in group) for m in methods}
            check(totals,target[k]["ns"])
            for m in methods:
                check(target[k]["ratio"][m],totals[m]/totals["steward"])
                if k=="total":
                    paired=[median(times[i,m,k][t]/times[i,"steward",k][t] for t in range(8)) for i in group]
                    check(target["paired"][m],dict(distribution(paired),wins=sum(v>1 for v in paired)))
        if not heap:
            effects=target["effects"]
            costs=target["total"]["ns"]
            for key,a,b in [("p0","bothOff","fixed"),("a0","bothOff","noProjection"),("a1","fixed","steward"),("p1","noProjection","steward")]:
                part=effects[key]
                check(part["saved"],costs[a]-costs[b])
                check(part["ratio"],costs[a]/costs[b])
                paired=[median(times[i,a,"total"][t]/times[i,b,"total"][t] for t in range(8)) for i in group]
                check(part["paired"],distribution(paired))
                check(part["wins"],sum(r>1 for r in paired))
            half=(costs["bothOff"]-costs["fixed"]-costs["noProjection"]+costs["steward"])/2
            check(effects["projection"],effects["p0"]["saved"]-half)
            check(effects["adaptive"],effects["a0"]["saved"]-half)
            check(effects["interaction"],-2*half)
            check(effects["net"],effects["adaptive"]+effects["projection"])
        for m in versions:
            rows=summary["rows"][m]
            check(len(rows["values"]),48)
            sums=defaultdict(int)
            for i in group:
                row=dict(zip(rows["columns"],rows["values"][i],strict=True))
                check(all(type(x) is int and x>=0 for x in row.values()),True)
                check(row["inside"]<=row["joins"]<=18,True)
                check(row["endBuilt"]<=row["built"],True)
                check(row["endRestored"]<=min(3,row["restored"]),True)
                check(row["roots"]<=8 and row["roots"]<=row["slots"]<=row["peak"]<=4096,True)
                if not heap or m in versions[3:]:
                    check(row["admit"]+row["bypass"]+row["resident"]+row["dense"],18)
                    check(row["anchors"]+row["interior"]+row["dense"]<=18,True)
                for key,value in row.items():
                    sums[key]+=value
            check(dict(sums),target["work"][m])
    if not heap:
        return
    h=heap["data"]
    check(fingerprint(h),heap["digest"])
    check(h["ledger"],ledger["digest"])
    check(sizes["digest"],heap["digest"])
    check(h["fields"],["heapUsed","external","arrayBuffers","rss"])
    check([x["method"] for x in h["rows"]],[methods[(a+b)%4] for a in range(4) for b in range(4)])
    for m in methods:
        samples=[x for x in h["rows"] if x["method"]==m]
        for x in samples:
            check(x["slots"],sum(panel[tag]["work"][m]["slots"] for tag in ("original","churn")))
            check(x["machine"],data["machine"])
        for i,k in enumerate(h["fields"]):
            for key,a,b in [("retained","retained","initial"),("released","retained","released"),("drift","released","initial")]:
                check(sizes["output"][m][k][key],distribution([x[a][i]-x[b][i] for x in samples]))


def burst(ledger,result,machine):
    d=ledger["data"]
    check(fingerprint(d),ledger["digest"])
    check(result["digest"],ledger["digest"])
    check(d["machine"],machine)
    methods=["scalar","steward","auto","prior"]
    check(d["choices"],methods)
    check(len(d["rows"]),80*4*9)
    check(len(set(d["ids"])),80)
    check(result["calls"],24480)
    check(len(result["paths"]),80)
    order=defaultdict(list)
    times=defaultdict(dict)
    for i,j,t,n in d["rows"]:
        check(0<=i<80 and 0<=j<4 and -1<=t<8 and type(n) is int and n>0,True)
        order[i,t].append(methods[j])
        if t>=0:
            times[i,methods[j]][t]=n
    balance(order,range(80),methods)
    check(len(result["panel"]),11)
    for tag,v in result["panel"].items():
        ids=[i for i,n in enumerate(d["ids"]) if tag=="all" or n.endswith("."+tag)]
        check(len(ids),80 if tag=="all" else 8)
        check(v["episodes"],len(ids))
        calls=0
        for i in ids:
            uses=int(d["ids"][i].split(".")[-1])
            calls+=uses
            for m,p in result["paths"][i].items():
                check(len(p),uses)
                check(set(p)<=set("sc"),True)
            check(result["paths"][i]["scalar"],"s"*uses)
            check(result["paths"][i]["steward"],"c"*uses)
        check(v["requests"],calls)
        costs={(i,m):median(times[i,m].values()) for i in ids for m in methods}
        check(v["ns"],{m:sum(costs[i,m] for i in ids) for m in methods})
        def forced(i):
            return "scalar" if costs[i,"scalar"]<=costs[i,"steward"] else "steward"
        base=sum(costs[i,forced(i)] for i in ids)
        check(v["best"],base)
        for m in ("auto","prior"):
            p=v["compare"][m]
            check(p["relative"],v["ns"][m]/base)
            extra=[costs[i,m]-costs[i,forced(i)] for i in ids]
            check(p["excess"],sum(extra))
            check(p["positive"],sum(x for x in extra if x>0))
            paths=[result["paths"][i][m] for i in ids]
            check(p["dense"],sum(x.count("s") for x in paths))
            check(p["mixed"],sum(len(set(x))==2 for x in paths))
            correct=sum((x[0]=="s")==(forced(i)=="scalar") for i,x in zip(ids,paths,strict=True))
            check(p["firstCorrect"],correct)
            ratios=[median(times[i,m][t]/times[i,forced(i)][t] for t in range(8)) for i in ids]
            check(p["paired"],distribution(ratios))
            check(p["wins"],sum(q<1 for q in ratios))


if __name__=="__main__":
    args=[json.loads(Path(f).read_text()) for f in sys.argv[1:]]
    if len(args)==4:
        args=[args[0]["ledger"],args[0]["result"],args[1]["heap"],args[1]["memory"],args[2]["ledger"],args[2]["result"],args[3]["ledger"],args[3]["result"]]
    burst(*args[4:6],args[0]["data"]["machine"])
    examine(*args[6:])
    for key in ("inputs","machine","ids"):
        check(args[6]["data"][key],args[0]["data"][key])
    for m,row in args[7]["rows"].items():
        check(row,args[1]["rows"][m])
    check(args[6]["data"]["commits"][3::4],args[0]["data"]["commits"][3::4])
    args=args[:4]
    examine(*args)
    for idx,key in [(1,"panel"),(3,"output")]:
        if idx==1:
            row=args[idx][key]["original"]["total"]["ns"]
            field="steward"
        else:
            row=args[idx][key]["auto"]["heapUsed"]["retained"]
            field="median"
        row[field]+=1
        try:
            examine(*args)
        except ValueError:
            pass
        else:
            raise ValueError("damaged summary accepted")
        row[field]-=1
    print("Independent balance, timing, work, heap, factorial effects, burst regret and two mutation checks passed")
