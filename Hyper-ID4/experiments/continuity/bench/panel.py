from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from random import Random
import sys

prior=Path(__file__).resolve().parents[2]/"prism"
sys.path[:0]=[str(prior/"bench"),str(prior/"lab")]
from panels import cases,need
from study import Tape


settings=[
    (3,11,13,3,7,7,"add"),
    (5,13,5,5,7,1,"xor"),
    (5,3,13,9,7,3,"add"),
    (9,13,1,1,15,1,"xor"),
    (5,9,7,9,15,3,"add"),
    (3,11,5,15,3,7,"xor"),
    (15,13,5,13,3,7,"add"),
    (9,11,7,13,3,1,"xor")
]


def board(i):
    p,q,b,d,m,n,mode=settings[i]
    rng=Random(f"Continuity control {i}")
    x,y=rng.sample(range(16),2)
    entry=rng.randrange(241,256) if i%2 else rng.randrange(241)
    rom=list(rng.randbytes(256))
    ops=[176+x,17,192+x,226,0,0,242,249,176+y,18,192+y,226,0,0,0,248]
    for j,op in enumerate(ops):
        rom[(entry+j)%256]=op
    watches=[dict(op=[255,192+k],ram=[[k,mask,0]]) for k,mask in [(x,m),(y,n)]]
    wires=[dict(source=0,target=0,trigger="1",digit=y,mode="add",field="ram",index=x,scale=0,bias=b),
           dict(source=0,target=0,trigger="2",digit=x,mode=mode,field="ram",index=y,scale=0,bias=d)]
    start=dict(pc=entry,regs=(rng.randrange(16)<<12)|(q<<8)|(p<<4)|rng.randrange(16),
               flags=rng.randrange(16),ram=[rng.randrange(16) for _ in range(16)])
    return dict(devices=[dict(rom=rom,watches=watches,publish="0")],wires=wires),start,[x,y]


def update(i,a,v):
    p,q,b,d,m,n,mode=settings[i]
    x=(a+p)%16
    first=int((x&m)==0)
    mid=(v+b*first)%16
    y=(mid+q)%16
    second=int((y&n)==0)
    if second:
        x=(x+d)%16 if mode=="add" else x^d
    overflow=int((mid-16*(mid>=8))+(q-16*(q>=8)) not in range(-8,8))
    flags=8*overflow+4*(y>=8)+2*(mid+q>=16)+(y==0)
    return (x,y),16-(a+p>=16)-(mid+q>=16),first,second,flags


def verify(i,s,order,tape):
    x,y=order
    cycles=set()
    steps=w1=w2=0
    r=deepcopy(s)
    for row in tape.rows[1:]:
        ram=r["ram"]
        (ram[x],ram[y]),ticks,f,g,flags=update(i,ram[x],ram[y])
        cycles.add(ticks)
        steps+=ticks
        w1+=f
        w2+=g
        r["regs"]=r["regs"]//16*16+ram[y]
        r["flags"]=flags
        need(row["states"]==[r] and row["elapsed"]==steps and row["counts"]==[w1,w2])
    need(tape.origin<=1 and 16<=tape.period<=256)
    need(len(cycles)>1 and all(0<v<tape.period for v in tape.gain))


def build():
    panel=cases()
    for episode in panel["cases"]:
        method=dict(window="measure",clock="runBig").get(episode["track"],"measureBig")
        for j,f in enumerate(episode["frames"]):
            f.update(method=method,budget=str(int(episode["target"])+(7*j if method=="runBig" else 0)))
    stats=Counter()
    periods=set()
    for i in range(len(settings)):
        hardware,start,order=board(i)
        digest=sha256(bytes(hardware["devices"][0]["rom"])).hexdigest()
        panel["roms"].append(digest)
        need(len({update(i,*divmod(k,16))[0] for k in range(256)})==256)
        for track in ["ordinary","distant"]:
            frames=[]
            current=start
            for j in range(24):
                s=deepcopy(current)
                s["ram"][order[j%2]]^=1<<((j//2)%4)
                t=Tape(hardware,s,stats)
                verify(i,s,order,t)
                periods.add(t.period)
                if track=="ordinary":
                    method,target="run",96+31*j
                    current=s
                else:
                    method,target="measureBig",(1<<80)+37
                r=t.answer(method,target)
                if method=="run":
                    need(r["elapsed"]==target)
                else:
                    need(r["rounds"]==target and not r["partial"])
                    current=deepcopy(r["states"][0])
                for k in ["elapsed","rounds","partial"]:
                    r[k]=str(r[k])
                r["counts"]=list(map(str,r["counts"]))
                frames.append(dict(method=method,budget=str(target),input=s,expected=r))
            panel["cases"].append(dict(id=f"mutual.{i}.{track}",family="mutual",track=track,frames=frames,
                                        board=hardware,order=order,start=start))
    need(len(set(panel["roms"]))==16 and len(panel["cases"])==56)
    panel["mutual"]=dict(stats=stats,periods=sorted(periods))
    return panel


if __name__=="__main__":
    print(json.dumps(build(),sort_keys=True,separators=(",",":")))
