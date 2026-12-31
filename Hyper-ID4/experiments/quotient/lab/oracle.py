from copy import deepcopy
from functools import lru_cache
from itertools import product
from math import prod
from boards import HERE
from context.lab.truth import Epochs, Pulse, add, machine, matches, deliver, snapshot, require, reference, encode


class Intervals(Epochs):
    def __init__(self, board, state, rows):
        self.board, self.state, self.rows = board, state, rows
        self.devices = board["devices"]
        self.wires = board["wires"]
        self.cells = [r["d"] for r in rows]
        self.digits = [Pulse(r, state["regs"]) for r in rows]
        self.public = int(self.devices[0]["publish"])
        self.start = tuple(state["ram"][d] for d in self.cells)
        self.zero = (0,)*(2+len(self.wires))
        self.seeds = [self.start]
        self.totals = [self.zero]
        self.gaps, self.prefixes = [], set()
        self.capacity = prod(len(m.out) for m in self.digits[:-1])
        require(self.capacity in (45,75,225))
        self.candidates = [(i,w.get("ram",[])) for i,w in enumerate(self.devices[0]["watches"])
                           if w["op"][1] == 192+self.cells[15]]
        self.triggers = [int(w["trigger"]) for w in self.wires[16:]]
        seen = {}
        while True:
            v = self.seeds[-1]
            n = 1
            for i in range(14,-1,-1):
                n = self.digits[i].select(v[i],n)
            output, charge = self.walk(v,n)
            require(charge[17]==1 and self.walk(v,n-1)[1][17]==0)
            self.gaps.append(n)
            self.seeds.append(output)
            self.totals.append(add(self.totals[-1],charge))
            if output in seen:
                self.cut = seen[output]
                break
            seen[output] = len(self.seeds)-1
            require(len(seen)<=16*self.capacity)
        self.head = self.totals[self.cut]
        self.period = tuple(b-a for a,b in zip(self.head,self.totals[-1],strict=True))
        require(0 < self.period[0] <= 1 << 64)
        self.marks = [item[0] for item in self.totals]
        self.observed = len(self.prefixes)
        self.boundary = lru_cache(maxsize=1024)(self._boundary)
        require(self.boundary(self.head[0])[0] == self.boundary(self.head[0]+self.period[0])[0])
        self.deadline = self.totals[1][1] - 11 - self.digits[-1].costs[self.start[-1]][1]

    def walk(self, seed, n):
        ram = list(seed)
        costs = [n,0]+[0]*len(self.wires)
        visits = n
        for i, local in enumerate(self.digits):
            if not visits:
                break
            x = seed[i]
            q,a = divmod(visits,16)
            costs[2+i] = visits
            costs[1] += q*local.costs[x][16]+local.costs[x][a]
            ram[i] = local.states[x][a]
            visits = q*len(local.out)+local.events[x][a]
        if costs[17]:
            require(costs[17] == 1)
            self.prefixes.add(tuple(ram[:-1]))
            before = dict(zip(self.cells,ram,strict=True))
            bits = sum(1<<j for j,conds in self.candidates if all(
                before[d]&mask==value&mask for d,mask,value in conds))
            for op in ("set","xor","add"):
                for j,edge in enumerate(self.wires[16:]):
                    if edge["mode"] != op or not bits&self.triggers[j]:
                        continue
                    costs[18+j] = 1
                    value = (before[edge["index"]]*edge["scale"]+edge["bias"])%16
                    k = self.cells.index(edge["digit"])
                    ram[k] = value if op=="set" else ram[k]^value if op=="xor" else (ram[k]+value)%16
            if self.rows[-1]["direct"] is not None:
                ram[self.rows[-1]["direct"]] = ram[-1]
        return tuple(ram),tuple(costs)

    def audit(self, stats):
        board = deepcopy(self.board)
        dev = board["devices"][0]
        dev["publish"] = "0"
        inv = [tuple(d.f.index(v) for v in d.out) for d in self.digits[:-1]]
        candidates = {pc: [j for j,w in enumerate(dev["watches"]) if w["pc"][1]==pc]
                      for pc in range(256)}
        witness = None
        for ordinal, values in enumerate(product(*inv)):
            base = list(values)
            terminal = range(16) if ordinal < 2 else [(ordinal*11+3)&15]
            for last in terminal:
                start = deepcopy(self.state)
                for cell,x in zip(self.cells,base+[last],strict=True):
                    start["ram"][cell] = x
                cpu = machine(start)
                count = [0]*len(self.wires)
                steps = 0
                while True:
                    byte = dev["rom"][cpu.pc]
                    cpu.step(byte)
                    steps += 1
                    require(steps <= 256)
                    if byte >> 4 == 12:
                        bits = sum(1 << j for j in candidates[cpu.pc] if matches(cpu, byte, dev["watches"][j]))
                        deliver([cpu], self.wires, [bits], count, stats)
                    if cpu.pc == start["pc"]:
                        break
                got = snapshot(cpu)
                output, cost = self.walk(base+[last],1)
                require(steps == cost[1] and tuple(count) == cost[2:] and count[15]==1)
                require(tuple(got["ram"][d] for d in self.cells) == output)
                reg, flags = self.digits[-1].edges[last]
                require(got["regs"] == (self.state["regs"] & 65520)+reg and got["flags"] == flags)
                stats["visits"] += 1
                stats["steps"] += steps
            if witness is None and self.digits[0].f[base[0]] == 1:
                for last in range(16):
                    start["ram"][self.cells[-1]] = last
                    witness = self.witness(board,deepcopy(start),stats)
                    if witness:
                        break
        require(witness and len(self.prefixes)==self.capacity)
        return witness

    def paired(self, stats):
        root, last = self.cells[0], self.cells[15]
        local = self.digits[0]
        one = local.f.index(0)
        other = local.f.index(2)
        require(one in [local.f.index(u) for u in local.out] and 2 in local.out)
        for high in range(16):
            a = deepcopy(self.probe["zero"])
            a["ram"][last] = high
            b = deepcopy(a)
            b["ram"][root] = other
            require(a["ram"][root]==one)
            def advance(s,n):
                mid, charge = self.walk(tuple(s["ram"][j] for j in self.cells),1)
                ticks = charge[1]+self.walk(mid,n-1)[1][1]
                q = reference(self.devices,self.wires,[s],ticks,stats)
                require(q["states"][0]["pc"]==self.state["pc"])
                require(q["counts"][15:]==[1,1,0])
                return q
            x,y = advance(a,1),advance(b,1)
            require(x["counts"]==y["counts"] and x["hits"]==y["hits"])
            post = deepcopy(x["states"][0])
            left = post["ram"][root]
            right = y["states"][0]["ram"][root]
            require((left+2)%16==right)
            post["ram"][root] = right
            require(post==y["states"][0])
            schedule = [local.select(v,1) for v in (left,right)]
            if schedule[0]==schedule[1]:
                continue
            n = min(schedule)+1
            h,k = advance(a,n),advance(b,n)
            require(sorted([h["counts"][1],k["counts"][1]])==[1,2])
            require((h["counts"][1]==2)==(schedule[0]<schedule[1]))
            self.paired_probe = dict(a=a,b=b,n=n)
            self.paired_expected = [x,y,h,k]
            return dict(digits=[left,right],schedule=schedule)
        raise ValueError("no differing schedule after equal-payload correction")
