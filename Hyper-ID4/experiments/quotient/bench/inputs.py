import hashlib
import json
from collections import Counter
from copy import deepcopy
from functools import lru_cache
from math import prod
from pathlib import Path
import sys

source=Path(__file__).resolve().parents[2]/"context/lab"
sys.path.insert(0,str(source))
from images import FAMILIES, image
from truth import Epochs, Pulse, add, encode, reference, require


class Windows(Epochs):
    def __init__(self, board, state, rows):
        self.board,self.state,self.rows=board,state,rows
        self.devices,self.wires=board["devices"],board["wires"]
        self.cells=[row["d"] for row in rows]
        self.digits=[Pulse(row,state["regs"]) for row in rows]
        self.public=int(self.devices[0]["publish"])
        self.start=tuple(state["ram"][d] for d in self.cells)
        self.zero=(0,)*(2+len(self.wires))
        self.seeds,self.totals,self.root_pairs=[self.start],[self.zero],set()
        self.width=prod(len(d.out) for d in self.digits[:-1])
        seen={}
        while True:
            start=self.seeds[-1]
            n=1
            for digit,x in reversed(list(zip(self.digits[:-1],start[:-1],strict=True))):
                n=digit.select(x,n)
            state,charge=self.walk(start,n)
            require(charge[17]==1)
            self.seeds.append(state)
            self.totals.append(add(self.totals[-1],charge))
            if state in seen:
                self.cut=seen[state]
                break
            seen[state]=len(self.seeds)-1
            require(len(seen)<=16*self.width)
        self.marks=[t[0] for t in self.totals]
        self.head=self.totals[self.cut]
        self.period=tuple(y-x for x,y in zip(self.head,self.totals[-1],strict=True))
        require(0<self.period[0]<=1<<64)
        self.boundary=lru_cache(maxsize=1024)(self._boundary)


def query(model,kind,target):
    answer,n,tail=model.query(kind,target,Counter())
    out=dict(states=answer["states"],elapsed=str(answer["elapsed"]),
             hits=list(map(str,answer["hits"])),counts=list(map(str,answer["counts"])),
             rounds=str(n),partial=str(tail))
    return dict(state=model.state,kind=kind,target=str(target),expected=out)


def panel(seed,family,index):
    board,starts,rows=image(seed,family,index)
    a,b=starts
    require(a["regs"]>>4!=b["regs"]>>4)
    edit=deepcopy(a)
    edit["ram"][rows[-1]["d"]]^=5
    x,y,z=(Windows(board,s,rows) for s in (a,edit,b))
    require(all((m.width>32)==(family=="control") for m in (x,y,z)))
    h=int.from_bytes(hashlib.sha256(bytes(board["devices"][0]["rom"])).digest()[:8],"big")
    t=10**100+h
    q=[query(x,"runBig",t),query(x,"runBig",10**60+h),query(x,"measureBig",10**90+h),
       query(x,"run",2**48),query(x,"measure",2**40),
       query(y,"runBig",t),query(z,"runBig",t),query(z,"runBig",10**60+h),query(x,"runBig",t)]
    for m in (x,y,z):
        short=m.query("run",512,Counter())[0]
        scalar=reference(m.devices,m.wires,[m.state],512,Counter())
        scalar["counts"]=tuple(scalar["counts"])
        require(short==scalar)
    return dict(id=family+"."+str(index),family=family,board=board,queries=q,
                widths=[m.width for m in (x,y,z)],epochs=[len(m.seeds)-1 for m in (x,y,z)])


def cases():
    seed=(source/"SEED").read_text().strip()
    known=json.loads((source/"results.json").read_text())
    require(known["seed"]==seed)
    groups=FAMILIES+("control",)
    roms={bytes(image(seed,f,i)[0]["devices"][0]["rom"]) for f in groups for i in range(8)}
    require(len(roms)==40 and hashlib.sha256(b"".join(sorted(roms))).hexdigest()==known["images_sha256"])
    return [panel(seed,f,i) for f in groups for i in range(4)]


if __name__=="__main__":
    print(encode(cases()).decode())
