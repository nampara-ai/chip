import json
import sys
import math
import hashlib
import subprocess
from collections import Counter
from fractions import Fraction
from pathlib import Path

HERE=Path(__file__).resolve().parent
LAB=HERE.parent/"lab"
sys.path.insert(0,str(LAB))
from generate import FAMILIES,image
from reference import Model,reference,require,encode,join

def fractions(model,length):
    r=Fraction(0)
    lsum=usum=Fraction(0)
    if length<len(model.tables):
        require(all(x[1]==0 for x in model.tables[length-1].powers[0]))
    for t in reversed(model.tables[:length]):
        a=[]
        v=t.start
        seen={}
        while v not in seen:
            seen[v]=len(a)
            v,h,c,*_=t.powers[0][v]
            a.append(c+h*r)
        cycle=a[seen[v]:]
        r=sum(cycle)/len(cycle)
        w=[Fraction(0)]
        for step in a:
            w.append(w[-1]+step-r)
        require(w[-1]==w[seen[v]])
        lsum+=min(w)
        usum+=max(w)
    return r,lsum,usum

def reply(q):
    return dict(states=q["states"],elapsed=str(q["elapsed"]),hits=list(map(str,q["hits"])),counts=list(map(str,q["counts"])))

def study():
    specs=[]
    expected=[]
    limits=[]
    hist=Counter()
    for file in [LAB/"SEED",LAB/"repeat/SEED"]:
        seed=file.read_text().strip()
        for family in FAMILIES:
            for i in range(8):
                board,states,meta=image(seed,family,i)
                for j,start in enumerate(states):
                    m=Model(board,start,meta)
                    n=(1<<512)+int(hashlib.sha256(encode([seed,family,i,j])).hexdigest(),16)
                    queries=[["measureBig",str(n)]]
                    if family=="public":
                        q,count,tail=m.request(1<<48,None,Counter())
                        expected.append([(reply(q),count,tail)]*2)
                        queries.append(["runBig",str(n)])
                    else:
                        for t in m.tables:
                            while len(t.powers)<=n.bit_length():
                                prev=t.powers[-1]
                                t.powers.append([join(row,prev[row[0]]) for row in prev])
                        q,count,tail=m.request(0,n,Counter())
                        require(count==n and tail==0)
                        span=m.boundary(n+1)[0]-q["elapsed"]
                        rem=1+(n%(span-1))
                        off=reference(board["devices"],board["wires"],q["states"],rem,Counter())
                        off["counts"]=[a+b for a,b in zip(q["counts"],off["counts"])]
                        off["elapsed"]+=q["elapsed"]
                        expected.append([(reply(q),n,0),(reply(off),n,rem)])
                        queries.append(["runBig",str(off["elapsed"])])
                    specs.append(dict(board=board,start=start,requests=queries))
    actual=json.loads(subprocess.check_output(["node",HERE/"bound.js"],input=encode(specs)))
    require(len(actual)==len(specs)==len(expected)==192)
    for index,(item,answers) in enumerate(zip(actual,expected)):
        family=FAMILIES[(index//16)%len(FAMILIES)]
        i,j=divmod(index%16,2)
        seed=(LAB/("SEED" if index<96 else "repeat/SEED")).read_text().strip()
        b,s,meta=image(seed,family,i)
        p=item["bounds"]
        r,lo,hi=fractions(Model(b,s[j],meta),len(p["local"]))
        require([r,lo,hi]==[Fraction(int(p[key]),int(p["degree"])) for key in ("rate","low","high")])
        w=math.ceil((hi-lo)/r)
        require(w==int(p["width"]) and w<=16*15*255)
        limits.append(w)
        require(len(item["answers"])==2)
        for got,(truth,n,partial) in zip(item["answers"],answers):
            require(got[0]==truth and int(got[1])==n and int(got[2])==partial,index)
            require(int(got[4])<=w and got[3]<=int(got[4]).bit_length()<=16)
        hist[item["answers"][1][3]]+=1
    return dict(configurations=len(specs),queries=2*len(specs),quiet=320,public=64,
        min_width=min(limits),max_width=max(limits),probes=hist,
        digest=hashlib.sha256(encode(actual)).hexdigest())

if __name__=="__main__":
    print(json.dumps(study(),indent=2,sort_keys=True))
