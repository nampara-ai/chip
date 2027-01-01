from collections import Counter
from copy import deepcopy
from hashlib import sha256
from importlib.util import module_from_spec,spec_from_file_location
import json
from pathlib import Path
import subprocess
import sys
from images import draw,FAMILIES,TIE,need

HERE=Path(__file__).resolve().parent
PARENT=HERE.parents[1]/"weave/lab"
sys.path.insert(0,str(PARENT))
spec=spec_from_file_location("weave_study",PARENT/"study.py")
base=module_from_spec(spec)
spec.loader.exec_module(base)
encode=base.encode
sys.path.remove(str(PARENT))


def prior():
    images=base.prior()
    old=json.loads((PARENT/"results.json").read_bytes())
    seed=(PARENT/"SEED").read_text().strip()
    need(seed==old["seed"])
    last=[bytes(base.image(seed,r["family"],r["index"])[0]["devices"][0]["rom"]) for r in old["records"]]
    need(len(last)==32 and sha256(b"".join(sorted(last))).hexdigest()==old["images_sha256"])
    images.update(last)
    need(len(images)==276)
    return images


def schedule(paths,ordinal):
    tasks=[]
    def add(i,kind,n):
        tasks.append((i,kind,str(n)))
    def far(i):
        add(i,"measureBig" if (len(tasks)+ordinal)%2 else "runBig",(1<<1024)+len(tasks)+ordinal)
    for j in range(8):
        add(j,"measure",j%4)
        add(j,"run",j*7)
    for i in [0,1,2,3,4,0,5,6,7,8,9,5,0,10,11,0,12,13,0,14,0,5,6,7,0]:
        far(i)
    for i,p in enumerate(paths):
        add(i,"run",1<<48)
        add(i,"measure",1<<40)
        if p.stop:
            for name,value in [("run",p.stop["elapsed"]),("measure",p.stop["rounds"]+1)]:
                for d in (-1,0,1):
                    add(i,name,value+d)
        else:
            laps=(1<<475)+ordinal+i
            for name,value in [("runBig",p.ticks[p.origin]+p.duration*laps),
                               ("measureBig",p.origin+p.period*laps)]:
                for d in (-1,0,1):
                    add(i,name,value+d)
    for i in (0,1,5,6,8,9,0,1,6,5,8,9,0):
        far(i)
        add(i,"measure",1)
    need(len(tasks)==187)
    return tasks


def tapes(board,inputs,params,stats):
    paths=[base.Tape(board,u,params["order"],stats) for u in inputs]
    need(len({base.key(u) for u in inputs})==15)
    first=(16*((16+params["fan"]-1)//params["fan"])+params["fan"]-1)//params["fan"]
    for p in paths:
        need(len(p.rows)<=273)
        need((p.events[1]["rounds"] if len(p.events)>1 else p.stop["rounds"]+1)==first)
    a=paths[0]
    for i in range(1,5):
        p=paths[i]
        for x,y in zip(a.rows,p.rows,strict=True):
            q=deepcopy(y)
            q["states"][0]["ram"][params["passive"]]^=i
            need(q==x)
    for i,j in ((5,0),(6,0),(7,0),(9,8)):
        p,q=paths[i],paths[j]
        x,y=p.rows[first-1],q.rows[first-1]
        need(x["states"]==y["states"],i,j,x,y)
    return paths


def build(seed,stats):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed)
    previous=prior()
    seen=set()
    for family in FAMILIES:
        for index in range(8):
            board,starts,params=draw(seed,family,index)
            dev,=board["devices"]
            rom=bytes(dev["rom"])
            need(len(rom)==256 and rom not in previous and rom not in seen)
            seen.add(rom)
            for publish in (0,TIE):
                dev["publish"]=str(publish)
                paths=tapes(board,starts,params,stats)
                queries=schedule(paths,len(seen))
                options=[{},dict(project=False),dict(adaptive=False,project=False)]
                plans=[dict(queries=queries,options=dict(roots=4,slots=52,**o)) for o in options]
                item=dict(board=deepcopy(board),inputs=starts,plans=plans)
                yield item,paths,dict(family=family,index=index,public=bool(publish),rom=sha256(rom).hexdigest(),**params)
    need(len(seen)==32)


def execute(item):
    return json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(item)))


def records(seed):
    for item,_,_ in build(seed,Counter()):
        yield item,execute(item)


def graph(reply,old,options):
    nodes={r["id"]:r for r in reply["graph"]}
    need(len(nodes)==len(reply["graph"])<=options["roots"])
    need(sum(r["slots"] for r in nodes.values())<=options["slots"])
    need(len(set(old)-set(nodes))==reply["evicted"])
    for i,r in nodes.items():
        need(1<=r["slots"]<=18)
        need(r["pins"]==sum(x["parent"]==i for x in nodes.values()))
        parent=r["parent"]
        if parent is None:
            need(r["depth"]==0)
        else:
            need(parent in nodes and r["depth"]==nodes[parent]["depth"]+1)
        if i in old:
            need(r["slots"]>=old[i]["slots"])
            if old[i]["pins"]:
                need(old[i]["tail"]==r["tail"])
    if reply["admission"]=="dense":
        need(list(nodes)==list(old) and nodes==old and not reply["built"] and not reply["shared"] and not reply["searches"])
    need(reply["projected"]==(reply["admission"]!="dense" and options.get("project",True)))
    need(reply["shared"]==(reply["hops"]>0))
    return nodes


class History:
    def __init__(self,options):
        self.options=options
        self.history=[]
        self.last=None
        self.identities={}
        self.serial=0

    def victims(self,key,old,current):
        pending={k:r for k,r in old.items() if k!=key}
        if key not in current:
            need(list(pending)==list(current))
            return
        row=current[key]
        adaptive=self.options.get("adaptive",True)
        loss=0
        while len(pending)>=self.options["roots"] or row["slots"]+sum(r["slots"] for r in pending.values())>self.options["slots"]:
            protected={r["parent"] for r in pending.values()}|{row["parent"]}
            leaves=[k for k in pending if k not in protected]
            need(leaves)
            frequency=lambda k:self.history.count(self.identities[k])
            victim=min(leaves,key=frequency) if adaptive else leaves[0]
            loss+=max(0,frequency(victim)-1)*pending.pop(victim)["slots"]
        need(list(current)==[*pending,key])
        if adaptive:
            need(loss<=max(0,row["frequency"]-1)*row["slots"])

    def inspect(self,i,got,old,current):
        if got["admission"]=="dense":
            return
        label=0 if i<5 and self.options.get("project",True) else i
        self.history.append(label)
        del self.history[:-4*self.options["roots"]]
        known={self.identities[k]:k for k in old}
        need(len(known)==len(old))
        resident=label in known
        if not resident:
            self.serial+=1
        key=known[label] if resident else self.serial
        need(got["restored"]==(resident and self.last!=label))
        self.last=label
        self.victims(key,old,current)
        kept=key in current
        need(got["admission"]==("bypass" if not kept else "resident" if resident else "admit"))
        need(set(current)-set(old)==({key} if kept and not resident else set()))
        if kept:
            self.identities[key]=label
            need(next(reversed(current))==key)
            need(current[key]["slots"]==got["built"]+(old[key]["slots"] if resident else 1))
        for k,r in current.items():
            need(r["frequency"]==self.history.count(self.identities[k]))
            if k!=key:
                need(old[k]["slots"]==r["slots"])


def inspect(item,paths,replies,stats,tracks):
    for name,plan,result in zip(("auto","unprojected","fixed"),item["plans"],replies,strict=True):
        stats["plans"]+=1
        work=tracks[name]
        old={}
        history=History(plan["options"])
        for j,((i,kind,budget),got) in enumerate(zip(plan["queries"],result,strict=True)):
            expected=paths[i].answer(kind,int(budget))
            wide=kind.endswith("Big")
            if wide:
                for field in ("elapsed","rounds","partial"):
                    expected[field]=str(expected[field])
                expected["counts"]=list(map(str,expected["counts"]))
            base.score(got["reply"],expected)
            current=graph(got,old,plan["options"])
            history.inspect(i,got,old,current)
            if j in (0,17,43,45):
                stats["damaged_fields"]+=base.damage(got["reply"],expected)
            if j==18:
                for fault in ("eviction","pins","capacity"):
                    altered=deepcopy(got)
                    if fault=="eviction":
                        altered["evicted"]+=1
                    elif fault=="pins":
                        altered["graph"][0]["pins"]+=1
                    else:
                        altered["graph"][0]["slots"]=plan["options"]["slots"]+1
                    try:
                        graph(altered,old,plan["options"])
                    except ValueError:
                        stats["damaged_receipts"]+=1
                    else:
                        raise ValueError(("missed receipt",fault))
            old=current
            stats["queries"]+=1
            stats["wide"]+=wide
            stats["partial"]+=int(expected["partial"])>0
            stats["public_stops"]+=expected["hits"]==[str(TIE)]
            stats["on_deadline"]+=kind.startswith("run") and expected["hits"]==[str(TIE)] and int(expected["elapsed"])==int(budget)
            work[got["admission"]]+=1
            work["search_"+got["search"]]+=1
            work["slots"]+=sum(r["slots"] for r in current.values())
            for k in ("built","evicted","projected","searches","joined","shared","restored","hops"):
                work[k]+=got[k]


def run(seed):
    stats=Counter()
    tracks={k:Counter() for k in ("auto","unprojected","fixed")}
    data=[]
    roms=set()
    for item,paths,meta in build(seed,stats):
        replies=execute(item)
        inspect(item,paths,replies,stats,tracks)
        data.append(dict(**meta,inputs=sha256(encode(item)).hexdigest(),answers=sha256(encode(replies)).hexdigest()))
        roms.add(bytes(item["board"]["devices"][0]["rom"]))
    need(len(roms)==32 and len(data)==64 and stats["queries"]==35904)
    for work in tracks.values():
        need(work["evicted"] and work["resident"] and work["built"])
    need(tracks["auto"]["projected"] and tracks["auto"]["dense"])
    need(tracks["fixed"]["searches"])
    return dict(seed=seed,prior=276,images_sha256=sha256(b"".join(sorted(roms))).hexdigest(),
                totals=stats,tracks=tracks,records=data)


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1]),indent=2,sort_keys=True))
