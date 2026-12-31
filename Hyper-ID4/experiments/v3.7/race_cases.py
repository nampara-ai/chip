import gzip
import hashlib
import json
from functools import cache
from statistics import median

from race_collect import HERE, BASE, ROMS, BUDGET, LABELS, VARIANTS, STREAM, COLD, require, state, pin, verify
from predictions import oracle, edge, requests, hash64, encoded, CAPS, BATCH, OLD, CONTROLLERS, CASCADES, HEADS
from measure import timer, sample, schedule, REPEATS, SAMPLES
from prepare import digest, library, direct, get
from sdk.runtime import _check

STREAM_BYTES = 8192 * 1024
FRESH = 3
PASSES = 2
SMALL = 10**6
AUDIT = ("exact_rounds","exact_cycles","edge_rounds","edge_cycles")
CALL = AUDIT + STREAM[2:]
METHOD = {k:("stream" if k in COLD else "affine" if k=="lfsr32" else "packed" if k in OLD else
             "controller" if k in CONTROLLERS else "cascade" if k in CASCADES else "stride") for k in ROMS}


def rows(path):
    with (gzip.open(path,"rt") if path.suffix==".gz" else path.open()) as f:
        return list(map(json.loads,f))


def meta(k,v):
    return v=="E37" and k in COLD


def exact_order():
    for i,k in enumerate(ROMS):
        for j,cap in enumerate(CAPS):
            labels=("E37",) if k in COLD else ("E36","E37")
            for run in range(SAMPLES+1):
                orders=labels[::-1] if (i+j+run)%2 else labels
                for tag in ("control",*orders):
                    yield k,cap,run,tag


def fixed_order():
    for run in range(REPEATS+1):
        for j,k in enumerate(COLD):
            pair=("E37","E36") if (run+j)%2 else ("E36","E37")
            for tag in pair:
                yield k,run,tag


def cold_order():
    for i in range(FRESH):
        for j,k in enumerate(ROMS):
            labels=VARIANTS[::-1] if (i+j)%2 else VARIANTS
            for v in labels:
                yield k,i,v


def result_mode(v):
    return "exact" if v.startswith("E") else "jit"


def history(k,rounds,y):
    missing={"ripple32":0x08888888,"scan32":1,"classify32":7}[k]
    steps=0
    while missing and steps<rounds:
        x=((y^(0x400007 if y&1 else 0))>>1) | ((y&1)<<31)
        if k=="ripple32":
            missing&=~x
        elif k=="scan32":
            missing&=int((y&15)==0)
        else:
            missing&=~(1,2,1,4)[y&3]
        y=x
        steps+=1
        require(steps<={"ripple32":32,"scan32":29,"classify32":96}[k],"history bound")
    return steps


def dig(b):
    return hashlib.sha256(b).hexdigest()


def positive(t):
    return type(t) is int and t>0


def match(got,want,label):
    require(type(got) is type(want) and got==want,(label,got,want))


class Cases:
    def __init__(self,work):
        from oracle import Oracle
        self.new=Oracle(work,{k:ROMS[k] for k in COLD})

    @cache
    def expected(self,k,n,indexed=True):
        if k in COLD:
            s,r,d,e,g=self.new.expected(k,n,indexed=indexed)
            h=history(k,r,self.new.word(r)) if r else 0
        else:
            s,r,d=oracle(k,n)
            e,g=edge(k,r,d)
            h=0
        require(0<=e<=r<=d<=n and e<=g<=d and r-e<=d-g
                and bool(e)==bool(g) and bool(r-e)==bool(d-g),"predicted charge")
        return tuple(s),(r,d,e,g,0,h)

    @cache
    def targets(self,k,v,n):
        s,acc=self.expected(k,n)
        if v.startswith("E") and (k not in COLD or meta(k,v)):
            return s,acc
        return s,(0,)*len(CALL)

    @cache
    def batch(self,k,cap):
        ns=requests(cap)
        entries=[self.expected(k,n) for n in ns]
        states,charges=zip(*entries,strict=True)
        raw=encoded(states)
        control=encoded((0,0,0,n) for n in ns)
        series=dict(zip(CALL,zip(*charges,strict=True),strict=True))
        tags={j:hash64(v) for j,v in series.items()}
        debit=series["exact_cycles"]
        for dose in debit:
            require(bool(dose)==(k not in COLD or cap>=SMALL),"recognition")
        metadata=dict(name=k,cap=cap,inputs=hash64(ns),states=dig(raw),control=dig(control),
                      charges=tags,minimum_credit=min(debit),maximum_tail=max(n-d for n,d in zip(ns,debit)),
                      median_edge_rounds=median(series["edge_rounds"]),max_edge_rounds=max(series["edge_rounds"]),
                      median_history=median(series["stream_history"]),max_history=max(series["stream_history"]))
        return ns,entries,raw,control,metadata

    @cache
    def assess(self,k,v):
        n=BUDGET[k]
        target,counters=self.targets(k,v,n)
        return target,dict(zip(CALL,counters,strict=True))

    def verify_cli(self,k,v,row):
        n=BUDGET[k]
        target,counters=self.assess(k,v)
        mode=result_mode(v)
        require(_check(row,n,mode)==target,(k,v,"cli endpoint"))
        for j,want in counters.items():
            field="skipped_cycles" if j=="exact_cycles" else "l4_"+j
            if j in STREAM and v in VARIANTS[:2]:
                require(field not in row,"unexpected v3.6 field")
                continue
            match(row[field],want,(k,v,field))
        if v in VARIANTS[2:]:
            live=meta(k,v)
            match(row["l4_stream_bytes"],STREAM_BYTES if live else 0,"stream index")
            t=row["l4_stream_build_ns"]
            require(positive(t) and t<=1e9*row["wall_s"] if live else type(t) is int and t==0,
                    "stream construction time")
        return target

    def modules(self,records):
        mapped={}
        sources={}
        for key,row in zip(((k,v) for versions in (("3.6","E36","scalar"),("3.7","E37"))
                           for k in ROMS for v in versions),records,strict=True):
            k,v=key
            n=BUDGET[k]
            require((row["name"],row["label"],row["hex"])==(k,v,ROMS[k]),"program identity")
            if v=="scalar":
                s=_check(row["result"],n,"scalar")
                require(s==self.expected(k,n)[0],(k,"fresh scalar oracle"))
                continue
            target=self.verify_cli(k,v,row["cli"])
            counters=self.assess(k,v)[1]
            expected=LABELS[int(v in VARIANTS[2:])]
            inputs=row["inputs"]
            require(inputs==sources.setdefault(expected,inputs),"mixed binary/source")
            require(set(row["sha256"])=={"code","native.so","audit.so","source.c"},"capture set")
            require(all(len(bytes.fromhex(x))==32 for x in row["sha256"].values()),"hash format")
            require(all(type(row[x]) is int and row[x]>=0 for x in ("text","data","bss")),"size fields")
            audit=row["audit"]
            counts=audit["counts"]
            require(tuple(audit["state"])==target,"instrumented endpoint")
            require(all(type(a) is int and 0<=a<=n for a in counts.values()),"audit bounds")
            require(counts["plain"]+counts["region_cycles"]+counts["dynamic_cycles"]+
                    counts.get("exact_cycles",0)==n,"audit total")
            require(bool(counts["dynamic_cycles"])==bool(counts["dynamic_rounds"]),"dynamic accounting")
            for x in AUDIT:
                match(counts.get(x,0),counters[x],"audited "+x)
            if meta(k,v):
                stream=audit["stream"]
                require(stream["stream_bytes"]==STREAM_BYTES and positive(stream["stream_build_ns"]),"audit index")
                for x in STREAM[2:]:
                    match(stream[x],counters[x],"audited "+x)
            if v.startswith("E"):
                h=HEADS.get(k,9 if k=="lfsr32" or k in COLD else 2)
                require(row["plans"]==({str(h):METHOD[k]} if counters["exact_cycles"] else {}),"plan coverage")
            else:
                require(row["packed"]==(k in OLD and k!="lfsr32"),"packed codegen")
                if k=="lfsr32":
                    require(counts["rounds"]*59==counts["region_cycles"]==((n-9)//59)*59,"fixed region debit")
                if row["packed"]:
                    require(oracle(k,n-counts["plain"]+2)[1:]==(counts["dynamic_rounds"],counts["dynamic_cycles"]),
                            "packed debit")
            if k in COLD and not meta(k,v):
                _,whole,charge=self.new.check(k,n)
                require((counts["dynamic_rounds"],counts["dynamic_cycles"])==(whole,charge),
                        (k,v,"dynamic debit",whole,charge,counts))
            mapped[key]=row
        for version,chain in sources.items():
            expected={p:h for p,h in pin(version)["sources"].items()
                      if p.split("/")[0] in {"include","layer1","layer2","layer3","layer4","src"} and p.endswith((".c",".h"))}
            binary=chain["build/hyper_cpu"]
            require(len(bytes.fromhex(binary))==32 and chain==dict(expected,**{"build/hyper_cpu":binary}),"pin inputs")
        for k in ROMS:
            require(mapped[k,"3.6"]["sha256"]==mapped[k,"3.7"]["sha256"],(k,"native bytes changed"))
        return mapped
