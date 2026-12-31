from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys

lab=Path(__file__).resolve().parents[2]/"confluence/lab"
sys.path.insert(0,str(lab))
from boards import FAMILIES,image,need
from scalar import Orbit,key,encode

tracks=dict(live=1,flight=(1<<80)+7,pressure=(1<<32)+13,rewind=(1<<32)+13,fork=(1<<32)+13)


def edit(state,track,i,order,d,saved):
    if track in ("rewind","fork") and i>=6:
        return deepcopy(saved[i%6])
    s=deepcopy(state)
    if track in ("pressure","rewind"):
        s["ram"][d]=(s["ram"][d]+1)%16
    elif track=="fork":
        s["regs"]=s["regs"]&65520|i
        s["flags"]^=1<<(i%4)
    elif i%4==0:
        s["regs"] ^= 1<<(i//4%4)
    elif i%4==1:
        s["flags"] ^= 1<<(s["regs"]%4)
    elif i%4==2:
        s["ram"][order[0]]=(s["ram"][order[0]]+1+s["flags"]%4)%16
    else:
        s["ram"][order[-2 if track=="live" else -1]] ^= 1<<((i//4)%4)
    saved.append(s)
    return s


def episode(board,start,params,track):
    order,d=params["order"],params["passive"]
    n=tracks[track]
    state=start
    states,frames,seen=[],[],set()
    stats=Counter()
    for i in range(18):
        s=edit(state,track,i,order,d,states)
        need(s!=state or (track in ("rewind","fork") and i>=6))
        seen.add(key(s))
        r=Orbit(board,s,order,stats)
        result=r.answer("measure",n)
        need(result["partial"]==0 and result["rounds"]==n and result["hits"]==["0"])
        state=result["states"][0]
        result["elapsed"]=str(result["elapsed"])
        result["rounds"]=str(n)
        result["counts"]=list(map(str,result["counts"]))
        frames.append(dict(input=s,expected=result))
    need(len(seen)>2)
    if track in ("rewind","fork"):
        need(len(seen)==6 and frames[:6]==frames[6:12]==frames[12:])
    return dict(board=board,start=start,order=order,passive=d,target=str(n),distinct=len(seen),frames=frames)


def collect():
    prior=json.loads((lab/"results.json").read_text())
    seed=(lab/"SEED").read_text().strip()
    need(prior["seed"]==seed)
    images=[]
    cases=[]
    for j,f in enumerate(FAMILIES):
        for k in range(8):
            b,s,p=image(seed,f,k)
            images.append(bytes(b["devices"][0]["rom"]))
            if k not in (j,j+4):
                continue
            for t in tracks:
                e=episode(b,s["base"],p,t)
                cases.append(dict(id=f"{f}.{k}.{t}",track=t,**e))
    need(len(set(images))==32 and prior["images_sha256"]==sha256(b"".join(sorted(images))).hexdigest())
    need(len(cases)==40)
    return cases


if __name__=="__main__":
    print(encode(collect()).decode())
