from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
import subprocess
import sys

from boards import image,FAMILIES,TIE,need
from scalar import Orbit,HERE,encode,key

OLD = HERE.parents[1]/"quotient"
NAMES = ("slow","shift","ahead","apart","flags","scratch","interior","reverse")


def prior():
    sys.path.insert(0,str(HERE.parents[1]))
    from quotient.stress.images import image as high,FAMILIES as kinds
    from quotient.lab.boards import population
    def seed(name):
        return (OLD/name/"SEED").read_text().strip()
    original = json.loads(subprocess.check_output([sys.executable,"-B",OLD.parent/"context/native/inputs.py"]))
    values = [bytes(b["board"]["devices"][0]["rom"]) for b in original["boards"]]
    for path in ("bench","adaptive/race"):
        ledger = json.loads((OLD.parent/"context"/path/"ledger.json").read_text())
        values.extend(bytes(g["b"]["devices"][0]["rom"]) for g in ledger["data"]["stimuli"] if not g["known"] and g["track"]!="long")
    fresh = [bytes(b["devices"][0]["rom"]) for k,i,(b,*_) in population(seed("lab")) if k!="prior"]
    fresh.extend(bytes(high(seed("stress"),k,i)[0]["devices"][0]["rom"]) for k in kinds for i in range(8))
    for group,file in [(values,OLD.parent/"context/tests/complete.json"),(fresh,OLD/"tests/unique.json")]:
        need(sha256(b"".join(sorted(group))).hexdigest()==json.loads(file.read_text())["digest"])
    need(len(set(values+fresh))==212)
    return set(values+fresh)


def certificate(a,b,name,params):
    ready = {}
    for j,r in enumerate(a.events):
        ready.setdefault(key(r["states"][0]),j)
    expected = dict(slow=(1,1),shift=(params["delay"],params["delay"]),ahead=(1,1+params["skip"]),
                    flags=(1,1),scratch=(1,1),interior=(0,5),reverse=(1,1))
    match = next(((i,ready[key(r["states"][0])]) for i,r in enumerate(b.events) if key(r["states"][0]) in ready),None)
    need(match==expected.get(name),name,match,params)
    if match is None:
        d = params["passive"]
        x,y = a.initial["ram"][d],b.initial["ram"][d]
        need((x^y).bit_count()==1)
        for p,v in ((a,x),(b,y)):
            need(all(q["states"][0]["ram"][d]==v for q in p.rows))
        return None,0
    i,j = match
    s,d = b.events[i],a.events[j]
    if name in ("slow","reverse","ahead","interior"):
        need(s["counts"]!=d["counts"] and s["rounds"]!=d["rounds"] and s["elapsed"]!=d["elapsed"])
    if name in ("slow","reverse"):
        different = False
        for t in range(1,min(s["elapsed"],d["elapsed"])):
            x,y = [p.answer("run",t)["states"][0] for p in (a,b)]
            if x["pc"]!=y["pc"] and x["flags"]!=y["flags"]:
                different = True
                break
        need(different)
    if name=="shift":
        need(s["counts"]!=d["counts"] and s["rounds"]==d["rounds"] and s["elapsed"]==d["elapsed"])
        for k in range(i):
            need(a.events[k]["states"]!=b.events[k]["states"])
    def totals(q):
        return dict(clocks=str(q["elapsed"]),rounds=str(q["rounds"]),counts=list(map(str,q["counts"])))
    return dict(source=totals(s),donor=totals(d),state=s["states"][0]),i


def schedule(a,b,join,index):
    cut = join["source"] if join else dict(clocks=b.events[1]["elapsed"],rounds=b.events[1]["rounds"])
    t,n = int(cut["clocks"]),int(cut["rounds"])
    huge = (1<<1024)+index
    order = ["runBig","measureBig"][::1 if index%2 else -1]
    q = [(0,order[0],huge),(1,order[1],huge+1)]
    for method,m in (("run",t),("measure",n)):
        q.extend((1,method,u) for u in sorted({0,1,max(0,m-1),m,m+1}))
    q.extend([(1,"run",1<<48),(1,"measure",1<<40),(1,order[0],10**100+index)])
    if b.stop:
        for kind,at in (("run",b.stop["elapsed"]),("measure",b.stop["rounds"]+1)):
            q.extend((1,kind,at+offset) for offset in (-1,0,1))
    else:
        for kind,at,period in (("runBig",t,b.duration),("measureBig",n,b.period)):
            q.extend((1,kind,at+(1<<400)*period+offset) for offset in (-1,0,1))
    q.extend([(0,"measureBig",huge+3),(1,"runBig",huge+4)])
    return [(i,k,str(v)) for i,k,v in q]


def prepare(board,starts,params,stats,index):
    orbits = {k:Orbit(board,s,params["order"],stats) for k,s in starts.items()}
    base = orbits["base"]
    orbits["interior"] = Orbit(board,base.events[5]["states"][0],params["order"],stats)
    if base.stop:
        need(len(base.events)==13)
    else:
        need(len(base.events)>=16)
    rows,proofs = [],[]
    for j,name in enumerate(NAMES):
        a,b = (orbits["slow"],base) if name=="reverse" else (base,orbits[name])
        join,built = certificate(a,b,name,params)
        queries = schedule(a,b,join,j+index)
        rows.append(dict(inputs=[a.initial,b.initial],queries=queries))
        proofs.append((a,b,join,built))
    return dict(board=board,plans=rows),proofs


def score(reply,expected):
    need(encode(reply)==encode(expected),reply,expected)


def damage(q,expected):
    paths = [(k,) for k in ("elapsed","partial","rounds")]
    paths.extend(("states",0,k) for k in ("pc","flags","regs"))
    paths.extend(("states",0,"ram",j) for j in range(16))
    paths.extend(("counts",j) for j in range(len(q["counts"])))
    paths.append(("hits",0))
    for path in paths:
        v = deepcopy(q)
        u = v
        for k in path[:-1]:
            u = u[k]
        old = u[path[-1]]
        val = int(old)^(1<<63 if path[0]=="hits" else 1)
        u[path[-1]] = type(old)(val)
        try:
            score(v,expected)
        except ValueError:
            continue
        raise ValueError(("unseen fault",path))
    return len(paths)


def inspect(case,proofs,actual,stats):
    need(len(actual)==len(proofs))
    report = []
    for name,plan,proof,group in zip(NAMES,case["plans"],proofs,actual):
        a,b,join,built = proof
        need(len(group)==len(plan["queries"]))
        need(group[1]["join"]==join,name,"join",group[1]["join"],join)
        if join:
            need(group[1]["built"]==built)
            stats["joins"] += 1
            if not built:
                stats["zero_extension"] += 1
        else:
            need(group[0]["built"]==group[1]["built"])
            stats["isolated"] += 1
        stats["plans"] += 1
        stats["donor_builds"] += group[0]["built"]
        stats["second_builds"] += group[1]["built"]
        for j,((source,kind,v),got) in enumerate(zip(plan["queries"],group)):
            n = int(v)
            wide = kind.endswith("Big")
            expected = (a,b)[source].answer(kind,n)
            if wide:
                for k in ("elapsed","rounds","partial"):
                    expected[k] = str(expected[k])
                expected["counts"] = list(map(str,expected["counts"]))
            score(got["reply"],expected)
            need(got["joined"]==(j==1 and bool(join)))
            after = bool(source and join and n>int(join["source"]["clocks" if kind.startswith("run") else "rounds"]))
            need(got["shared"]==after,name,v,got["shared"],after)
            need(got["restored"]==(j>=len(group)-2))
            need(j<2 or got["built"]==0)
            stats["replies"] += 1
            stats["wide"] += wide
            stats["partial"] += int(expected["partial"])>0
            stats["restores"] += got["restored"]
            stats["shared"] += after
            stats["public"] += expected["hits"]==[str(TIE)]
            if j==1:
                stats["damaged"] += damage(got["reply"],expected)
        report.append([group[0]["built"],group[1]["built"]])
    return report


def run(seed):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed)
    seen = prior()
    roms = set()
    stats = Counter()
    rows = []
    for family in FAMILIES:
        for i in range(8):
            board,starts,params = image(seed,family,i)
            rom = bytes(board["devices"][0]["rom"])
            need(rom not in seen and rom not in roms and len(rom)==256)
            roms.add(rom)
            pair = []
            for public in (False,True):
                b = deepcopy(board)
                if public:
                    b["devices"][0]["publish"] = str(TIE)
                pair.append(prepare(b,starts,params,stats,i))
            cases = [x for x,y in pair]
            output = json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(cases)))
            need(len(output)==2)
            builds = [inspect(x,y,z,stats) for (x,y),z in zip(pair,output)]
            rows.append(dict(family=family,index=i,rom=sha256(rom).hexdigest(),inputs=sha256(encode(cases)).hexdigest(),
                             answers=sha256(encode(output)).hexdigest(),built=builds,**params))
    return dict(seed=seed,prior=len(seen),images_sha256=sha256(b"".join(sorted(roms))).hexdigest(),
                pairs=NAMES,totals=stats,records=rows)


if __name__=="__main__":
    print(json.dumps(run(sys.argv[1]),indent=2,sort_keys=True))
