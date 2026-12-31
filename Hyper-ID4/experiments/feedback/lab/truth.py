from pathlib import Path
from collections import Counter
from copy import deepcopy
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/"dispatch/lab"))
from campaign import reference, require, machine, snapshot, matches, deliver, encode
from id4 import reference as alu


def digits(group,state):
    return tuple(state["ram"][d] for d in group["digits"])


def put(group,state,values):
    for d,v in zip(group["digits"],values,strict=True):
        state["ram"][d] = v


def row(group,regs,old):
    values = list(old)
    counts = [0]*len(old)
    duration = 0
    fired = 0
    for i,r in enumerate(group["ops"]):
        value = values[i]^(regs>>12)
        rhs = regs>>(r["src"]*4)&15
        value,flags = alu(value,rhs,1 if r["sign"]==1 else 2,0)
        duration += 5
        if r["logic"]:
            duration += 1
            if not flags & ((r["body"][3]>>4)-12):
                value,flags = alu(value,regs>>12,r["logic"]>>4,flags)
                duration += 1
        values[i] = value
        counts[i] += 1
        if r["cross"]:
            values[0] = value
            counts[0] += 1
            duration += 1
        if i+1==len(old) and group["feeds"]:
            enabled = "bit" not in group or (values[0]<2 and value&2==group["bit"])
            if enabled:
                fired = 1
                x = values[0]
                if group["family"]=="mixed":
                    _,assign,xor,add = group["feeds"]
                    values[0] = (((x+assign["bias"])^(xor["scale"]*value+xor["bias"]))+
                                 add["scale"]*x+add["bias"]) & 15
                else:
                    w = group["feeds"][0]
                    z = value*w["scale"]+w["bias"]
                    values[0] = dict(set=z,xor=x^z,add=x+z)[w["mode"]]&15
        more = bool(flags&r["gate"]) and not r["last"]
        if not more:
            duration += r["depth"]+1
            break
    return (tuple(values), int(more), duration, fired, value, flags, *counts)


def join(x,y):
    return (y[0],x[1]+y[1],x[2]+y[2],x[3]+y[3],y[4],y[5],*(a+b for a,b in zip(x[6:],y[6:],strict=True)))


class Powers:
    def __init__(self,group,state):
        self.group = group
        self.start = digits(group,state)
        self.regs = state["regs"]
        self.lookup = {}

    def entry(self,key,power):
        tag = (key,power)
        if tag not in self.lookup:
            if power:
                a = self.entry(key,power-1)
                r = join(a,self.entry(a[0],power-1))
            else:
                r = row(self.group,self.regs,key)
            self.lookup[tag] = r
        return self.lookup[tag]

    def at(self,n):
        v = (self.start,0,0,0,None,None,*([0]*len(self.start)))
        while n:
            k = n.bit_length()-1
            v = join(v,self.entry(v[0],k))
            n ^= 1<<k
        return v

    def profile(self):
        states = {}
        events = hits = 0
        x = self.start
        while x not in states:
            states[x] = (len(states),events,hits)
            r = self.entry(x,0)
            x = r[0]
            events += r[1]
            hits += r[3]
        prefix,prior,count = states[x]
        return [prefix,len(states)-prefix,events-prior,hits-count]


class Truth:
    def __init__(self,board,state,meta):
        self.board,self.state,self.stop = board,state,meta["stop"]
        self.blocks = [Powers(g,state) for g in meta["groups"]]
        self.answers = {}

    def prefix(self,n):
        if n in self.answers:
            return self.answers[n]
        total = visible = 0
        visits = []
        results = []
        m = n
        for i,table in enumerate(self.blocks):
            visits.append(m)
            result = table.at(m)
            total += result[2]
            if i==self.stop:
                visible += result[3]
            m = result[1]
            results.append(result)
        require(m==0)
        self.answers[n] = total,visible,visits,results
        return self.answers[n]

    def request(self,mode,target,stats):
        clocks = mode=="run"
        n = 0
        if not clocks and self.stop is None:
            n = target
        else:
            for k in reversed(range(target.bit_length())):
                candidate = n+(1<<k)
                if candidate>target:
                    continue
                spent,hits,_,_ = self.prefix(candidate)
                if not hits and (not clocks or spent<=target):
                    n = candidate
        elapsed,hits,visits,results = self.prefix(n)
        require(not hits)
        before = self.prefix(n-1)[2] if n else visits
        state = deepcopy(self.state)
        counts = []
        for i,(block,r) in enumerate(zip(self.blocks,results,strict=True)):
            put(block.group,state,r[0])
            counts.extend(r[6:])
            counts.extend([r[3]]*len(block.group["feeds"]))
            if before[i]!=visits[i]:
                state["regs"] = (state["regs"]&65520)|r[4]
                state["flags"] = r[5]
        left = target-elapsed if clocks else 256 if target>n else 0
        answer = reference(self.board["devices"],self.board["wires"],[state],min(left,256),stats)
        tail = answer["elapsed"]
        require(tail<=left and n>=0)
        if int(answer["hits"][0]):
            require(self.prefix(n+1)[1] and tail>0 and answer["states"][0]["pc"]!=self.state["pc"])
        else:
            require(tail==left and elapsed+tail < self.prefix(n+1)[0])
        answer["elapsed"] += elapsed
        answer["counts"] = [a+b for a,b in zip(counts,answer["counts"],strict=True)]
        return answer,n,tail


class Scalar:
    def __init__(self,board,meta,state):
        self.meta,self.state = meta,state
        self.dev,self.wires = board["devices"][0],board["wires"]
        self.triggers = {op: [(j,w) for j,w in enumerate(self.dev["watches"]) if w["op"][1]==op] for op in range(192,208)}

    def check(self,j,old,entry,alt=False):
        groups = self.meta["groups"]
        block = groups[j]
        cpu = machine(self.state)
        if alt:
            cpu.flags ^= 15
            cpu.r[0] ^= 15
            cpu.ram = [x^15 for x in cpu.ram]
        cpu.pc = block["ops"][0]["pc"]%256
        for d,x in zip(block["digits"],old,strict=True):
            cpu.ram[d] = x
        start = snapshot(cpu)
        entrypc = self.state["pc"]
        nextpc = groups[j+1]["ops"][0]["pc"]%256 if j+1<len(groups) else -1
        count = [0]*len(self.wires)
        for t in range(1,257):
            op = self.dev["rom"][cpu.pc]
            cpu.step(op)
            if op in self.triggers:
                bits = sum(1<<i for i,w in self.triggers[op] if matches(cpu,op,w))
                deliver([cpu],self.wires,[bits],count,Counter())
            if cpu.pc in (entrypc,nextpc):
                break
        start.update(pc=nextpc if entry[1] else entrypc,regs=(start["regs"]&65520)|entry[4],flags=entry[5])
        put(block,start,entry[0])
        goal = [0]*len(count)
        offset = block["offset"]
        local = [*entry[6:],*([entry[3]]*len(block["feeds"]))]
        goal[offset:offset+len(local)] = local
        require(t==entry[2] and snapshot(cpu)==start and count==goal,entry,old,t,snapshot(cpu),start,goal,count)
