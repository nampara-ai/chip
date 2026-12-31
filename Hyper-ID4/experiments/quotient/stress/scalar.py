import sys
from bisect import bisect_right
from collections import Counter
from pathlib import Path

from images import require

ROOT = Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parents[1]/"dispatch/lab"))
from campaign import machine, snapshot, reference


class Orbit:
    def __init__(self, board, start, stats):
        self.base = start
        self.entry = start["pc"]
        chip = machine(start)
        self.wires = board["wires"]
        self.stats = stats
        device, = board["devices"]
        self.rom = device["rom"]
        self.public = int(device["publish"])
        self.targets = {}
        for j, w in enumerate(device["watches"]):
            mask, op = w["op"]
            require(mask == 255 and set(w) <= {"op","ram"})
            self.targets.setdefault(op, []).append((1<<j, w.get("ram",[])))
        self.counts = [0]*len(self.wires)
        self.records = [self.record(chip,0,0,0,0)]
        self.clocks = [0]
        self.first = None
        self.stop = None
        active = {chip.state():0}
        elapsed = 0
        while True:
            rounds = len(self.records)-1
            for t in range(1,257):
                elapsed += 1
                hit = self.execute(chip,self.counts,elapsed)
                boundary = chip.pc == self.entry
                if hit or boundary:
                    break
            require(hit or boundary)
            q = self.record(chip,elapsed,rounds+int(boundary),0 if boundary else t,hit)
            if hit:
                self.stop = q
                break
            self.records.append(q)
            self.clocks.append(elapsed)
            key = chip.state()
            if key in active:
                self.offset = active[key]
                self.size = len(self.records)-1-self.offset
                self.duration = elapsed-self.clocks[self.offset]
                break
            require(len(active)<45000)
            active[key] = len(self.records)-1
        require(self.first is not None)
        self.stats["enumerated"] += elapsed
        d = min(self.first+1,500)
        other = reference(board["devices"], self.wires, [start], d, Counter())
        actual = self.query("run",d)
        for key in ["states","elapsed","hits","counts"]:
            require(other[key] == actual[key], key, "scalar agreement")
        self.stats["prefixes"] += 1

    def record(self,chip,time,rounds,partial,hits):
        return dict(states=[snapshot(chip)],counts=self.counts.copy(),hits=[str(hits)],
                    elapsed=time,rounds=rounds,partial=partial)

    def execute(self,chip,counts,elapsed=None):
        op = self.rom[chip.pc]
        chip.step(op)
        if op not in self.targets:
            return 0
        raw = 0
        for bit,conds in self.targets[op]:
            if all(((chip.ram[d]^v)&mask)==0 for d,mask,v in conds):
                raw |= bit
        if raw & (1<<15) and self.first is None:
            self.first = elapsed
        words = dict(reg=chip.r, ram=chip.ram, flags=[chip.flags], pc=[chip.pc&15,chip.pc>>4])
        deliveries = []
        for j,e in enumerate(self.wires):
            if raw & int(e["trigger"]):
                counts[j] += 1
                value = (words[e["field"]][e["index"]]*e["scale"]+e["bias"]) & 15
                deliveries.append((e["mode"],e["digit"],value))
        for phase in ("set","xor","add"):
            for mode,d,y in deliveries:
                if mode==phase:
                    x = chip.ram[d]
                    chip.ram[d] = y if mode=="set" else (y^x) if mode=="xor" else (y+x)&15
        return raw & self.public

    def query(self,kind,n):
        by_time = kind.startswith("run")
        laps = 0
        if self.stop:
            if n >= (self.stop["elapsed"] if by_time else len(self.records)):
                return self.stop
        else:
            base = self.clocks[self.offset] if by_time else self.offset
            length = self.duration if by_time else self.size
            if n >= base:
                laps, n = divmod(n-base,length)
                n += base
        j = bisect_right(self.clocks,n)-1 if by_time else n
        pending = n-self.clocks[j] if by_time else 0
        q = self.records[j]
        counts = q["counts"].copy()
        chip = machine(q["states"][0])
        for _ in range(pending):
            require(self.execute(chip,counts)==0 and chip.pc != self.entry)
        self.stats["tail"] += pending
        time = self.clocks[j]+pending
        rounds = j
        if laps:
            time += self.duration*laps
            rounds += self.size*laps
            for i in range(len(counts)):
                counts[i] += laps*(self.records[-1]["counts"][i]-self.records[self.offset]["counts"][i])
        return dict(states=[snapshot(chip)],counts=counts,hits=["0"],elapsed=time,rounds=rounds,partial=pending)
