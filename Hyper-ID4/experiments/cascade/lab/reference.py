import sys
from copy import deepcopy
from pathlib import Path
from collections import Counter

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "dispatch/lab"))
from campaign import reference, encode, machine, matches, snapshot, require
from id4 import reference as alu


def row_entry(meta, state, j, digit):
    r=meta["rows"][j]
    family=r["family"]
    size=len(meta["rows"])
    rhs=(state["regs"]>>(4*r["src"]))&15
    m=state["regs"]>>12
    x=digit^m if family in ("public","dense") else digit
    value,flags=alu(x,rhs,r["op"],0)
    skip=bool(flags&r["sense"])
    stores=1
    clocks=5
    if family=="irregular":
        clocks=5+int(not skip)
        if not skip:
            value,flags=alu(value,m,r["extra"]>>4,flags)
    if family=="transient":
        value,flags=alu(value,m,3,flags)
    if family=="echo":
        stores=1+int(not skip)
        clocks=4+stores
    if family=="optional":
        stores=int(not skip)
        clocks=4+stores
    proceed=not r["last"] and (bool(flags&r["gate"])!=r["invert"])
    if proceed:
        clocks+=int(r["invert"])
    else:
        clocks+=1+j
    counts=(stores,stores*int(bool(flags&2)),stores*int(value==meta["probe"]),
            int(j==meta["selected"] and stores>0))
    return (value if stores else digit,int(proceed),clocks,*counts,value,flags)


def join(a,b):
    return (b[0],*(a[k]+b[k] for k in range(1,7)),b[7],b[8])


class Lift:
    def __init__(self, meta, start, j):
        self.digit = meta["rows"][j]["digit"]
        self.start = start["ram"][self.digit]
        self.powers=[[row_entry(meta,start,j,u) for u in range(16)]]
        for k in range(48):
            a=self.powers[-1]
            self.powers.append([join(row,a[row[0]]) for row in a])

    def at(self,n):
        z=(self.start,0,0,0,0,0,0,None,None)
        while n:
            k=n.bit_length()-1
            z=join(z,self.powers[k][z[0]])
            n-=1<<k
        return z


class Model:
    def __init__(self,board,start,meta):
        self.board=board
        self.start=start
        self.meta=meta
        self.tables=[Lift(meta,start,j) for j in range(len(meta["rows"]))]
        self.cap=1<<48
        self.cache={}

    def boundary(self,n):
        if n in self.cache:
            return self.cache[n]
        v=n
        elapsed=0
        hits=0
        visits=[]
        rows=[]
        for j,table in enumerate(self.tables):
            data=table.at(v)
            rows.append(data)
            visits.append(v)
            if j==self.meta["stop"]:
                hits=v
            elapsed+=data[2]
            v=data[1]
        require(v==0)
        self.cache[n]=(elapsed,hits,rows,visits)
        return self.cache[n]

    def request(self,t,rounds,stats):
        target=rounds if rounds is not None else t
        if rounds is not None and self.meta["stop"]<0:
            n=rounds
        else:
            n=0
            for j in reversed(range(target.bit_length())):
                candidate=n+(1<<j)
                if candidate>target:
                    continue
                clocks,hits,_,_=self.boundary(candidate)
                if (rounds is not None or clocks<=target) and hits==0:
                    n=candidate
        clocks,hits,rows,visits=self.boundary(n)
        require(not hits)
        state=deepcopy(self.start)
        counts=[0]*(len(rows)+4)
        prior=self.boundary(n-1)[3] if n else visits
        for j,(table,data) in enumerate(zip(self.tables,rows)):
            state["ram"][table.digit]=data[0]
            if visits[j]!=prior[j]:
                state["regs"]=(state["regs"]&0xfff0)|data[7]
                state["flags"]=data[8]
            counts[j]=data[3]
            for k in range(3):
                counts[len(rows)+k]+=data[4+k]
            counts[-1]+=data[3]
        tail=t-clocks if rounds is None else (256 if n<rounds else 0)
        require(tail>=0)
        q=reference(self.board["devices"],self.board["wires"],[state],min(tail,256),stats)
        partial=q["elapsed"]
        if int(q["hits"][0])==0:
            require(partial==tail and (rounds is None or n==rounds))
            require(clocks+partial<self.boundary(n+1)[0])
        else:
            require(partial<=tail and self.boundary(n+1)[1]>0)
        q["counts"]=[a+b for a,b in zip(counts,q["counts"])]
        q["elapsed"]+=clocks
        return q,n,partial
