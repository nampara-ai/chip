import json
import shutil
import subprocess
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from generate import image, control
from reference import HERE, Model, reference, encode, require

CHANGES=[
    ("period-weight", "long", "clocks+=q*u.weight+", "clocks+=0n+"),
    ("prefix-weight", "long", "BigInt(u.cost[j]);", "0n;"),
    ("single-pulse", "long", "count=q*u.flow+BigInt(u.events[j]);", "count=q+BigInt(u.events[j]);"),
    ("pulse-offset", "long", "count=q*u.flow+BigInt(u.events[j]);", "count=q*u.flow+BigInt(u.events[j])+1n;"),
    ("period-counts", "long", "counts[w.index]+=q*w.cycle+", "counts[w.index]+=0n+"),
    ("prefix-counts", "long", "+BigInt(w.values[j]);", "+0n;"),
    ("terminal-register", "long", "(s.regs&65520)|terminal.reg", "(s.regs&65520)|(s.regs&15)"),
    ("terminal-choice", "long", "if(!terminal&&!row.more)", "if(!row.more)"),
    ("period-input-state", "long", "state.ram[u.digit]=row.next;", "state.ram[u.digit]=u.rows[0].next;"),
    ("entry-parameters", "long", "const key=s.pc*65536+(s.regs&65520);", "const key=s.pc;"),
    ("transient-weight", "transient", "BigInt(cost[end]-cost[mu])", "BigInt(cost[end])"),
    ("last-flags", "flags", "state.flags|=best?best.value:s.flags&bit;", "state.flags|=best?best.value:0;"),
    ("flag-history", "flags", "state.flags|=best?best.value:s.flags&bit;", "state.flags|=s.flags&bit;"),
    ("public-cap", "public", "stop=earliest(u.hit,u.select(stop));", "stop=null;"),
    ("terminal-mask", "public", "q.hits=tail.hits;", "q.hits=[tail.hits[0]&((1n<<63n)-1n)];"),
    ("suffix-state", "suffix", "q.states=tail.states;", "q.states=q.states;"),
    ("suffix-counts", "suffix", "q.counts[j]+=BigInt(tail.counts[j]);", "q.counts[j]+=0n;"),
    ("wrong-clock", "suffix", "q.elapsed+=steps;", "q.elapsed+=steps+1n;"),
    ("nonlocal-delivery", "control", 'if(w.digit!==digit)reject("nonlocal delivery");', "if(w.digit!==digit)continue;"),
    ("invariant-change", "control", "if((r&65520)!==constants||valid!==65535)", "if(valid!==65535)"),
    ("wrong-target", "control", 'if(x!==digit)reject("nonlocal store");', ''),
    ("nonlocal-observation", "control", 'if(i!==digit)reject("nonlocal RAM observation");', "if(i!==digit)continue;")
]

NODE="""
"use strict";
const {compile}=require("./cascade/web/cascade.js");
const specs=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
const answers=[];
for(const {board,queries} of specs){
  for(const d of board.devices)d.publish=BigInt(d.publish);
  for(const w of board.wires)w.trigger=BigInt(w.trigger);
  const p=compile(board.devices,board.wires,"cascade");
  for(const {s,n,measure} of queries){
    const q=measure?p.measure([s],n):p.run([s],n);
    if(measure&&q.work.mode!=="cascade")throw Error("unexpected fallback");
    answers.push({elapsed:q.elapsed,states:q.states,counts:q.counts,hits:q.hits.map(String)});
  }
}
process.stdout.write(JSON.stringify(answers));
"""


def suites():
    seed="0"*64
    collection={}

    def add(name,board,states,cycles,model=None):
        inputs,truth=collection.setdefault(name,([],[]))
        queries=[]
        for start in states:
            machine=Model(board,start,model) if model else None
            for n in cycles:
                queries.append(dict(s=start,n=n,measure=bool(machine)))
                if machine:
                    truth.append(machine.request(None,n,Counter())[0])
                else:
                    truth.append(reference(board["devices"],board["wires"],[start],n,Counter()))
        inputs.append(dict(board=board,queries=queries))

    for i in range(4):
        board,states,meta=image(seed,"dense",i)
        add("long",board,states,[65,4097,1<<40],meta)
        add("suffix",board,states,[1,4,11,71,853])
        board,states,meta=image(seed,"transient",i)
        add("transient",board,states,[97,1<<40],meta)
        board,states,meta=image(seed,"public",i)
        add("public",board,states,[1<<36,1<<40],meta)
    for i in (0,2,3,4,5,7,8,9):
        board,states=control(seed,i)
        add("control",board,states,[9,99,511])
    rom=[0xB0,0x70,0xC0,0xE2,0xFC,0xB1,0x11,0xC1,0xFC]
    board=dict(devices=[dict(rom=rom,publish="0",watches=[])],wires=[])
    states=[dict(pc=0,flags=15,regs=16,ram=[x,6]+[0]*14) for x in (1,9,0)]
    add("flags",board,states,[5,10,15,23,31,64])
    return collection


def score(folder,source,suite):
    (folder/"cascade/web/cascade.js").write_text(source)
    requests,expected=suite
    output=subprocess.check_output(["node","-e",NODE],cwd=folder,input=encode(requests),timeout=30)
    rows=json.loads(output)
    wrong=[]
    for i,(q,want) in enumerate(zip(rows,expected,strict=True)):
        require(set(q)==set(want))
        if q!=want:
            wrong.append([i]+[k for k in sorted(want) if q[k]!=want[k]])
    return wrong


def run():
    probes=suites()
    clean=(HERE.parent/"web/cascade.js").read_text()
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)
        (folder/"cascade/web").mkdir(parents=True)
        for rel in ("weighted/web/weighted.js","weighted/web/costs.js","dispatch/web/compiler.js","projection/web/projection.js"):
            (folder/rel).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(HERE.parents[1]/rel,folder/rel)
        for name,suite in probes.items():
            require(not score(folder,clean,suite),name)
        print("original",sum(len(expected) for _,expected in probes.values()))
        for label,name,old,new in CHANGES:
            require(clean.count(old)==1,label)
            wrong=score(folder,clean.replace(old,new),probes[name])
            require(wrong,label)
            print(label,len(wrong),"first",*wrong[0])


if __name__=="__main__":
    run()
