from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from random import Random
import sys

tracks=dict(window=512,erase=(1<<80)+37,translate=(1<<80)+37,rotate=(1<<80)+37,clock=(1<<80)+37)
uses=24
lab=Path(__file__).resolve().parents[1]/"lab"


def need(ok):
    if not ok:
        raise ValueError("panel invariant")


def make(index):
    rng=Random("Prism timing "+str(index))
    feedback=index>=4
    entry=rng.randrange(232,256) if index%2 else rng.randrange(180)
    rom=list(rng.randbytes(256))
    a,p,b,q,z=rng.sample(range(16),5)
    order=[a,p,b,q,z]
    modulus={p:3,q:5}
    first,second=(rng.randrange(1,16,2) for _ in range(2))
    assigned=rng.randrange(16)
    watches=[]
    wires=[]
    def watch(d,m,v,mode,bias,dst):
        bit=1<<len(watches)
        watches.append(dict(op=[255,192+d],ram=[[d,m,v]]))
        wires.append(dict(source=0,target=0,trigger=str(bit),digit=dst,mode=mode,field="ram",index=d,scale=0,bias=bias))
    previous=entry
    for i,d in enumerate(order):
        pc=entry+i*8
        ops=[176+d]
        if d in modulus:
            ops.extend([17,192+d,226,rng.randrange(16)])
            watch(d,15,0,"set",16-modulus[d],d)
            if feedback and d==p:
                watch(d,15,0,"xor",8,a)
        elif d in [a,b]:
            ops.extend([18 if d==a else 19,192+d,rng.randrange(16),rng.randrange(16)])
            watch(d,3,rng.randrange(4),"add",0,d)
        else:
            ops.extend([144+assigned,192+d,17 if index%2 else rng.randrange(16),rng.randrange(16)])
            watch(d,0,0,"add",0,d)
        ops.append(243 if i+1<len(order) else 0)
        delta=previous-(pc+len(ops))
        need(-8<=delta<0)
        previous=pc+len(ops)
        ops.append(256+delta)
        for j,op in enumerate(ops):
            rom[(pc+j)%256]=op
    ram=[rng.randrange(16) for _ in range(16)]
    for d,m in modulus.items():
        ram[d]=16-m+rng.randrange(m)
    regs=rng.randrange(16)|(1<<4)|(first<<8)|(second<<12)
    start=dict(ram=ram,regs=regs,flags=rng.randrange(16),pc=entry)
    return dict(devices=[dict(watches=watches,rom=rom,publish="0")],wires=wires),start,order


def edit(state,order,track,i):
    a,p,b,q,z=order
    s=deepcopy(state)
    if track=="erase":
        s["flags"]^=1<<(i%4)
        s["regs"]^=1<<(i//4%4)
        s["ram"][z]=(s["ram"][z]+1+i%15)%16
    elif track=="translate":
        s["ram"][b if i%2 else a]^=8
    elif i%4==0:
        s["ram"][a]^=1
    elif i%4==1:
        s["ram"][p]=13+(s["ram"][p]-12)%3
    elif i%4==2:
        s["ram"][b]^=2
    else:
        s["ram"][q]=11+(s["ram"][q]-10)%5
    need(s!=state)
    return s


def verify(index,board,order,s,tape,answer):
    feedback=index>=4
    need(tape.origin<=2 and tape.period==240 and tape.duration==8272)
    need(tape.gain==[60,80]+[80]*feedback+[60,48,240])
    device,=board["devices"]
    a,p,b,q,z=order
    u=s["ram"]
    def boundary(k):
        v=u.copy()
        np,x=divmod(k+u[p]-13,3)
        nq,y=divmod(k+u[q]-11,5)
        v[p],v[q]=13+x,11+y
        counts=[np]+[np]*feedback+[nq,k]
        for d,r,i,at in [(a,2,0,0),(b,3,2+feedback,2+feedback)]:
            step=(s["regs"]>>(4*r))%16
            value=device["watches"][i]["ram"][0][2]
            counts.insert(at,(k+(u[d]-value)*pow(step,-1,4)%4)//4)
            v[d]=(u[d]+k*step+8*np*(feedback and d==a))%16
        v[z]=device["rom"][(s["pc"]+33)%256]%16
        result=(v[z]+index%2)%16
        if index%2:
            flags=8*(v[z]==7)+2*(v[z]==15)+4*(result>=8)+(result==0)
        else:
            old=v[z] if k>=2 else u[z]
            flags=2*(v[q]==11)+4*(old>=8)+(old==0)
        end=dict(ram=v,regs=s["regs"]//16*16+result,flags=flags,pc=s["pc"])
        return 35*k-np-nq,counts,end
    n=answer["rounds"]
    need(n>0)
    cost,gain,state=boundary(n)
    stop,upper,_=boundary(n+1)
    need(cost+answer["partial"]==answer["elapsed"]<stop)
    if not answer["partial"]:
        need(answer["counts"]==gain and answer["states"]==[state])
    else:
        need(all(a<=b<=c for a,b,c in zip(gain,answer["counts"],upper,strict=True)))


def cases():
    sys.path.insert(0,str(lab))
    from study import Tape
    totals=Counter()
    rows=[]
    hashes=[]
    for index in range(8):
        board,start,order=make(index)
        rom=bytes(board["devices"][0]["rom"])
        hashes.append(sha256(rom).hexdigest())
        for track,target in tracks.items():
            state=start
            frames=[]
            for i in range(uses):
                s=edit(state,order,track,i)
                tape=Tape(board,s,totals)
                if track=="clock":
                    r=tape.answer("run",target+7*i)
                    need(r["elapsed"]==target+7*i)
                    state=s
                else:
                    r=tape.answer("measure",target)
                    need(r["rounds"]==target and not r["partial"])
                    state=r["states"][0]
                verify(index,board,order,s,tape,r)
                need(r["hits"]==["0"])
                for field in ["elapsed","rounds","partial"]:
                    r[field]=str(r[field])
                r["counts"]=list(map(str,r["counts"]))
                frames.append(dict(input=s,expected=r))
            family="feedback" if index>=4 else "independent"
            rows.append(dict(id=f"{family}.{index}.{track}",board=board,start=start,order=order,
                             target=str(target),family=family,track=track,frames=frames))
    need(len(set(hashes))==8 and len(rows)==40)
    return dict(roms=hashes,stats=totals,cases=rows)


if __name__=="__main__":
    print(json.dumps(cases(),sort_keys=True,separators=(",",":")))
