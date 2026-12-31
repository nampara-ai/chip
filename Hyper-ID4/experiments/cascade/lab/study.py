import json
import subprocess
import sys
from collections import Counter
from copy import deepcopy
from hashlib import sha256

from generate import FAMILIES, image, control, stream
from reference import HERE, Model, machine, reference, snapshot, require, encode, matches

MAX=1<<48
ROUNDS=1<<40


def verify_row(board, model, j, x, invert):
    start=deepcopy(model.start)
    rows=model.meta["rows"]
    row=rows[j]
    start["ram"][row["digit"]]=x
    start["regs"]^=15*invert
    start["flags"]^=15*invert
    cpu=machine(start)
    cpu.pc=row["start"]%256
    successor=rows[j+1]["start"]%256 if not row["last"] else -1
    dev=board["devices"][0]
    counts=[0]*len(board["wires"])
    steps=0
    while steps<256:
        op=dev["rom"][cpu.pc]
        cpu.step(op)
        steps+=1
        if op>>4==12:
            bits=sum(1<<k for k,w in enumerate(dev["watches"]) if matches(cpu,op,w))
            for k,w in enumerate(board["wires"]):
                counts[k]+=int(bool(bits&int(w["trigger"])))
        if cpu.pc in (successor,start["pc"]):
            break
    d=model.tables[j].powers[0][x]
    final=deepcopy(start)
    final["pc"]=successor if d[1] else start["pc"]
    final["ram"][row["digit"]]=d[0]
    final["flags"]=d[8]
    final["regs"]=(start["regs"]&65520)|d[7]
    wanted=[0]*len(counts)
    wanted[j]=wanted[-1]=d[3]
    wanted[-4:-1]=list(d[4:7])
    require(steps==d[2] and snapshot(cpu)==final and counts==wanted,
            row,x,d,steps,snapshot(cpu),final,counts,wanted)


def orbit(table):
    seen={}
    events=[]
    u=table.start
    while u not in seen:
        seen[u]=len(events)
        d=table.powers[0][u]
        events.append(d[1])
        u=d[0]
    start=seen[u]
    return [start,len(events)-start,sum(events[start:])]


def analytic(seed,family,i,stats):
    board,states,meta=image(seed,family,i)
    rng=stream(seed,f"{family}/budgets",i)
    spec=dict(board=board,positive=True,family=family,index=i,queries=[])
    expected=[]
    facts=[]
    for revision,start in enumerate(states):
        model=Model(board,start,meta)
        profiles=[orbit(table) for table in model.tables]
        if family in ("dense","public"):
            require(all(t==0 and period==16 for t,period,_ in profiles))
            require(all(events%2==1 for _,_,events in profiles[:-1]))
            if family=="dense" and revision==0:
                require(min(row[2] for row in profiles[:-1])>=3)
        if family=="transient":
            require(profiles[0][0]>0)
        for j in range(len(model.tables)):
            for x in range(16):
                for invert in (0,1):
                    verify_row(board,model,j,x,invert)
                    stats["row_checks"]+=1
        budgets=[("rounds",4096),("rounds",0),("rounds",1),("rounds",ROUNDS-1),("rounds",ROUNDS)]
        first=model.boundary(1)[0]
        t0=model.boundary((1<<35)+rng.randrange(1<<30))[0]
        for t in (0,1,first-1,first,first+1,512,(1<<32)-1,1<<32,(1<<32)+1,
                  t0-1,t0,t0+1,MAX-1,MAX):
            budgets.append(("clocks",t))
        if family=="public":
            require(model.boundary((1<<36)-1)[1]==0 and model.boundary(1<<36)[1]==1)
            hit,n,partial=model.request(None,1<<36,stats["tail"])
            require(n==(1<<36)-1 and int(hit["hits"][0])==1<<63|1<<9)
            budgets += [("clocks",hit["elapsed"]+k) for k in (-1,0,1)]
            budgets += [("rounds",(1<<36)+k) for k in (-1,0,1)]
        for h,(kind,n) in enumerate(budgets):
            clocks,rounds=(n,None) if kind=="clocks" else (None,n)
            result,done,tail=model.request(clocks,rounds,stats["tail"])
            query=dict(states=[start],kind=kind,n=n,revision=revision,sentinel=h==0)
            if result["elapsed"]<=512:
                full=reference(board["devices"],board["wires"],[start],result["elapsed"],stats["scalar"])
                require(full==result,query,result,full)
            if kind=="clocks" and n==MAX and family!="public":
                prefix=model.boundary((1<<34)+rng.randrange(1<<26))[0]
                query["split"]=prefix
            spec["queries"].append(query)
            expected.append((result,done,tail))
        facts.append(dict(orbit=profiles,full=model.boundary(ROUNDS)[0],visits=model.boundary(ROUNDS)[3],
                          address=start["pc"],gaps=[r["gap"] for r in meta["rows"]]))
    spec["queries"].append(spec["queries"][0])
    expected.append(expected[0])
    return spec,expected,facts


def near(seed,i,stats):
    board,states=control(seed,i)
    spec=dict(board=board,positive=False,family="control",index=i,queries=[])
    expected=[]
    for j,s in enumerate(states):
        for n in (0,1,9,97,511):
            spec["queries"].append(dict(states=[s],kind="clocks",n=n,revision=j,sentinel=False))
            expected.append((reference(board["devices"],board["wires"],[s],n,stats["scalar"]),None,None))
    return spec,expected,None


def check(row, expected, fast):
    reply,rounds,partial=expected
    require(row["reply"]==reply,row["reply"],reply)
    if fast:
        require(row["mode"]=="cascade" and row["rounds"]==rounds and row["partial"]==partial)
        require(row["folded"]+row["steps"]==reply["elapsed"])


def corrupt(row,expected):
    n=0
    for key in ("elapsed","counts","states","hits","rounds","partial","steps"):
        bad=deepcopy(row)
        if key=="counts":
            bad["reply"]["counts"][-1]+=1
        elif key=="states":
            bad["reply"]["states"][0]["flags"]^=8
        elif key=="hits":
            bad["reply"]["hits"][0]=str(int(bad["reply"]["hits"][0])^1<<63)
        elif key=="elapsed":
            bad["reply"][key]+=1
        else:
            bad[key]+=1
        try:
            check(bad,expected,True)
        except ValueError:
            n+=1
        else:
            raise RuntimeError(key)
    return n


def run(seed,dev=False):
    require(len(seed)==64 and all(c in "0123456789abcdef" for c in seed))
    stats=dict(scalar=Counter(),tail=Counter(),row_checks=0)
    cases=[analytic(seed,f,i,stats) for f in FAMILIES for i in range(8)]
    cases += [near(seed,i,stats) for i in range(15)]
    specs=[s for s,_,_ in cases]
    require(len({bytes(s["board"]["devices"][0]["rom"]) for s in specs})==len(specs))
    records=dict(seed=seed,refs=stats,programs=len(specs),input_sha256=sha256(encode(specs)).hexdigest(),
                 expected_sha256=sha256(encode([e for _,e,_ in cases])).hexdigest())
    if dev:
        return records
    answers=json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(specs),timeout=180))
    require(len(answers)==len(cases))
    records.update(checked=Counter(),families={},diagnostics=[],refusals=[])
    for (spec,expected,facts),rows in zip(cases,answers,strict=True):
        family=spec["family"]
        first=spec["positive"]
        counts=records["families"].setdefault(family,Counter())
        counts["programs"]+=1
        for idx,(row,query,answer) in enumerate(zip(rows,spec["queries"],expected,strict=True)):
            if row is None:
                records["refusals"].append([family,spec["index"],idx])
                continue
            fast=row["mode"]=="cascade"
            check(row,answer,fast and first)
            counts["compared"]+=1
            counts["cascade"]+=int(fast)
            counts["other"]+=int(not fast)
            for tag,flag in (("public",int(answer[0]["hits"][0])>0),
                             ("maximum_rounds",query["kind"]=="rounds" and query["n"]==ROUNDS),
                             ("maximum_clock",query["kind"]=="clocks" and query["n"]==MAX),
                             ("split","split" in query),("inversion",query["kind"]=="rounds")):
                counts[tag]+=int(flag)
            if first and fast:
                counts["folded_queries"]+=int(row["folded"]>0)
                if query["sentinel"]:
                    records["checked"]["corruptions"]+=corrupt(row,answer)
            records["checked"]["direct"]+=1
        if first:
            records["diagnostics"].append(dict(family=family,program=spec["index"],facts=facts))
    records["reply_sha256"]=sha256(encode([[r["reply"] if r else None for r in rs] for rs in answers])).hexdigest()
    require(records["families"]["control"]["other"]>0)
    return records


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1],sys.argv[2:]==["dev"]),sort_keys=True,indent=2))
