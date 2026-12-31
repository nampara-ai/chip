from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from boards import FAMILIES,TIE,NAMES,image,need

HERE=Path(__file__).resolve().parent
PARENT=HERE.parents[1]/"confluence/lab"
sys.path.insert(0,str(PARENT))
from scalar import Orbit,encode,key,reference


class Tape(Orbit):
    def __init__(self,board,initial,order,stats):
        dev,=board["devices"]
        self.initial=initial
        self.stats=stats
        self.public=int(dev["publish"])
        self.rom=dev["rom"]
        self.matches={}
        self.wires=board["wires"]
        for j,w in enumerate(dev["watches"]):
            mask,byte=w["op"]
            need(mask==255 and set(w)<= {"op","ram"})
            hits=[i for i,e in enumerate(self.wires) if int(e["trigger"])&(1<<j)]
            if hits or self.public&(1<<j):
                self.matches.setdefault(byte,[]).append((j,w.get("ram",[]),hits))
        s=deepcopy(initial)
        entry=s["pc"]
        counts=[0]*len(self.wires)
        self.ticks=[0]
        self.rows=[self.snapshot(s,counts,0,0)]
        self.events=[self.rows[0]]
        self.stop=None
        seen={key(s):0}
        t=0
        for n in range(1,1001):
            event=False
            for offset in range(1,257):
                event|=self.rom[s["pc"]]==192+order[-1]
                t+=1
                hit=self.step(s,counts)
                if hit or s["pc"]==entry:
                    break
            if hit:
                need(event and hit==TIE and counts[-1]==1 and s["pc"]!=entry)
                self.stop=self.snapshot(s,counts,t,n-1,offset,hit)
                break
            need(s["pc"]==entry)
            self.rows.append(self.snapshot(s,counts,t,n))
            self.ticks.append(t)
            if event:
                self.events.append(self.rows[-1])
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
        need(bool(self.stop)==bool(self.public))
        stats["scalar"]+=t
        stats["profiles"]+=1
        limit=47
        control=reference(board["devices"],self.wires,[initial],limit,Counter())
        compare=self.answer("run",limit)
        need(all(compare[k]==v for k,v in control.items()),"ISA control")


def prior():
    code='from study import prior;print(*sorted(x.hex() for x in prior()))'
    lines=subprocess.check_output([sys.executable,"-B","-c",code],cwd=PARENT).decode().split()
    values={bytes.fromhex(x) for x in lines}
    need(len(values)==212)
    old=json.loads((PARENT/"results.json").read_text())
    seed=(PARENT/"SEED").read_text().strip()
    need(seed==old["seed"])
    from importlib.util import spec_from_file_location,module_from_spec
    spec=spec_from_file_location("parent_images",PARENT/"boards.py")
    prior_module=module_from_spec(spec)
    spec.loader.exec_module(prior_module)
    recent=[bytes(prior_module.image(seed,r["family"],r["index"])[0]["devices"][0]["rom"]) for r in old["records"]]
    need(len(recent)==32 and sha256(b"".join(sorted(recent))).hexdigest()==old["images_sha256"])
    values.update(recent)
    need(len(values)==244)
    return values


def totals(q):
    return dict(clocks=str(q["elapsed"]),rounds=str(q["rounds"]),counts=list(map(str,q["counts"])))


def certificate(orbits,name,interior):
    b=orbits[name]
    if name in ("base","apart"):
        if name=="apart":
            left={key(r["states"][0]) for r in orbits["base"].rows}
            need(all(key(q["states"][0]) not in left for q in b.rows))
        return None
    donor="branch" if name=="child" and interior else "base"
    a=orbits[donor]
    def candidates(p):
        return p.rows[:p.events[1]["rounds"]+1] if interior else p.events[:2]
    before={key(q["states"][0]):q for q in reversed(candidates(a))}
    s=next(q for q in candidates(b) if key(q["states"][0]) in before)
    d=before[key(s["states"][0])]
    kind="anchor" if s==b.events[1] else "interior"
    if not interior or name=="branch":
        need(kind=="anchor" and d==a.events[1])
    else:
        need(kind=="interior" and 0<d["rounds"]<a.events[1]["rounds"]-1)
        need(b.events[1]["rounds"]-s["rounds"]==a.events[1]["rounds"]-d["rounds"])
        if name in ("shadow","child"):
            need(s["elapsed"]==d["elapsed"] and s["counts"]!=d["counts"])
        elif name=="inner":
            need(s["rounds"]==0 and d["rounds"]==5)
        else:
            need(s["elapsed"]!=d["elapsed"] and s["rounds"]-d["rounds"]==(-2 if name=="early" else 2))
    return dict(kind=kind,source=totals(s),donor=totals(d),state=s["states"][0],id=1+NAMES.index(donor))


def schedule(orbits,joins,serial):
    huge=(1<<1024)+serial
    schedule=[]
    for i,name in enumerate(NAMES):
        p=orbits[name]
        u=joins[i]["source"] if joins[i] else totals(p.events[1])
        t,n=int(u["clocks"]),int(u["rounds"])
        schedule.append((i,"runBig" if (serial+i)%2 else "measureBig",huge+i))
        for kind,v in (("run",t),("measure",n)):
            schedule.extend((i,kind,q) for q in sorted({0,max(0,v-1),v,v+1}))
        schedule.extend([(i,"run",1<<48),(i,"measure",1<<40)])
        if p.stop:
            for kind,v in (("run",p.stop["elapsed"]),("measure",p.stop["rounds"]+1)):
                schedule.extend((i,kind,v+j) for j in [-1,0,1])
        else:
            for kind,v,period in (("runBig",t,p.duration),("measureBig",n,p.period)):
                schedule.extend((i,kind,v+period*(1<<389)+j) for j in [-1,0,1])
        if name=="child":
            for kind,k in (("run","elapsed"),("measure","rounds")):
                schedule.extend((i,kind,p.events[1][k]+j) for j in [-1,0,1])
    schedule.extend((i,"runBig" if i%2 else "measureBig",huge-i) for i in (2,5,1,4,6,0,3,7))
    return [(i,k,str(n)) for i,k,n in schedule]


def prepare(board,starts,params,stats,serial):
    orbits={k:Tape(board,s,params["order"],stats) for k,s in starts.items()}
    inner=orbits["base"].rows[5]["states"][0]
    orbits["inner"]=Tape(board,inner,params["order"],stats)
    need(len({key(p.initial) for p in orbits.values()})==len(NAMES))
    span=orbits["base"].events[1]["rounds"]
    need(span==params["wait"]+16*(params["high"]-1))
    extensions=params["phase"] if orbits["base"].stop else 17
    plans=[]
    proofs=[]
    for interior in [True,False]:
        joins=[certificate(orbits,k,interior) for k in NAMES]
        options=dict(roots=8,slots=256,share=True,interior=interior)
        plans.append(dict(options=options,queries=schedule(orbits,joins,serial)))
        proofs.append(joins)
    options=dict(roots=8,slots=3*(extensions+1),share=False,interior=True)
    queries=[(i,"runBig" if k%2 else "measureBig",str((1<<1024)+k)) for k,i in enumerate((0,1,2,3,4,5,6,7,0,2,3,2,0))]
    plans.append(dict(options=options,queries=queries))
    proofs.append([None]*len(NAMES))
    item=dict(board=board,inputs=[orbits[k].initial for k in NAMES],plans=plans)
    return item,(orbits,proofs,extensions)


def score(got,expected):
    need(got==expected,got,expected)


def damage(got,expected):
    paths=[(k,) for k in ("elapsed","partial","rounds")]
    paths.extend(("states",0,k) for k in ("pc","regs","flags"))
    paths.extend(("states",0,"ram",i) for i in range(16))
    paths.append(("hits",0))
    paths.extend(("counts",j) for j in range(len(got["counts"])))
    for path in paths:
        r=deepcopy(got)
        x=r
        for k in path[:-1]:
            x=x[k]
        j=path[-1]
        old=x[j]
        x[j]=type(old)(int(old)^(1<<63 if path[0]=="hits" else 1))
        try:
            score(r,expected)
        except ValueError:
            continue
        raise ValueError(("missed change",path))
    return len(paths)


def inspect(item,proof,actual,stats):
    orbits,proofs,length=proof
    need(len(actual)==len(item["plans"]))
    report=[]
    for plan,joins,results,track in zip(item["plans"],proofs,actual,("full","edge","pressure"),strict=True):
        options=plan["options"]
        roots={}
        last=None
        id=0
        stats["plans"]+=1
        for (i,kind,budget),got in zip(plan["queries"],results,strict=True):
            name=NAMES[i]
            p=orbits[name]
            n=int(budget)
            answer=p.answer(kind,n)
            elapsed=answer["elapsed"]
            inc=kind.endswith("Big")
            if inc:
                for k in ("elapsed","rounds","partial"):
                    answer[k]=str(answer[k])
                answer["counts"]=list(map(str,answer["counts"]))
            score(got["reply"],answer)
            cold=i not in roots
            join=joins[i]
            built=length if not join else 1
            depth=2 if join and join["id"]>1 else int(bool(join))
            interior=bool(join and join["kind"]=="interior")
            evict=0
            if cold:
                id+=1
                if track=="pressure" and len(roots)==3:
                    del roots[next(iter(roots))]
                    evict=1
                roots[i]=dict(id=id,parent=join["id"] if join else None,slots=built+1,depth=depth,pins=0,
                              tail="public" if p.stop else "cycle")
                if join:
                    roots[join["id"]-1]["pins"]+=1
                stats[track+"_builds"]+=built
                if track=="full":
                    stats["damaged"]+=damage(got["reply"],answer)
                    if interior:
                        lead=p.events[1]["elapsed"]-int(join["source"]["clocks"])
                        need(lead>0)
                        stats["early_ticks"]+=lead
                        report.append(dict(name=name,lead=lead,source=join["source"]["clocks"],
                            donor=join["donor"]["clocks"],visits=join["source"]["rounds"]))
                        stats["interior"]+=1
                    stats["anchors"]+=bool(join and not interior)
                    stats["separate"]+=name=="apart"
                    stats["two_links"]+=depth==2
            else:
                roots[i]=roots.pop(i)
            equal=bool(cold and join)
            need(got.get("join")== (join if cold else None),name,got.get("join"),join)
            need(got["built"]==(built if cold else 0) and got["evicted"]==evict)
            need(got["joined"]==equal and got["interior"]==interior)
            need((got["searches"]>0)==(equal and interior))
            need(got["depth"]==depth and got["restored"]==(not cold and i!=last))
            last=i
            need(got["graph"]==list(roots.values()),got["graph"],roots)
            need(got["slots"]==sum(r["slots"] for r in roots.values())<=options["slots"])
            shared=bool(join and elapsed>int(join["source"]["clocks"]))
            reuse=elapsed-int(join["source"]["clocks"]) if shared else 0
            hops=int(shared)+int(depth==2 and elapsed>p.events[1]["elapsed"])
            need(got["shared"]==shared and int(got["reusedClocks"])==reuse and got["hops"]==hops)
            stats["replies"]+=1
            stats["arbitrary_precision"]+=inc
            stats["partial"]+=int(answer["partial"])>0
            stats["stops"]+=answer["hits"]==[str(TIE)]
            stats["restored"]+=got["restored"]
            stats["evicted"]+=evict
            stats[track+"_shared"]+=shared
            stats["two_hops"]+=hops==2
    return report


def construct(seed,family,i,stats):
    board,starts,params=image(seed,family,i)
    pair=[]
    for public in (False,True):
        b=deepcopy(board)
        if public:
            b["devices"][0]["publish"]=str(TIE)
        pair.append(prepare(b,starts,params,stats,i))
    return [x for x,y in pair],[y for x,y in pair],params


def run(seed):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed)
    previous=prior()
    roms=set()
    stats=Counter()
    rows=[]
    for family in FAMILIES:
        for i in range(8):
            cases,proofs,params=construct(seed,family,i,stats)
            rom=bytes(cases[0]["board"]["devices"][0]["rom"])
            need(len(rom)==256 and rom not in previous and rom not in roms)
            roms.add(rom)
            replies=json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(cases)))
            quiet,public=[inspect(c,p,r,stats) for c,p,r in zip(cases,proofs,replies,strict=True)]
            need(quiet==public and len(quiet)==5)
            rows.append(dict(family=family,index=i,rom=sha256(rom).hexdigest(),inputs=sha256(encode(cases)).hexdigest(),
                             answers=sha256(encode(replies)).hexdigest(),cuts=quiet,**params))
    return dict(seed=seed,prior=len(previous),images_sha256=sha256(b"".join(sorted(roms))).hexdigest(),
                names=NAMES,totals=stats,records=rows)


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1]),sort_keys=True,indent=2))
