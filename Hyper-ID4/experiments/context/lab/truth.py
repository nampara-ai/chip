from bisect import bisect_right
from collections import Counter
from copy import deepcopy
from functools import lru_cache
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "dispatch/lab"))
from campaign import reference, require, encode, machine, snapshot, matches, deliver
from id4 import reference as alu


class Pulse:
    def __init__(self, row, regs):
        mask = regs >> 12
        step = regs >> (4 * row["src"]) & 15
        self.edges = [alu(x ^ mask, step, row["op"], 0) for x in range(16)]
        self.f = [v for v, _ in self.edges]
        require(any(self.f[x ^ y] != self.f[x] ^ self.f[y] ^ self.f[0] for x in range(16) for y in range(16)))
        require(any(self.f[(x + y) % 16] != (self.f[x] + self.f[y] - self.f[0]) % 16 for x in range(16) for y in range(16)))
        self.states, self.events, self.costs, self.pulses = [], [], [], []
        for start in range(16):
            states, events, costs, pulses = [start], [0], [0], []
            for k in range(16):
                v, flags = self.edges[states[-1]]
                if flags & (2 if row["carry"] else 1):
                    pulses.append(k + 1)
                skip = int(row["pad"] == 2 and bool(flags & row["test"]))
                states.append(v)
                events.append(len(pulses))
                costs.append(costs[-1] + 6 + row["pad"] - skip)
            require(states[-1] == start and len(set(states)) == 16)
            require(len(pulses) == (step if row["carry"] else 1))
            self.states.append(states)
            self.events.append(events)
            self.costs.append(costs)
            self.pulses.append(pulses)
        self.out = [self.states[0][i] for i in self.pulses[0]]

    def select(self, x, n):
        q, j = divmod(n - 1, len(self.out))
        return q * 16 + self.pulses[x][j]


def add(x, y):
    return tuple(a + b for a, b in zip(x, y, strict=True))


class Epochs:
    def __init__(self, board, state, rows):
        self.board, self.state, self.rows = board, state, rows
        self.devices = board["devices"]
        self.wires = board["wires"]
        self.cells = [r["d"] for r in rows]
        self.digits = [Pulse(r, state["regs"]) for r in rows]
        self.public = int(self.devices[0]["publish"])
        self.start = tuple(state["ram"][d] for d in self.cells)
        self.zero = (0,)*(2 + len(self.wires))
        self.seeds = [self.start]
        self.totals = [self.zero]
        seen = {}
        self.gaps = []
        self.root_pairs = set()
        while True:
            start = self.seeds[-1]
            n = 1
            for i in range(14, -1, -1):
                n = self.digits[i].select(start[i], n)
            state, charge = self.walk(start, n)
            require(charge[17] == 1)
            self.gaps.append(n)
            self.seeds.append(state)
            self.totals.append(add(self.totals[-1], charge))
            if state in seen:
                self.cut = seen[state]
                break
            seen[state] = len(self.seeds)-1
            require(len(seen) <= 16*len(self.digits[0].out)*len(self.digits[1].out))
        self.head = self.totals[self.cut]
        self.period = tuple(y-x for x, y in zip(self.head, self.totals[-1], strict=True))
        require(0 < self.period[0] <= 1 << 64)
        self.marks = [item[0] for item in self.totals]
        self.observed = len(self.root_pairs)
        self.boundary = lru_cache(maxsize=1024)(self._boundary)

    def walk(self, seed, n):
        if not n:
            return seed, self.zero
        ram = list(seed)
        charge = [n, 0] + [0]*len(self.wires)
        m = n
        for i, local in enumerate(self.digits):
            if not m:
                break
            x = seed[i]
            q, a = divmod(m, 16)
            charge[2+i] = m
            charge[1] += q*local.costs[x][16]+local.costs[x][a]
            ram[i] = local.states[x][a]
            m = q*len(local.out)+local.events[x][a]
        if charge[17]:
            require(charge[17] == 1)
            self.root_pairs.add(tuple(ram[:2]))
            updates = {}
            for idx, edge in enumerate(self.wires[16:], 16):
                if int(edge["trigger"]) == 1 << 16 and not ram[0] & 1:
                    continue
                charge[2+idx] = 1
                value = (ram[self.cells.index(edge["index"])]*edge["scale"]+edge["bias"]) % 16
                dst = self.cells.index(edge["digit"])
                op = updates.setdefault(dst, [ram[dst], 0, 0])
                if edge["mode"] == "set":
                    op[0] = value
                elif edge["mode"] == "xor":
                    op[1] ^= value
                else:
                    op[2] += value
            for dst, (base, mask, inc) in updates.items():
                ram[dst] = ((base ^ mask)+inc) % 16
            if self.rows[-1]["direct"] is not None:
                ram[self.rows[-1]["direct"]] = ram[15]
        return tuple(ram), tuple(charge)

    def _boundary(self, n):
        q = 0
        if n >= self.head[0]:
            q = (n-self.head[0]) // self.period[0]
            n -= q*self.period[0]
        j = bisect_right(self.marks, n)-1
        ram, charge = self.walk(self.seeds[j], n-self.marks[j])
        require(charge[17] == 0)
        total = tuple(a + b + q*c for a, b, c in zip(self.totals[j], charge, self.period, strict=True))
        return ram, total

    def invert(self, t):
        whole = max(0, (t-self.head[1]) // self.period[1])
        lo = self.head[0] + whole*self.period[0] if t >= self.head[1] else 0
        hi = lo + self.period[0] if t >= self.head[1] else self.head[0]
        if self.public:
            lo, hi = 0, self.marks[1]-1
        while lo < hi:
            mid = (hi+lo+1)//2
            if self.boundary(mid)[1][1] <= t:
                lo = mid
            else:
                hi = mid-1
        return lo

    def state_at(self, n):
        if not n:
            return self.state
        prior, previous = self.boundary(n-1)
        digits, charge = self.boundary(n)
        k = max(j for j in range(16) if charge[2+j] > previous[2+j])
        reg, flags = self.digits[k].edges[prior[k]]
        state = deepcopy(self.state)
        state["regs"] = (state["regs"] & 65520) | reg
        state["flags"] = flags
        for digit, value in zip(self.cells, digits):
            state["ram"][digit] = value
        return state

    def query(self, mode, target, stats):
        by_time = mode.startswith("run")
        n = self.invert(target) if by_time else target
        if self.public:
            n = min(n, self.marks[1]-1)
        charge = self.boundary(n)[1]
        rem = target-charge[1] if by_time else 256 if target>n else 0
        q = reference(self.devices, self.wires, [self.state_at(n)], min(rem, 256), stats)
        tail = q["elapsed"]
        if int(q["hits"][0]):
            require(n == self.marks[1]-1 and int(q["hits"][0]) == self.public)
        else:
            require(rem == tail and tail < self.boundary(n+1)[1][1]-charge[1])
        q["elapsed"] += charge[1]
        q["counts"] = add(q["counts"], charge[2:])
        return q, n, tail

    def audit(self, stats):
        board = deepcopy(self.board)
        board["devices"][0]["publish"] = "0"
        dev = board["devices"][0]
        inv = [tuple(local.f.index(d) for d in local.out) for local in self.digits]
        expect = self.digits[0].out
        witness = None
        candidates = {pc: [j for j, w in enumerate(dev["watches"]) if w["pc"][1] == pc] for pc in range(256)}
        for a in range(len(expect)):
            for b in range(len(inv[1])):
                for last in range(16):
                    values = list(self.start)
                    for k in range(15):
                        values[k] = inv[k][a if k == 0 else b if k == 1 else 0]
                    values[15] = last
                    start = deepcopy(self.state)
                    for cell, x in zip(self.cells, values):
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
                    output, cost = self.walk(values, 1)
                    require(steps == cost[1] and tuple(count) == cost[2:] and count[15] == 1)
                    require(tuple(got["ram"][d] for d in self.cells) == output)
                    reg, flags = self.digits[-1].edges[last]
                    require(got["regs"] == (self.state["regs"] & 65520) + reg and got["flags"] == flags)
                    stats["visits"] += 1
                    stats["steps"] += steps
                    if expect[a] == 1 and not witness:
                        witness = self.witness(board, start, stats)
        require(witness)
        return witness

    def witness(self, board, start, stats):
        muted = deepcopy(board)
        muted["wires"][17]["bias"] = 0
        zero = deepcopy(start)
        zero["ram"][self.cells[0]] = self.digits[0].f.index(0)
        def once(b, x):
            s = [x["ram"][k] for k in self.cells]
            charge = self.walk(s, 1)[1][1]
            q = reference(b["devices"], b["wires"], [x], charge, stats)
            require(q["states"][0]["pc"] == start["pc"])
            return q
        live, cold = once(board,start), once(muted,start)
        old = live["states"][0]
        quiet = cold["states"][0]
        x, y = (a["ram"][self.cells[0]] for a in (old,quiet))
        alternate = once(board,zero)
        require(alternate["counts"][17] == 0 and live["counts"][17] == 1)
        require(once(muted,zero) == alternate)
        require(x != y and live["counts"] == cold["counts"])
        check = deepcopy(old)
        check["ram"][self.cells[0]]=y
        require(check == quiet)
        def next_activation(s):
            cpu = machine(s)
            for k in range(1, 17):
                for t in range(256):
                    cpu.step(board["devices"][0]["rom"][cpu.pc])
                    if cpu.pc == self.rows[1]["start"] % 256:
                        return k
                    if cpu.pc == start["pc"]:
                        break
            raise ValueError("no pulse")
        schedule = list(map(next_activation, [old,quiet]))
        if schedule[0] != schedule[1]:
            rounds = min(schedule) + 1
            def through(b, first):
                cpu = machine(first["states"][0])
                n = 1
                for t in range(1, 256*(rounds-1) + 1):
                    cpu.step(b["devices"][0]["rom"][cpu.pc])
                    if cpu.pc == start["pc"]:
                        n += 1
                        if n == rounds:
                            break
                require(n == rounds)
                reply = reference(b["devices"], b["wires"], [start], first["elapsed"]+t, stats)
                require(reply["states"][0] == snapshot(cpu) and reply["counts"][15] == 1)
                return reply
            later = (through(board,live),through(muted,cold))
            require(abs(later[0]["counts"][1]-later[1]["counts"][1]) == 1)
            self.probe = dict(one=start, zero=zero, rounds=rounds)
            self.expected = (live, cold, alternate, alternate, *later)
            return dict(root=[x,y], second=schedule, top=start["ram"][self.cells[15]],
                        root_inputs=[zero["ram"][self.cells[0]],start["ram"][self.cells[0]]])


def extrema(model):
    degree, rate = model.period[:2]
    low = high = shift = 0
    for seed, before, after in zip(model.seeds[:-1], model.totals[:-1], model.totals[1:], strict=True):
        first = (-rate, 0, 0)
        stream = [first]
        for j, local in enumerate(model.digits):
            v = seed[j]
            delta = lower = upper = 0
            result = []
            for k in range(32 * len(stream)):
                weight, lo, hi = first if k == 0 else stream[(k-1) % len(stream)]
                lower = min(lower, delta + lo)
                upper = max(upper, delta + hi)
                delta += weight + degree * local.costs[v][1]
                pulse = j == 15 or local.events[v][1] != 0
                v = local.f[v]
                if pulse:
                    result.append((delta, lower, upper))
                    if j == 15 or len(result) == 1 + len(local.out)*len(stream):
                        break
                    delta = lower = upper = 0
            require(j == 15 or len(result) == 1 + len(local.out)*len(stream))
            first, stream = result[0], result[1:]
        delta, lower, upper = first
        low = min(low, shift + lower)
        high = max(high, shift + upper)
        require(delta == degree*(after[1]-before[1])-rate*(after[0]-before[0]))
        shift += delta
    require(low <= shift <= high)
    return low, high
