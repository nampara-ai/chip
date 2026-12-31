from pathlib import Path
from copy import deepcopy
import sys

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parents[1]/"feedback/span"))
from images import image as earlier, FAMILIES as original, stream

families=original+("funnel","basins","selective")


def image(seed,family,index):
    if family in original:
        return earlier(seed,family,index)
    key=family+"/"+seed
    rand=stream(key,"gates",index)
    b,states,rows,stop=earlier(key,"mesh",index)
    device=b["devices"][0]
    watches=device["watches"]
    states[1]["regs"]=(states[0]["regs"]&65520)|(states[1]["regs"]&15)
    regs=states[0]["regs"]
    for i in rand.sample(range(15),5+index):
        row=rows[i]
        k=(regs>>(4*row["src"]))&15
        trigger=(((k if row["op"]==2 else -k)&15)^(regs>>12))
        v=rand.choice([u for u in range(1,16) if u!=trigger])
        watch=deepcopy(watches[i])
        watch["regs"]=[15,v]
        gate=len(watches)
        watches.append(watch)
        b["wires"].append(dict(source=0,target=0,digit=row["digit"],trigger=str(1<<gate),
                               mode="set",field="reg",index=0,scale=0,bias=trigger))
    top=rows[-1]
    if family=="basins":
        watches[16]["flags"]=[1,1]
        for i in (1,2):
            device["rom"][(top["pc"]+i)&255]=0
        states[1]["ram"][top["digit"]]=1+rand.randrange(15)
    if family=="selective":
        at=rand.randrange(1,14)
        watch=deepcopy(watches[at])
        watch["regs"]=[15,0 if index%2==0 else rand.randrange(1,16)]
        gate=len(watches)
        watches.extend(deepcopy(watch) for _ in range(64-gate))
        device["publish"]=str((1<<63)|(1<<gate))
    return b,states,rows,stop


def requests(seed,family,index,j):
    rng=stream(seed,family+"/budgets",index*2+j)
    t=(1<<1024)+rng.getrandbits(256)
    clocks=[0,1,2,3,5,7,127,511,1<<48,t-1,t,t+1]
    rounds=[0,1,2,17,1<<40,1<<64,10**100+rng.getrandbits(96)]
    return [[k,str(n)] for k,values in (("run",clocks),("measure",rounds)) for n in values]
