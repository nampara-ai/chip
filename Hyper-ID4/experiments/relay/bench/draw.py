from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

here=Path(__file__).resolve().parent
lab=here.parents[1]/"steward/lab"
sys.path.insert(0,str(lab))
from study import base,draw,encode,FAMILIES,need,prior


def earlier():
    old=prior()
    records=json.loads((lab/"results.json").read_bytes())
    seed=(lab/"SEED").read_text().strip()
    need(records["seed"]==seed)
    recent={bytes(draw(seed,r["family"],r["index"])[0]["devices"][0]["rom"]) for r in records["records"]}
    need(len(recent)==32 and sha256(b"".join(sorted(recent))).hexdigest()==records["images_sha256"])
    old.update(recent)
    need(len(old)==308)
    return old


def cases(seed):
    for k,(a,b) in enumerate(zip(FAMILIES,base.FAMILIES,strict=True)):
        index=(k*5)%8
        board,starts,params=draw(seed,a,index)
        order=params["order"]
        lo=order[2 if a.startswith("split") else 3]
        yield a,index,board,starts[0],order,[lo,order[1],order[-1]]
        board,starts,params=base.image(seed,b,index)
        yield b,index,board,starts["base"],params["order"],[params["lo"],params["lag"],params["top"]]


def edit(state,i,cells):
    x=deepcopy(state)
    lo,lag,_=cells
    if i%4==0:
        x["regs"]^=1<<(i//4)
    elif i%4==1:
        x["flags"]^=1<<(x["regs"]%4)
    elif i%4==2:
        x["ram"][lo]=(x["ram"][lo]+1+x["flags"]%4)%16
    else:
        x["ram"][lag]^=1<<(i//4)
    need(x!=state)
    return x


def sample(seed,output):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed)
    old=earlier()
    calibration=json.loads(subprocess.check_output(["node",here/"grid.js"]))
    trained={bytes(r) for r in calibration}
    records=[]
    groups=[]
    seen=set()
    stats=Counter()
    for family,index,board,start,order,cells in cases(seed):
        rom=bytes(board["devices"][0]["rom"])
        need(len(rom)==256 and rom not in seen|old|trained)
        seen.add(rom)
        rows=[]
        for n in (1,8,64,512,4096):
            frames=[]
            state=start
            for i in range(16):
                s=edit(state,i,cells)
                r=base.Orbit(board,s,order,stats).answer("measure",n)
                need(r["rounds"]==n and r["partial"]==0 and r["hits"]==["0"])
                state=r["states"][0]
                frames.append(dict(input=s,expected=r))
            for count in (1,16):
                rows.append(dict(id=f"{family}.{index}.live.{n}.{count}",board=board,start=start,
                                 track="live",order=cells,target=n,uses=count,frames=frames[:count]))
        groups.extend(rows)
        records.append(dict(family=family,index=index,rom=sha256(rom).hexdigest(),
                            scenarios=sha256(encode(rows)).hexdigest()))
    need(len(seen)==8 and len(groups)==80 and stats["profiles"]==640)
    output.write_bytes(encode(groups))
    return dict(seed=seed,prior=len(old),calibration_grids=len(calibration),unique_training=len(trained),
                inputs=sha256(encode(groups)).hexdigest(),stats=stats,records=records)


if __name__=="__main__":
    seed="0"*64 if sys.argv[1]=="dev" else Path(sys.argv[1]).read_text().strip()
    print(json.dumps(sample(seed,Path(sys.argv[2])),sort_keys=True,indent=2))
