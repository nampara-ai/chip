from collections import defaultdict
from functools import cache
import json
from math import prod
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

here=Path(__file__).resolve().parent
exp=here.parents[1]
chip=exp.parent
sys.path[:0]=[str(exp/"v3.7"),str(exp/"v3.6")]
from oracle import Oracle,ORDER,P
import predictions as prior
from queries import FIELDS


deadlines=[10**9,2**80+1,2**127+12345]


def need(test,*context):
    if not test:
        raise ValueError(context)


def words(name,t):
    width,offset,sign,unit=FIELDS[name]
    modulus=16**width
    length=5 if sign==1 else 6

    def clock(n):
        visits=[n//(16**i) if sign==1 else -(-n//(16**i)) for i in range(width)]
        return 2+length*sum(visits)-visits[-1]

    def memory(n):
        return ((n*sign)%modulus)<<(4*offset)

    lo,hi=0,t+1
    while hi-lo>1:
        mid=(lo+hi)//2
        if clock(mid)<=t:
            lo=mid
        else:
            hi=mid
    need(lo>0 and clock(lo)<=t<clock(lo+1),name,t)
    regs=1<<(4*unit)
    cpu=prior.cpu_from((2,regs,0,memory(lo-1)))
    for tick in range(clock(lo-1)+1,t+1):
        cpu.step(prior.BYTES[name][cpu.pc])
        need((cpu.pc==2)==(tick==clock(lo)),name,t,tick)
        if tick==clock(lo):
            need(cpu.state()[3]==memory(lo),name,t,"counter")
    return cpu.state()


def generator(stream):
    @cache
    def period(name):
        if name in ORDER:
            return 9,stream.charge(name,P)
        if name=="hist32":
            return 4,prior.orbit().price(1<<32)
        if name=="timer":
            return 6,prior.timer(prod(prior.RADIX))[0]
        if name=="mix32":
            return 2,prior.ticks32(1<<32,True)-2
        if name=="counter12":
            return 3,prior.ticks12(4096)-3
        if name in prior.CONTROLLERS or name=="c12_down":
            states,prefix,start=prior.itinerary(name)
            return prior.HEADS[name]+prefix[start],prefix[-1]-prefix[start]
        raise ValueError(name)

    @cache
    def known(name,t):
        need(500<=t<2**64,name,t)
        if name in ORDER:
            return stream.check(name,t)[0]
        return prior.oracle(name,t)[0]

    @cache
    def anchor(name):
        boot,cost=period(name)
        need(cost>0,name,cost)
        start=boot+cost*max(1,-(-500//cost))
        need(known(name,start)==known(name,start+cost),name,start,cost)
        return start,cost

    def state(name,t):
        if name in FIELDS:
            return words(name,t)
        if name=="lfsr32":
            return prior.oracle(name,t)[0]
        start,cost=anchor(name)
        small=t if t<start else start+(t-start)%cost
        need(known(name,small)==known(name,small+cost),name,t,"one-lap discrepancy")
        return known(name,small)

    return state


def catalog(state):
    out={}
    for name in prior.ROMS:
        results=[]
        for clock in deadlines:
            endpoint=state(name,clock)
            earlier=state(name,clock-103)
            check=prior.advance(name,prior.cpu_from(earlier),103)
            need(endpoint==check,name,clock,"scalar approach")
            later=prior.advance(name,prior.cpu_from(endpoint),1)
            need(later==state(name,clock+1),name,clock,"scalar successor")
            pc,regs,flags,ram=endpoint
            need(0<=pc<256 and 0<=regs<65536 and 0<=flags<16 and 0<=ram<2**64,name)
            results.append([pc,regs,flags,str(ram)])
        out[name]=results
    return out


def historical(computed):
    records=list(map(json.loads,(exp/"v3.8/results/race.jsonl").read_text().splitlines()))
    need(records[0]["native"]==deadlines[0] and len(records)==89,"archive")
    seen=defaultdict(set)
    for r in records[1:]:
        name=r["name"]
        a,b,c,d=r["start"]
        need(computed[name][0]==[a,b,c,str(d)],name,"historical endpoint")
        seen[name].add((r["version"],r["exact"]))
    need(set(seen)==set(computed),"archive coverage")
    need(all(x=={(37,0),(38,0),(37,1),(38,1)} for x in seen.values()),"archive modes")


def produce(cache_path):
    standard=json.loads((chip/"tests/weighted.json").read_text())
    need(standard==prior.ROMS and len(standard)==16,"fixture identity")
    stream=Oracle(cache_path,standard)
    results=catalog(generator(stream))
    historical(results)
    print(json.dumps(results,sort_keys=True,indent=2))


if __name__=="__main__":
    if len(sys.argv)==1:
        with TemporaryDirectory() as tmp:
            produce(tmp)
    elif len(sys.argv)==2:
        produce(sys.argv[1])
    else:
        raise ValueError("optional directory for v3.7 marks")
