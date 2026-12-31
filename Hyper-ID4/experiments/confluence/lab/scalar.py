from bisect import bisect_right
from collections import Counter
from copy import deepcopy
from pathlib import Path
import sys
from boards import need,TIE

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/"dispatch/lab"))
from campaign import encode, reference


def execute(state,byte):
    group,x = divmod(byte,16)
    regs = state["regs"]
    a = regs%16
    f = state["flags"]
    state["pc"] = (state["pc"]+1)%256
    if group in (1,2,5):
        need(x in (1,2,3))
        b = regs>>(4*x)&15
        if group==5:
            out = a^b
        else:
            rhs = b if group==1 else 15-b
            t = a+rhs+(group==2)
            out = t%16
            carry3 = (a%8+rhs%8+(group==2))//8
            f = 8*(carry3^(t//16))+2*(t//16)
    elif group==11:
        out = state["ram"][x]
    elif group in (7,8):
        need(x==0)
        out = (2*a)%16 if group==7 else a//2
        f = (f&8)+2*(a//8 if group==7 else a%2)
    elif group==12:
        state["ram"][x] = a
        return
    elif group in (14,15):
        if group==15 or f&2:
            state["pc"] = (state["pc"]+(x+8)%16-9)%256
        return
    else:
        need(group==0)
        return
    state["regs"] = regs-a+out
    state["flags"] = (f&10)+4*(out>=8)+(out==0)


def key(s):
    return s["pc"],s["regs"],s["flags"],bytes(s["ram"])


class Orbit:
    def __init__(self,board,initial,order,stats):
        dev, = board["devices"]
        self.initial = initial
        self.stats = stats
        self.public = int(dev["publish"])
        self.rom = dev["rom"]
        self.matches = {}
        self.wires = board["wires"]
        for j,w in enumerate(dev["watches"]):
            mask,byte = w["op"]
            need(mask==255 and set(w)<= {"op","ram"})
            hits = [i for i,e in enumerate(self.wires) if int(e["trigger"])&(1<<j)]
            if hits or self.public&(1<<j):
                self.matches.setdefault(byte,[]).append((j,w.get("ram",[]),hits))
        s = deepcopy(initial)
        entry = s["pc"]
        counts = [0]*len(self.wires)
        self.ticks = [0]
        self.rows = [self.snapshot(s,counts,0,0)]
        self.events = [self.rows[0]]
        self.stop = None
        seen = {key(s):0}
        t = 0
        for n in range(1,10001):
            event = False
            for offset in range(1,257):
                byte = self.rom[s["pc"]]
                event |= byte==192+order[-1]
                t += 1
                hit = self.step(s,counts)
                if hit or s["pc"]==entry:
                    break
            if hit:
                need(event and hit==TIE and counts[-1]==1 and s["pc"]!=entry)
                self.stop = self.snapshot(s,counts,t,n-1,offset,hit)
                break
            need(s["pc"]==entry)
            self.rows.append(self.snapshot(s,counts,t,n))
            self.ticks.append(t)
            if event:
                self.events.append(self.rows[-1])
            identity = key(s)
            if identity in seen:
                self.origin = seen[identity]
                self.period = n-self.origin
                self.duration = t-self.ticks[self.origin]
                self.gain = [b-a for a,b in zip(self.rows[self.origin]["counts"],counts)]
                break
            seen[identity] = n
        else:
            raise ValueError("return bound")
        need(bool(self.stop)==bool(self.public))
        stats["scalar"] += t
        stats["profiles"] += 1
        limit = self.stop["elapsed"] if self.stop else self.events[1]["elapsed"]+1
        control = reference(board["devices"],self.wires,[initial],limit,Counter())
        compare = self.answer("run",limit)
        need(all(compare[k]==v for k,v in control.items()),"ISA control")

    @staticmethod
    def snapshot(s,counts,t,rounds,partial=0,hit=0):
        return dict(states=[{**s,"ram":s["ram"].copy()}],counts=counts.copy(),
                    elapsed=t,rounds=rounds,partial=partial,hits=[str(hit)])

    def step(self,s,counts):
        byte = self.rom[s["pc"]]
        execute(s,byte)
        if byte not in self.matches:
            return 0
        firing = set()
        hit = 0
        ram = s["ram"]
        for bit,tests,indices in self.matches[byte]:
            if all(ram[d]&mask==v for d,mask,v in tests):
                firing.update(indices)
                hit |= (1<<bit)&self.public
        target = ram.copy()
        for phase in ("set","xor","add"):
            for i in sorted(firing):
                e = self.wires[i]
                if e["mode"]!=phase:
                    continue
                counts[i] += 1
                x,d = e["index"],e["digit"]
                if e["field"]=="ram":
                    v = ram[x]
                elif e["field"]=="flags":
                    v = s["flags"]
                else:
                    v = s[e["field"] if e["field"]=="pc" else "regs"]>>(4*x)&15
                y = (e["scale"]*v+e["bias"])%16
                target[d] = y if phase=="set" else y^target[d] if phase=="xor" else (target[d]+y)%16
        s["ram"] = target
        return hit

    def answer(self,kind,budget):
        by_clock = kind.startswith("run")
        laps = 0
        if self.stop:
            if budget>=(self.stop["elapsed"] if by_clock else len(self.rows)):
                return deepcopy(self.stop)
        else:
            a,b = (self.ticks[self.origin],self.duration) if by_clock else (self.origin,self.period)
            if budget>=a:
                laps,rem = divmod(budget-a,b)
                budget = a+rem
        n = bisect_right(self.ticks,budget)-1 if by_clock else budget
        q = self.rows[n]
        r = deepcopy(q)
        if laps:
            r["rounds"] += self.period*laps
            r["elapsed"] += self.duration*laps
            r["counts"] = [x+y*laps for x,y in zip(q["counts"],self.gain)]
        delta = budget-self.ticks[n] if by_clock else 0
        for _ in range(delta):
            need(not self.step(r["states"][0],r["counts"]))
        self.stats["tails"] += delta
        r["elapsed"] += delta
        r["partial"] += delta
        return r
