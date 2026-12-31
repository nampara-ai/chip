import json
from hashlib import sha256
from copy import deepcopy
from collections import Counter
import subprocess
import sys

from generate import image, stream, FAMILIES
from truth import HERE, Truth, Scalar, require, encode, reference, row, put


def normalize(answer):
    return dict(states=answer["states"],hits=answer["hits"],elapsed=str(answer["elapsed"]),counts=list(map(str,answer["counts"])))


def contrast(board,meta,state,stats):
    g = meta["groups"][0]
    mask,h = state["regs"]>>12,(state["regs"]>>8)&15
    seeds = [(13^mask,((v-h)&15)^mask) for v in (0,2)]
    values = seeds.copy()
    for depth in range(1,257):
        left,right = [row(g,state["regs"],pair) for pair in values]
        values = [left[0],right[0]]
        if depth==1:
            require(left[0][0]!=right[0][0] and left[1]==right[1]==1)
        if left[-1]!=right[-1]:
            break
    require(depth<=16 and depth>1)
    cases = []
    results = []
    for pair in seeds:
        changed = deepcopy(state)
        put(g,changed,pair)
        model = Truth(board,changed,meta)
        first = model.prefix(1)[0]
        later = model.prefix(depth)[0]
        slots = []
        for n,t in [(1,first),(depth,later)]:
            ans = reference(board["devices"],board["wires"],[changed],t,stats["scalar"])
            require(ans==model.request("measure",n,stats["tail"])[0])
            cases.append((dict(start=changed,n=str(n),mode="measure",wide=False),(normalize(ans),n,0)))
            slots.append(ans)
        results.append([slots[0]["states"][0]["ram"][g["digits"][0]],slots[1]["counts"][1]])
    require(results[0][0]!=results[1][0] and abs(results[0][1]-results[1][1])==1)
    return cases,dict(seeds=seeds,first_digit_then_visits=results,round=depth)


def positive(seed,fam,i,stats):
    board,states,meta = image(seed,fam,i)
    rng = stream(seed,f"probes/{fam}",i)
    tests,notes = [],[]
    for state in states:
        model = Truth(board,state,meta)
        scalar = Scalar(board,meta,state)
        profiles = [tab.profile() for tab in model.blocks]
        if fam in ("full","public"):
            require(all(mu==0 and length==256 and fired==16 for mu,length,_,fired in profiles))
            require(all(cont%2 for _,_,cont,_ in profiles[:-1]))
            require(model.prefix(1<<64)[3][0][0]==model.blocks[0].start)
            require(all(r[0]==tab.start for r,tab in zip(model.prefix(1<<64)[3],model.blocks,strict=True)))
        for j,tab in enumerate(model.blocks):
            width = len(tab.start)
            for n,key in enumerate(rng.sample(range(16**width),64)):
                old = tuple(key>>(4*k)&15 for k in range(width))
                scalar.check(j,old,tab.entry(old,0),n%2)
                stats["scalar_rows"] += 1
        note = dict(profiles=profiles,entry=state["pc"],full_clock=model.prefix(1<<40)[0],
                    visits=model.prefix(1<<40)[2],exits=[g["ops"][-1]["end"]%256 for g in meta["groups"]])
        first = model.prefix(1)[0]
        boundary = model.prefix((1<<32)+rng.randrange(1<<29))[0]
        long = (1<<100)+rng.getrandbits(97)
        visits = [4096,0,1,(1<<40)-1,1<<40,1<<64,long]
        clocks = [0,1,first-1,first,first+1,257,1024,boundary-1,boundary,boundary+1,
                  (1<<48)-1,1<<48,long,model.prefix(long)[0]-1,model.prefix(long)[0]+1]
        if fam=="public":
            hit,n,_ = model.request("measure",1<<64,stats["tail"])
            stamp = hit["elapsed"]
            require(int(hit["hits"][0])==int(board["devices"][0]["publish"])!=0)
            visits += [n,n+1,n+2]
            clocks += [stamp-1,stamp,stamp+1]
            note.update(first_hit=stamp,hit_round=n+1)
        for mode,targets in [("measure",visits),("run",clocks)]:
            for idx,target in enumerate(targets):
                wide = target>(1<<(40 if mode=="measure" else 48))
                query = dict(mode=mode,n=str(target),wide=wide,start=state)
                if mode=="measure" and idx==0:
                    query["init"] = True
                if fam=="full" and target==1<<64:
                    query["orbit"] = True
                    note["period_clocks"] = model.prefix(1<<64)[0]
                answer,done,partial = model.request(mode,target,stats["tail"])
                if answer["elapsed"]<=1024:
                    check = reference(board["devices"],board["wires"],[state],answer["elapsed"],stats["scalar"])
                    require(check==answer,check,answer)
                if fam!="public" and mode=="run" and target in (1<<48,long):
                    query["split"] = str(model.prefix((1<<34)+rng.randrange(1<<32))[0])
                tests.append((query,(normalize(answer),done,partial)))
        if fam=="full":
            extra,note["intervention"] = contrast(board,meta,state,stats)
            tests.extend(extra)
        notes.append(note)
    tests.append(tests[0])
    return dict(board=board,queries=[q for q,_ in tests]),[a for _,a in tests],notes


def negative(seed,i,stats):
    b,states,_ = image(seed,"control",i)
    tests = []
    for s in states:
        for n in (0,1,9,73,511):
            answer = reference(b["devices"],b["wires"],[s],n,stats["scalar"])
            tests.append((dict(start=s,n=str(n),mode="run",wide=False),(normalize(answer),None,None)))
    return dict(board=b,queries=[q for q,_ in tests]),[a for _,a in tests],[]


def score(r,oracle):
    answer,rounds,partial = oracle
    require(r["reply"]==answer,r["reply"],answer)
    if rounds is not None:
        require(r["mode"]=="feedback" and int(r["rounds"])==rounds and int(r["partial"])==partial,r)
        require(int(r["folded"])+int(r["steps"])==int(answer["elapsed"]))
        require(int(r["steps"])<=partial if r["method"]=="renewal" else int(r["steps"])==partial)
    if "orbit" in r:
        require(int(r["orbit"]["ramPeriod"])==int(r["orbit"]["period"])==1<<64)
        require(int(r["orbit"]["clocks"])==int(answer["elapsed"]) and r["orbit"]["counts"]==answer["counts"])


def mutate(r,target):
    checks = 0
    for key in ("elapsed","counts","pc","regs","flags","ram","hits","rounds","steps","folded","partial"):
        wrong = deepcopy(r)
        ans = wrong["reply"]
        if key=="counts":
            ans["counts"][0] = str(int(ans["counts"][0])+1)
        elif key=="elapsed":
            ans[key] = str(int(ans[key])+1)
        elif key=="hits":
            ans["hits"][0] = str(int(ans["hits"][0])^(1<<63))
        elif key in ("flags","regs","pc"):
            ans["states"][0][key] ^= 1
        elif key=="ram":
            ans["states"][0]["ram"][0] ^= 1
        else:
            wrong[key] = str(int(wrong[key])+1)
        try:
            score(wrong,target)
        except ValueError:
            checks += 1
        else:
            raise RuntimeError(key)
    return checks


def exhaustive():
    board,states,meta = image("0"*64,"full",0)
    g = meta["groups"][0]
    gate = board["devices"][0]["watches"][g["watch"]]
    checks = Counter()
    for mask in range(2,16,2):
        for h in range(7,16,2):
            for bit in (0,2):
                gate["regs"][1] = g["bit"] = bit
                state = dict(states[0],regs=mask*4096+h*256+48)
                table = Truth(board,state,meta).blocks[0]
                require(table.profile()==[0,256,3*h,16])
                _,witness = contrast(board,meta,state,dict(scalar=Counter(),tail=Counter()))
                checks[witness["round"]] += 1
    return checks


def study(seed,oracle_only=False):
    require(len(seed)==64 and all(c in "0123456789abcdef" for c in seed))
    stats = dict(scalar=Counter(),tail=Counter(),scalar_rows=0)
    groups = [(fam,i) for fam in FAMILIES for i in range(8)]+[("control",j) for j in range(12)]
    cases = [(negative(seed,i,stats) if fam=="control" else positive(seed,fam,i,stats)) for fam,i in groups]
    specs = [spec for spec,_,_ in cases]
    require(len(set(bytes(s["board"]["devices"][0]["rom"]) for s in specs))==len(cases))
    out = dict(seed=seed,programs=len(cases),checks=stats,finite_controls=exhaustive(),input_sha256=sha256(encode(specs)).hexdigest(),
               expected_sha256=sha256(encode([e for _,e,_ in cases])).hexdigest())
    if oracle_only:
        return out
    observed = json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(specs),timeout=180))
    out.update(answer_sha256=sha256(encode(observed)).hexdigest(),families={},suppressed=[],diagnostics=[],mutations=0)
    for (family,i),(spec,expected,notes),rows in zip(groups,cases,observed,strict=True):
        counts = out["families"].setdefault(family,Counter())
        counts["programs"] += 1
        for idx,(q,ans,r) in enumerate(zip(spec["queries"],expected,rows,strict=True)):
            if r is None:
                out["suppressed"].append([family,i,idx])
                continue
            score(r,ans)
            counts["direct"] += 1
            counts[r.get("method","fallback")] += 1
            counts["inverse"] += q["mode"]=="measure"
            counts["splits"] += "split" in q
            counts["wide"] += q["wide"]
            counts["public"] += int(ans[0]["hits"][0])!=0
            if "orbit" in q:
                require("orbit" in r)
                counts["orbits"] += 1
            if "probes" in r:
                counts["max_probes"] = max(r["probes"],counts["max_probes"])
            if q.get("init"):
                out["mutations"] += mutate(r,ans)
        if notes:
            out["diagnostics"].append(dict(family=family,index=i,inputs=notes))
    require(out["families"]["control"]["fallback"]>0 and not out["suppressed"])
    return out


if __name__=="__main__":
    print(json.dumps(study(sys.argv[1],sys.argv[2:]==["oracle"]),indent=2,sort_keys=True))
