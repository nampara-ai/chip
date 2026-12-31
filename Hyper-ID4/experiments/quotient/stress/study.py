from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
import subprocess
import sys
from images import FAMILIES, image, require, stream
from scalar import ROOT, Orbit
from campaign import encode, reference


def audit_layout(stages, witness, family, reply):
    d = stages[witness["live"]]
    classes = 2 if family != "payload" else len({v*(8>>witness["bit"])%16 for v in d["carry"].values()})
    row_count = 16*(15+classes)
    product, masks = 1, {}
    for i, stage in enumerate(stages):
        if reply:
            cell = reply["stages"][i]
            require((cell["digit"], cell["pc"]) == (stage["d"], stage["pc"]))
            require(int(cell["product"]) == product)
            require(cell["rows"] == cell["classes"] == 16*(classes if i==15 else 1))
            require(cell["independent"] == (0 if i==15 else 16))
            require(cell["branches"] == (16 if i==15 else 0))
            require(len(cell["domains"]) == 16 and cell["domains"][stage["d"]]==65535)
            require(all(cell["domains"][k] == v for k,v in masks.items()))
        if i<15:
            masks[stage["d"]] = sum(1<<x for x in stage["carry"].values())
            product *= len(stage["carry"])
    require(product > 32 and 16*product > row_count)
    if reply:
        require(int(reply["peak"]) == product and reply["rows"] == reply["classes"] == row_count and len(reply["stages"]) == 16)
    return dict(classes=classes, peak=product, rows=row_count)


def probes(sims, stages, witness):
    a,b,d = sims[:3]
    first = a.first
    require(first == b.first == d.first)
    def changed(x,y):
        require(all(x[key] == y[key] for key in ("pc","regs","flags")))
        return [j for j in range(16) if x["ram"][j]!=y["ram"][j]]
    for other,key in ((b,"live"),(d,"dead")):
        difference = stages[witness[key]]["d"]
        require(changed(a.base, other.base) == [difference])
        require((a.base["ram"][difference]^other.base["ram"][difference]).bit_count()==1)
        require(changed(a.query("run",first-1)["states"][0],other.query("run",first-1)["states"][0])==[difference])
    root = stages[0]["d"]
    for key,n in [("run", first),("measure",1)]:
        q = a.query(key,n)
        require(q == d.query(key,n))
        left, right = q["states"][0], b.query(key,n)["states"][0]
        require(changed(left,right) == [root])
        require(left["ram"][root] == witness["root"] and right["ram"][root] == witness["root"]^8)
    q = [m.query("measure",2) for m in (a,b,d)]
    require(q[0] == q[2] and q[0]["elapsed"] < q[1]["elapsed"])
    return q[1]["elapsed"]-q[0]["elapsed"]


def budgets(m, rand):
    calls = []
    def add(kind, n):
        entry = (kind,str(n))
        if n>=0 and entry not in calls:
            calls.append(entry)
    for n in (0, 1, 5, m.first-1, m.first, m.first+1, rand.randrange(8192), (1<<48)-1, 1<<48):
        add("run",n)
    for n in (0, 1, 2, len(m.records)-1,len(m.records),1<<40):
        add("measure",n)
    if not m.stop:
        index = next(i for i,c in enumerate(m.clocks) if c>=m.first)
        return_at = m.clocks[index]
        for n in (return_at-1,return_at,return_at+1):
            add("run",n)
        laps = (1<<384)+rand.getrandbits(122)
        for offset in (-1,0,1):
            add("measureBig",m.offset+m.size*laps+offset)
            add("runBig",m.clocks[m.offset]+m.duration*laps+offset)
    for kind in ("measureBig","runBig"):
        add(kind,(1<<1024)+rand.getrandbits(768))
        add(kind,10**64)
    return calls


def convert(raw):
    return dict(raw,elapsed=str(raw["elapsed"]),rounds=str(raw["rounds"]),
                partial=str(raw["partial"]),counts=list(map(str,raw["counts"])))


def damaged(raw, truth):
    errors = 0
    for k in ("elapsed","rounds","partial"):
        v = dict(raw)
        v[k]=str(int(v[k])^1)
        require(convert(v)!=truth)
        errors+=1
    for k in ("counts","hits"):
        for j in range(len(raw[k])):
            v=deepcopy(raw)
            v[k][j]=str(int(v[k][j])^(1<<63 if k=="hits" else 1))
            require(convert(v)!=truth)
            errors+=1
    for k in ("pc","regs","flags","ram"):
        for j in range(16 if k=="ram" else 1):
            v=deepcopy(raw)
            s=v["states"][0]
            if k=="ram":
                s[k][j]^=1
            else:
                s[k]^=1
            require(convert(v)!=truth)
            errors+=1
    return errors


def witnesses(board, m, w, stages, family, audit):
    states, answers = [], []
    stage = stages[w["live"]]
    values = {}
    mask = w["gate"]
    match = board["devices"][0]["watches"][17]["ram"][0][-1]
    for x,y in stage["carry"].items():
        key = (y*(8>>w["bit"]))%16 if family=="payload" else ((y^match)&mask)==0
        values.setdefault(key,x)
    seen = set()
    ticks = m.records[1]["elapsed"]
    for top in range(16):
        for x in values.values():
            s = deepcopy(m.base)
            s["ram"][stage["d"]] = x
            s["ram"][stages[-1]["d"]] = top
            result = reference(board["devices"],board["wires"],[s],ticks,audit)
            require(result["states"][0]["pc"] == s["pc"] and result["elapsed"] == ticks)
            key = encode(result)
            require(key not in seen)
            seen.add(key)
            states.append(s)
            answers.append(result)
    require(len(states)==16*audit_layout(stages,w,family,None)["classes"])
    return states,answers


def audit_diagram(board, stages, witness, family, report):
    stage=stages[witness["live"]]
    mask=witness["gate"]
    match=board["devices"][0]["watches"][17]["ram"][0][-1]
    labels={}
    require(len(report["routing"])==16)
    for top,r in enumerate(report["routing"]):
        require(r["test"]==stage["d"] and len(r["children"])==16)
        for v,ref in enumerate(r["children"]):
            if v not in stage["carry"].values():
                require(ref is None)
                continue
            signal=(v*(8>>witness["bit"]))%16 if family=="payload" else ((v^match)&mask)==0
            require(type(ref)==int and labels.setdefault((top,signal),ref)==ref)
    require(sorted(labels.values())==list(range(report["stages"][-1]["classes"])))


def study(seed, oracle):
    require(len(seed)==64 and all(c in "0123456789abcdef" for c in seed))
    boards, refs, seen, recorded = [], [], set(), []
    scalar, audit = Counter(), Counter()
    for family in FAMILIES:
        for i in range(8):
            rand = stream(seed,"budget/"+family,i)
            b,p,s,stages,w = image(seed,family,i)
            code=bytes(b["devices"][0]["rom"])
            require(code not in seen)
            seen.add(code)
            sims=[Orbit(b,state,scalar) for state in s]
            gap=probes(sims,stages,w)
            for board, models in [(b,sims),(p,[Orbit(p,s[3],scalar)])]:
                tasks=[]
                expected_answers=[]
                for m in models:
                    calls=budgets(m,rand)
                    tasks.append(dict(state=m.base,requests=calls))
                    expected_answers.append([convert(m.query(k,int(n))) for k,n in calls])
                inputs, extra = witnesses(b,sims[0],w,stages,family,audit) if board is b else ([],[])
                boards.append(dict(board=board,profiles=tasks,witnesses=inputs))
                refs.append((family,i,expected_answers,stages,w,extra))
            recorded.append(dict(family=family,index=i,witness=w,tick_gap=gap,
                      first=sims[0].first,periods=[m.size for m in sims],prefixes=[m.offset for m in sims]))
    responses = [None]*len(boards) if oracle else json.loads(subprocess.check_output(
        ["node", ROOT/"run.js"],input=encode(boards)))
    scores=Counter()
    detail={}
    digest=sha256()
    for task,meta,out in zip(boards,refs,responses,strict=True):
        f,i,wants,stages,w,extra = meta
        if not oracle:
            audit_diagram(task["board"],stages,w,f,out["report"])
            require(extra==out["witnesses"],f,i,"class witness")
        digest.update(encode(extra)+b"\n")
        layout=audit_layout(stages,w,f,None if oracle else out["report"])
        recorded[FAMILIES.index(f)*8+i].update(layout)
        family=detail.setdefault(f,Counter())
        for j,(cfg,truths) in enumerate(zip(task["profiles"],wants,strict=True)):
            count=Counter(profiles=1)
            raw=out["results"][j] if not oracle else [None]*len(truths)
            for (kind,n),truth,reply in zip(cfg["requests"],truths,raw,strict=True):
                digest.update(encode(truth)+b"\n")
                if not oracle:
                    require(convert(reply)==truth,f,i,j,kind,n,reply,truth)
                    if kind=="run" and int(n)==1<<48:
                        count["damaged"]+=damaged(reply,truth)
                count["answers"]+=1
                count["wide"]+=kind.endswith("Big")
                count["partial"]+=truth["partial"]!="0"
                if truth["hits"]!=["0"]:
                    require(truth["hits"]==[str((1<<63)|(1<<16))])
                    count["ties"]+=1
            scores.update(count)
            family.update(count)
        if not oracle:
            require(len(out["results"])==len(wants))
    return dict(seed=seed,images=len(seen),image_hash=sha256(b"".join(sorted(seen))).hexdigest(),
                engine=sha256(encode(responses)).hexdigest(),stimuli=sha256(encode(boards)).hexdigest(),
                reference=digest.hexdigest(),scalar=scalar,witnesses=audit,summary=scores,families=detail,entries=recorded)


if __name__=="__main__":
    print(json.dumps(study(sys.argv[1],sys.argv[2:]==["oracle"]),sort_keys=True,indent=2))
