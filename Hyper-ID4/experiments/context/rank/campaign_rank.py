import hashlib
import json
import subprocess
import sys
from collections import Counter

from generate import ROOT, families, original, image, requests
from distance import Distance, reference, encode, require, HERE
from study import check, corrupt


def run(seed, direct=False):
    require(len(seed)==64 and all(c in "0123456789abcdef" for c in seed))
    boards=[]
    seen=set()
    for name in families:
        for k in range(4):
            b,states,rows,stop=image(seed,name,k)
            seen.add(bytes(b["devices"][0]["rom"]))
            profiles=[dict(start=s,requests=requests(seed,name,k,j)) for j,s in enumerate(states)]
            boards.append(dict(board=b,profiles=profiles,family=name,index=k))
    require(len(seen)==len(boards))
    raw=subprocess.check_output(["node",ROOT/"run.js","direct" if direct else "integrated"],input=encode(boards))
    results=json.loads(raw)
    digest=hashlib.sha256()
    summary=Counter()
    records={}
    for obj,answers in zip(boards,results,strict=True):
        name=obj["family"]
        rec=records.setdefault(name,Counter())
        b,states,rows,stop=image(seed,name,obj["index"])
        rec["programs"]+=1
        for start,group in zip(states,answers,strict=True):
            rec["profiles"]+=1
            for key,v in group["tally"].items():
                if key in ("lookups","comparisons","inspected"):
                    rec[key]=max(rec[key],v)
                    summary[key]=max(summary[key],v)
                else:
                    rec[key]+=v
                    summary[key]+=v
            model=Distance(b,start,rows,stop) if name in original else None
            for j,((kind,n),got) in enumerate(zip(group["requests"],group["answers"],strict=True)):
                if model is not None:
                    truth=model.query(kind,int(n),Counter())
                    check(got,truth)
                    digest.update(encode(truth))
                    rec["python"]+=1
                    summary["python"]+=1
                    if j==8:
                        rec["mutations"]+=corrupt(got,truth)
                        summary["mutations"]+=24
                if int(got["elapsed"])<=511:
                    q=reference(b["devices"],b["wires"],[start],int(got["elapsed"]),Counter())
                    for key in ("states","elapsed","counts","hits"):
                        value=q[key]
                        v=got[key]
                        if key=="elapsed":
                            require(int(v)==value)
                        elif key=="states":
                            require(v==value)
                        else:
                            require(list(map(int,v))==list(map(int,value)))
                    rec["scalar"]+=1
                    summary["scalar"]+=1
                rec["answers"]+=1
                summary["answers"]+=1
    return dict(seed=seed,programs=len(boards),images=hashlib.sha256(b"".join(sorted(seen))).hexdigest(),
                inputs=hashlib.sha256(encode(boards)).hexdigest(),replies=hashlib.sha256(raw).hexdigest(),
                reference=digest.hexdigest(),summary=summary,families=records)


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1],len(sys.argv)>2),indent=2,sort_keys=True))
