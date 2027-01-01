from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from images import draw,FAMILIES,TIE,need

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/"confluence/lab"))
from scalar import Orbit,key,encode,reference


def instruction(s,op):
    k,x=divmod(op,16)
    a,b=divmod(x,4)
    r=s["regs"]
    u,v=r>>(4*a)&15,r>>(4*b)&15
    f=s["flags"]
    s["pc"]=(s["pc"]+1)%256
    if k==0:
        return
    if k in (1,2):
        signed=lambda t:t if t<8 else t-16
        val=u+v if k==1 else u-v
        total=signed(u)+(signed(v) if k==1 else -signed(v))
        f=8*int(total not in range(-8,8))+2*int(val>=16 if k==1 else val>=0)
    elif k==3:
        val=u&v
    elif k==4:
        val=u|v
    elif k==5:
        val=u^v
    elif k==6:
        val=15-u
    elif k in (7,8):
        val=u*2 if k==7 else u//2
        f=(f&8)+2*(u>>3 if k==7 else u&1)
    elif k==9:
        s["regs"]=r-r%16+x
        return
    elif k==10:
        s["regs"]=r+((v-u)<<(4*a))
        return
    elif k==11:
        a,u,val=0,r%16,s["ram"][x]
    elif k==12:
        s["ram"][x]=r%16
        return
    else:
        if k==15 or k==13 and f&1 or k==14 and f&2:
            s["pc"]=(s["pc"]-1+(x if x<8 else x-16))%256
        return
    val%=16
    s["regs"]=r+((val-u)<<(4*a))
    s["flags"]=(f&10)+4*int(val>=8)+int(val==0)


class Tape(Orbit):
    def __init__(self,board,initial,stats):
        dev,=board["devices"]
        self.initial=initial
        self.stats=stats
        self.public=int(dev["publish"])
        self.rom=dev["rom"]
        self.wires=board["wires"]
        self.matches={}
        for j,w in enumerate(dev["watches"]):
            mask,byte=w["op"]
            need(mask==255 and set(w)<= {"op","ram"})
            hits=any(int(e["trigger"])&(1<<j) for e in self.wires)
            if hits or self.public&(1<<j):
                self.matches.setdefault(byte,[]).append((j,w.get("ram",[])))
        s=deepcopy(initial)
        entry=s["pc"]
        counts=[0]*len(self.wires)
        self.ticks=[0]
        self.rows=[self.snapshot(s,counts,0,0)]
        self.stop=None
        seen={key(s):0}
        t=0
        for n in range(1,32769):
            for offset in range(1,257):
                t+=1
                hit=self.step(s,counts)
                if hit or s["pc"]==entry:
                    break
            if hit:
                need(s["pc"]!=entry)
                self.stop=self.snapshot(s,counts,t,n-1,offset,hit)
                break
            need(s["pc"]==entry)
            self.rows.append(self.snapshot(s,counts,t,n))
            self.ticks.append(t)
            identity=key(s)
            if identity in seen:
                self.origin=seen[identity]
                self.period=n-self.origin
                self.duration=t-self.ticks[self.origin]
                self.gain=[b-a for a,b in zip(self.rows[self.origin]["counts"],counts)]
                break
            seen[identity]=n
        else:
            raise ValueError("return bound")
        stats["scalar"]+=t
        stats["profiles"]+=1
        control=reference(board["devices"],self.wires,[initial],47,Counter())
        compare=self.answer("run",47)
        need(all(compare[k]==v for k,v in control.items()),"ISA control")

    def step(self,s,counts):
        byte=self.rom[s["pc"]]
        instruction(s,byte)
        if byte not in self.matches:
            return 0
        ram=s["ram"]
        mask=0
        for bit,tests in self.matches[byte]:
            if all((ram[i]^v)&m==0 for i,m,v in tests):
                mask|=1<<bit
        if mask:
            cells={}
            for j,w in enumerate(self.wires):
                if not mask&int(w["trigger"]):
                    continue
                counts[j]+=1
                field,i=w["field"],w["index"]
                x=ram[i] if field=="ram" else s["regs" if field=="reg" else field]>>(4*i)&15
                payload=(w["scale"]*x+w["bias"])%16
                d=w["digit"]
                cell=cells.setdefault(d,[ram[d],0,0])
                if w["mode"]=="set":
                    cell[0]=payload
                elif w["mode"]=="xor":
                    cell[1]^=payload
                else:
                    cell[2]+=payload
            for i,(value,flip,delta) in cells.items():
                ram[i]=((value^flip)+delta)%16
        return mask&self.public


def prior():
    parent=HERE.parents[1]/"relay/bench"
    code="""from draw import earlier,cases
from pathlib import Path
from hashlib import sha256
import json
old=earlier()
seed=Path("SEED").read_text().strip()
record=json.loads(Path("draw.json").read_text())
images=[bytes(b["devices"][0]["rom"]) for _,_,b,_,_,_ in cases(seed)]
if record["seed"]!=seed or [sha256(x).hexdigest() for x in images]!=[r["rom"] for r in record["records"]]:
    raise ValueError("parent mismatch")
print(*sorted(x.hex() for x in old|set(images)))"""
    values=subprocess.check_output([sys.executable,"-B","-c",code],cwd=parent).decode().split()
    images={bytes.fromhex(x) for x in values}
    need(len(images)==316)
    return images


def schedule(paths,serial):
    jobs=[]
    def add(i,kind,t):
        need(0<=t<=1<<1025)
        jobs.append((i,kind,str(t)))
    for i in range(len(paths)):
        add(i,"measureBig",(1<<1024)+serial)
    for i,p in enumerate(paths):
        add(i,"runBig",(1<<1024)+serial+i)
        for kind,cap in [("run",1<<48),("measure",1<<40)]:
            for t in (0,1,2,cap):
                add(i,kind,t)
        first=p.ticks[1] if len(p.ticks)>1 else p.stop["elapsed"]
        for n in (-1,0,1):
            add(i,"run",first+n)
        if p.stop:
            t,b=p.stop["elapsed"],p.stop["rounds"]+1
            for n in (-1,0,1):
                add(i,"run",t+n)
                add(i,"measure",b+n)
        else:
            k=(1<<477)+serial+i
            for n in (-1,0,1):
                add(i,"runBig",p.ticks[p.origin]+k*p.duration+n)
                add(i,"measureBig",p.origin+k*p.period+n)
    for i in (0,2,11,4,0):
        add(i,"measureBig",(1<<944)+serial)
    return jobs


def identify(paths,m):
    a=paths[0]
    x,y,z=m["x"],m["y"],m["z"]
    for p in paths:
        if p.stop:
            need(p.stop["hits"]==[str(TIE)] and p.stop["counts"][-1]==1)
            need(0<=p.stop["rounds"]<m["q"])
        else:
            need(p.period==16*m["p"]*m["q"] and p.origin<=1)
            need(max(v-u for u,v in zip(p.ticks,p.ticks[1:]))<=256)
    if a.stop:
        need(a.stop["rounds"]+1==m["when"])
    else:
        times={v-u for u,v in zip(a.ticks,a.ticks[1:])}
        need(len(times)==3)
    r=a.answer("measure",1)
    for i in (1,2):
        need(paths[i].answer("measure",1)==r)
    for i in (4,5):
        need(paths[i].answer("measure",1)["counts"]!=r["counts"])
    for q,zipped in [(a.rows,paths[3].rows),([a.stop],[paths[3].stop]) if a.stop else ([],[])]:
        for u,v in zip(q,zipped,strict=True):
            s=deepcopy(u)
            ram=s["states"][0]["ram"]
            ram[x]^=8
            ram[y]^=8
            need(s==v)
            if u["rounds"] or u["partial"]:
                need(ram[z]==ram[x]^ram[y])


CONFIG={"full":{},"retained":dict(erase=False),"literal":dict(symmetry=False),"joint":dict(split=False)}


def build(seed,stats):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed)
    previous=prior()
    seen=set()
    for name in FAMILIES:
        for i in range(8):
            b,inputs,m=draw(seed,name,i)
            rom=bytes(b["devices"][0]["rom"])
            need(len(rom)==256 and rom not in previous|seen)
            seen.add(rom)
            need(len({key(s) for s in inputs})==12)
            for pub in (0,TIE):
                b["devices"][0]["publish"]=str(pub)
                paths=[Tape(b,s,stats) for s in inputs]
                need(all(bool(p.stop)==bool(pub) for p in paths))
                identify(paths,m)
                queries=schedule(paths,len(seen))
                plans=[dict(options=cfg,queries=queries) for cfg in CONFIG.values()]
                item=dict(board=deepcopy(b),inputs=inputs,plans=plans)
                yield item,paths,dict(family=name,index=i,public=bool(pub),rom=sha256(rom).hexdigest(),**m)
    need(len(seen)==32)


def execute(item):
    raw=subprocess.check_output(["node",HERE/"run.js"],input=encode(item))
    return json.loads(raw)


def records(seed):
    for item,_,_ in build(seed,Counter()):
        yield item,execute(item)


def reduce_mask(rows,start):
    image=0
    while start:
        high=start.bit_length()-1
        if high not in rows:
            return None
        x,y=rows[high]
        start^=x
        image^=y
    return image


def proof(c,m,cfg):
    bits=lambda k:set(range(4*k,4*k+4))
    initially_dead=set().union(*(bits(m[k]) for k in ("z","d","e")),bits(16),bits(17))
    live=set().union(*(bits(m[k]) for k in ("x","y","a","b")))
    x,y=(1<<(4*m[k]+3) for k in ("x","y"))
    kill=cfg.get("erase",True)
    active=set()
    erased=set(c["erased"])
    need(len(erased)==len(c["erased"]))
    if kill:
        need(initially_dead==erased and c["delay"]==1)
    else:
        need(not erased and not c["delay"])
    need(bool(c["parts"]))
    rows={}
    coupled=0
    for part in c["parts"]:
        support=set(part["bits"])
        need(len(part["bits"])==len(support)>0)
        need(support<=set(range(72)) and not support&(active|erased))
        active.update(support)
        allowed=sum(1<<b for b in support)
        need(part["rank"]==len(part["basis"]))
        local=0
        for vec in part["basis"]:
            a,b=int(vec["mask"]),int(vec["image"])
            need(a>0 and a&allowed==a and b&allowed==b)
            local+=int(a.bit_count()>1)
            while a:
                hi=a.bit_length()-1
                if hi not in rows:
                    rows[hi]=(a,b)
                    break
                u,v=rows[hi]
                a^=u
                b^=v
            need(a)
        need(part["coupled"]==local)
        coupled+=local
    need(live|initially_dead==active|erased)
    need(c["rank"]==len(rows) and c["coupled"]==coupled)
    for _,v in rows.values():
        need(reduce_mask(rows,v) is not None)
    if cfg.get("symmetry",True):
        need(reduce_mask(rows,x|y)==x|y)
        need(reduce_mask(rows,x) is None and reduce_mask(rows,y) is None)
        need(c["coupled"]>0)
        kernel=initially_dead-erased
        need(all(reduce_mask(rows,1<<i)==0 for i in kernel))
        need(len(rows)==len(kernel)+1)
    else:
        need(len(rows)==0)
    if not cfg.get("split",True):
        need(len(c["parts"])==1)
    else:
        need(len(c["parts"])>=3)
        groups={k:next((j for j,p in enumerate(c["parts"]) if bits(m[k])<=set(p["bits"])),None)
                for k in ("x","y","a","b")}
        need(None not in groups.values() and groups["x"]==groups["y"] and len(set(groups.values()))==3)
        if kill:
            need(len(c["parts"])==3)


def damaged(c,m,cfg):
    for fault in range(5):
        d=deepcopy(c)
        if fault==0:
            d["rank"]+=1
        elif fault==1:
            d["parts"][0]["bits"].append(d["parts"][0]["bits"][0])
        elif fault==2:
            d["erased"].append(4*m["x"])
        elif fault==3:
            d["coupled"]+=1
        elif not cfg.get("symmetry",True):
            d["parts"][0]["rank"]+=1
        else:
            for p in d["parts"]:
                for v in p["basis"]:
                    if int(v["mask"])&(1<<(4*m["x"]+3)):
                        v["image"]="0"
        try:
            proof(d,m,cfg)
        except ValueError:
            continue
        raise ValueError(("missed certificate fault",fault))
    return 5


def compare(got,expected,*context):
    need(encode(got)==encode(expected),*context,expected,got)


def damage(got,expected):
    keys=[("states",0,k) for k in ("pc","regs","flags")]
    keys.extend(("states",0,"ram",i) for i in range(16))
    keys.extend([("hits",0),("elapsed",),("partial",),("rounds",)])
    keys.extend(("counts",j) for j in range(len(got["counts"])))
    for path in keys:
        bad=deepcopy(got)
        row=bad
        for k in path[:-1]:
            row=row[k]
        old=row[path[-1]]
        row[path[-1]]=type(old)(int(old)^(1<<63 if path[0]=="hits" else 1))
        try:
            compare(bad,expected)
        except ValueError:
            continue
        raise ValueError(("missed field",path))
    return len(keys)


def expectation(paths,query):
    i,kind,t=query
    result=paths[i].answer(kind,int(t))
    if kind.endswith("Big"):
        for k in ("rounds","elapsed","partial"):
            result[k]=str(result[k])
        result["counts"]=list(map(str,result["counts"]))
    return result


def periods(c,m,cfg):
    length=8 if cfg.get("symmetry",True) else 16
    if not cfg.get("split",True):
        return [length*m["p"]*m["q"]]
    axis={m["x"]:length,m["a"]:m["p"],m["b"]:m["q"]}
    return [next((v for k,v in axis.items() if 4*k in p["bits"]),1) for p in c["parts"]]


def inspect(item,paths,meta,replies,stats,tracks):
    expected=[expectation(paths,row) for row in item["plans"][0]["queries"]]
    for tag,plan,answers in zip(CONFIG,item["plans"],replies,strict=True):
        c=answers[0]["proof"]
        proof(c,meta,plan["options"])
        stats["damaged_certificates"]+=damaged(c,meta,plan["options"])
        work=tracks[tag]
        stats["plans"]+=1
        work["rank"]+=c["rank"]
        work["coupled"]+=c["coupled"]
        work["erased"]+=len(c["erased"])
        work["components"]+=len(c["parts"])
        lengths=periods(c,meta,plan["options"])
        retained=profiles=0
        for j,(q,result,ref) in enumerate(zip(plan["queries"],answers,expected,strict=True)):
            i,kind,t=q
            actual=result["reply"]
            compare(actual,ref,meta["family"],meta["index"],q,tag)
            if j in (0,13,28,len(answers)-1):
                stats["damaged_fields"]+=damage(actual,ref)
            stats["queries"]+=1
            stats["wide"]+=kind.endswith("Big")
            stats["public"]+=ref["hits"]==[str(TIE)]
            stats["deadline"]+=ref["hits"]==[str(TIE)] and kind.startswith("run") and t==str(ref["elapsed"])
            stats["partial"]+=int(ref["partial"])>0
            need(result["periods"]==lengths)
            fresh=len(lengths) if j==0 else int(j in (4,6,7))
            built=sum(lengths) if j==0 else fresh*max(lengths)
            retained+=built
            profiles+=fresh
            need(result["built"]==built and result["reused"]==len(lengths)-fresh)
            need(result["retained"]==retained and result["profiles"]==profiles)
            work["built"]+=result["built"]
            work["reused"]+=result["reused"]
            work["suffix"]+=result["suffix"]
            work["steps"]+=int(result["steps"])
            if j in (1,2,3):
                work["edited_builds"]+=result["built"]
        work["final_profiles"]+=answers[-1]["profiles"]


def run(seed):
    stats=Counter()
    tracks={k:Counter() for k in CONFIG}
    data=[]
    roms=set()
    for item,paths,meta in build(seed,stats):
        replies=execute(item)
        inspect(item,paths,meta,replies,stats,tracks)
        data.append(dict(**meta,inputs=sha256(encode(item)).hexdigest(),answers=sha256(encode(replies)).hexdigest()))
        roms.add(bytes(item["board"]["devices"][0]["rom"]))
    need(len(roms)==32 and len(data)==64 and stats["plans"]==256 and stats["queries"]==59648)
    need(tracks["full"]["suffix"] and tracks["full"]["reused"] and tracks["full"]["built"])
    return dict(seed=seed,prior=316,images_sha256=sha256(b"".join(sorted(roms))).hexdigest(),
                totals=stats,tracks=tracks,records=data)


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1]),indent=2,sort_keys=True))
