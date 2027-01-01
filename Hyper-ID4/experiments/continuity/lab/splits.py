from bisect import bisect_right
from collections import Counter,defaultdict
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

HERE=Path(__file__).resolve().parent
LAB=HERE.parents[1]/"prism/lab"
sys.path.insert(0,str(LAB))
from images import FAMILIES,TIE,draw,need
from study import Tape,encode,key,prior,reference

WIDE=1<<64
SMALL=300000
SOURCE=(LAB/"SEED").read_text().strip()


def digest(x):
    return sha256(encode(x)).hexdigest()


class History:
    def __init__(self,tape,board,s,stats):
        self.rows=[]
        self.visits=defaultdict(list)
        s=deepcopy(s)
        seen={}
        counts=[0]*len(board["wires"])
        self.hit=0
        for j in range(1<<16):
            ident=key(s)
            self.rows.append((ident,tuple(counts)))
            self.visits[s["pc"]].append(j)
            if self.hit:
                break
            if ident in seen:
                self.base=seen[ident]
                self.period=j-self.base
                self.gain=[v-u for v,u in zip(counts,self.rows[self.base][1])]
                break
            seen[ident]=j
            self.hit=tape.step(s,counts)
        else:
            raise ValueError("missing whole state repeat")
        stats["histories"]+=1
        stats["ticks"]+=j
        self.end=j
        need(bool(self.hit)==bool(tape.public))
        limit=min(211,self.end)
        independent=reference(board["devices"],board["wires"],[self.state(0)],limit,Counter())
        stats["dispatch_ticks"]+=limit
        r=self.query(0,limit)
        need({k:r[k] for k in independent}==independent,"instruction check")

    def at(self,t):
        if self.hit:
            return min(t,self.end),0
        if t<self.base:
            return t,0
        q,r=divmod(t-self.base,self.period)
        return self.base+r,q

    def state(self,t):
        i,_=self.at(t)
        pc,regs,flags,ram=self.rows[i][0]
        return dict(pc=pc,regs=regs,flags=flags,ram=list(ram))

    def total(self,t):
        i,q=self.at(t)
        a=self.rows[i][1]
        if q:
            return [v+q*d for v,d in zip(a,self.gain)]
        return a

    def markers(self,pc,t):
        i,q=self.at(t)
        seq=self.visits[pc]
        k=bisect_right(seq,i)
        latest=seq[k-1] if k else -1
        if q:
            lo=bisect_right(seq,self.base)
            if lo<len(seq):
                latest=seq[k-1]+q*self.period if k>lo else seq[-1]+(q-1)*self.period
            k+=q*(len(seq)-lo)
        return k,latest

    def query(self,i,t):
        end=min(i+t,self.end) if self.hit else i+t
        pc=self.state(i)["pc"]
        k,last=self.markers(pc,end)
        n=k-self.markers(pc,i)[0]
        need(i<=last<=end and 0<=n<=end-i)
        return dict(states=[self.state(end)],counts=[b-a for a,b in zip(self.total(i),self.total(end))],
                    elapsed=end-i,hits=[str(self.hit if end==self.end else 0)],rounds=n,partial=end-last)


def change(s,edits):
    s=deepcopy(s)
    for field,index,mask in edits:
        if field=="ram":
            s[field][index]^=mask
        else:
            s[field]^=mask
    return s


def prepare(board,start,m,legacy,stats):
    tape=Tape(board,start,stats)
    hist=History(tape,board,start,stats)
    length=tape.ticks[1]
    for t in (0,length-1,length,SMALL,WIDE):
        need(tape.answer("run",t)==hist.query(0,t),"orbit crosscheck")
    jobs=[]
    expected=[]
    def add(i,edits,targets,category):
        prefix=hist.query(0,i)
        need(prefix["hits"]==["0"])
        s=change(prefix["states"][0],edits)
        ref=History(tape,board,s,stats) if edits else hist
        offset=0 if edits else i
        if ref.hit:
            delta=ref.end-offset
            need(delta>0)
            targets=[("run",delta-1),("run",delta),("runBig",delta+1),("runBig",WIDE-i)]
        queries=[]
        for method,t in targets:
            result=ref.query(offset,t)
            if not edits:
                whole=hist.query(0,i+t)
                need(whole["states"]==result["states"] and whole["hits"]==result["hits"])
                need(whole["elapsed"]==i+result["elapsed"])
                need(whole["counts"]==[u+v for u,v in zip(prefix["counts"],result["counts"])])
            queries.append(result)
        fresh=not legacy and (category!="quiet" or i in (1,length-1,mid) or i%8==0)
        jobs.append(dict(i=str(i),edit=edits,targets=[(k,str(v)) for k,v in targets],fresh=fresh))
        expected.append((category,prefix,s,queries))
    rom=board["devices"][0]["rom"]
    mid=next(i for i in range(1,length) if rom[hist.state(i-1)["pc"]]==172)
    if not hist.hit:
        for i in range(1,length):
            add(i,[],[("run",SMALL-i),("runBig",SMALL-i),("runBig",WIDE-i)],"quiet")
        if not legacy:
            i=(1<<85)+length
            add(i,[],[("runBig",(1<<153)+j) for j in (-1,0,1)],"late")
    else:
        for i in sorted({1,length-1,hist.end//2,hist.end-1}):
            add(i,[],[],"public")
    if not legacy:
        edits=[(mid,[("regs",0,4096),("flags",0,3),("ram",m["x"],2)]),
               (1,[("ram",m["b"],1),("ram",m["passive"],8),("regs",0,7)])]
        for i,edit in edits:
            add(i,edit,[("run",SMALL-i),("runBig",WIDE-i)],"publicEdit" if hist.hit else "quietEdit")
    return dict(board=board,start=start,legacy=legacy,jobs=jobs),hist.query(0,WIDE),expected


def equality(actual,expected,legacy):
    if actual["states"]!=expected["states"] or actual["hits"]!=expected["hits"]:
        return False
    if actual["elapsed"]!=str(expected["elapsed"]) or actual["counts"]!=list(map(str,expected["counts"])):
        return False
    if not legacy and actual["rounds"] is not None:
        if any(actual[k]!=str(expected[k]) for k in ("rounds","partial")):
            return False
    return True


def score(item,direct,expected,row,stats):
    legacy=item["legacy"]
    need(equality(row["direct"],direct,legacy),"direct")
    stats["direct"]+=1
    ordinal=0
    for j,(job,answer,truth) in enumerate(zip(item["jobs"],row["answers"],expected,strict=True)):
        category,prefix,s,queries=truth
        need(equality(answer["cut"],prefix,legacy) and answer["s"]==s,"split",j)
        stats["prefixes"]+=1
        for (method,budget),results,target in zip(job["targets"],answer["rows"],queries,strict=True):
            track="number" if method=="run" else "wide" if int(budget)>SMALL else "big"
            need(len(results)==1+int(job["fresh"]))
            for k,r in enumerate(results):
                stats["attempts"]+=1
                if category=="quiet" and not k:
                    stats["interior_"+track]+=1
                stats[category]+=1
                stats["fresh" if k else "shared"]+=1
                if "refusal" in r:
                    need(legacy and method=="runBig","unexpected refusal",r)
                    stats[track+"_refused"]+=1
                    stats["refused_"+r["refusal"]]+=1
                    continue
                need(equality(r,target,legacy),"answer mismatch",j,k,method,budget,r,target)
                stats["matched"]+=1
                stats["via_"+r["mode"]]+=1
                stats[("fresh_" if k else "shared_")+r["mode"]]+=1
                stats["published"]+=target["hits"]==[str(TIE)]
                stats["deadline"]+=target["hits"]==[str(TIE)] and int(budget)==target["elapsed"]
                stats["unknown_phase"]+=not legacy and r["rounds"] is None
                if not legacy and ordinal==0:
                    for field in ("elapsed","counts","states","hits"):
                        broken=deepcopy(r)
                        if field=="elapsed":
                            broken[field]=str(int(r[field])+1)
                        elif field=="states":
                            broken[field][0]["pc"]^=1
                        else:
                            broken[field][0]=str(int(r[field][0])^1)
                        need(not equality(broken,target,False),"surviving edit")
                        stats["corruptions"]+=1
                ordinal+=1


def run(seed,which):
    need(len(seed)==64 and bytes.fromhex(seed).hex()==seed and seed!=SOURCE)
    prior_images=prior()
    frozen={bytes(draw(SOURCE,f,i)[0]["devices"][0]["rom"]) for f in FAMILIES for i in range(8)}
    fresh={bytes(draw(seed,f,i)[0]["devices"][0]["rom"]) for f in FAMILIES for i in range(8)}
    need(len(fresh)==len(frozen)==32 and not (fresh&(prior_images|frozen)))
    out={}
    for name,token,legacy in [("control",SOURCE,True),("published",SOURCE,False),("draw",seed,False)]:
        if which!="all" and which!=name:
            continue
        records=[]
        stats=Counter()
        for f in FAMILIES:
            for i in range(8):
                board,starts,m=draw(token,f,i)
                device,=board["devices"]
                for publish in ([0] if legacy else [0,TIE]):
                    device["publish"]=str(publish)
                    item,one,expected=prepare(board,starts[0],m,legacy,stats)
                    raw=subprocess.check_output(["node",HERE/"run.js"],input=encode(item))
                    answers=json.loads(raw)
                    score(item,one,expected,answers,stats)
                    records.append(dict(family=f,index=i,public=bool(publish),image=sha256(bytes(device["rom"])).hexdigest(),
                                        queries=digest(item),oracle=digest([one,expected]),answers=digest(answers)))
        need(stats["attempts"]==stats["fresh"]+stats["shared"])
        if legacy:
            need(stats["prefixes"]==1368 and stats["big_refused"]==stats["wide_refused"]==384)
            need(stats["matched"]==stats["attempts"]-768 and stats["via_weighted"]==384)
        else:
            need(stats["attempts"]==stats["matched"] and stats["corruptions"]==256)
            need(stats["fresh"] and stats["published"] and stats["deadline"] and stats["late"])
        out[name]=dict(seed=token,totals=stats,records=records)
    print(json.dumps(out,sort_keys=True,indent=2))


if __name__=="__main__":
    run(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else "all")
