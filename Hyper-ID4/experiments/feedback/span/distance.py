from bisect import bisect_right
from copy import deepcopy
from functools import lru_cache
from pathlib import Path
import sys


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "dispatch/lab"))
from campaign import reference, require, encode, machine, snapshot, matches, deliver
from id4 import reference as alu


def plus(a, b):
    return tuple(x + y for x, y in zip(a, b, strict=True))


class Distance:
    def __init__(self, board, state, rows, stop):
        self.board = board
        self.state = state
        self.rows = rows
        self.stop = stop
        self.initial = [state["ram"][r["digit"]] for r in rows]
        self.zero = tuple(0 for _ in range(2 + len(board["wires"])))
        self.rank = []
        self.order = []
        self.inverse = []
        self.ready = []
        self.edges = []
        for i, row in enumerate(rows):
            transitions = [self.edge(i, u) for u in range(16)]
            self.edges.append(transitions)
            f = [t[0][i] for t in transitions]
            require(any(f[x ^ y] != f[x] ^ f[y] ^ f[0] for x in range(16) for y in range(16)))
            require(any(f[(x + y) % 16] != (f[x] + f[y] - f[0]) % 16 for x in range(16) for y in range(16)))
            require(len(set(f)) == 16)
            inverse = [f.index(u) for u in range(16)]
            self.inverse.append(inverse)
            p = inverse[0]
            self.ready.append(p)
            rank = {p: self.zero}
            walk = [p]
            while len(walk) < 16:
                v = walk[-1]
                u = inverse[v]
                require(u not in rank)
                end, charge, _ = transitions[u]
                rank[u] = plus(plus(rank[v], charge), self.distance(end[:i]))
                walk.append(u)
            require(walk[-1] == 0)
            self.rank.append(rank)
            self.order.append([(rank[x][0], x) for x in walk])
        self.head = self.distance(self.initial)
        self.restart, charge, _ = self.edges[-1][self.ready[-1]]
        self.period = plus(charge, self.distance(self.restart))
        require(0 < self.period[0] <= 1 << 64)
        self.visible = self.distance(self.initial[:stop]) if stop < 16 else None
        self.boundary = lru_cache(None)(self._boundary)

    def edge(self, i, u):
        lower = []
        charge = list(self.zero)
        charge[0] = 1
        charge[1] = i + 1
        for k in range(i + 1):
            row = self.rows[k]
            x = u if k == i else self.ready[k]
            arg = self.state["regs"] >> (4 * row["src"]) & 15
            v, flags = alu(x ^ (self.state["regs"] >> 12), arg, row["op"], 0)
            require(k == i or v == 0)
            joint = {}
            for j, wire, mode, scale, bias in row["effects"]:
                payload = (scale * v + bias) % 16
                actions = joint.setdefault(j, [lower[j], 0, 0])
                if mode == "set":
                    actions[0] = payload
                if mode == "xor":
                    actions[1] ^= payload
                if mode == "add":
                    actions[2] += payload
                charge[2 + wire] += 1
            for j, (base, mask, increment) in joint.items():
                lower[j] = ((base ^ mask) + increment) % 16
            if row["direct"] is not None:
                lower[row["direct"]] = v
            lower.append(v)
            charge[1] += 5 + int(row["direct"] is not None)
            charge[2 + k] += 1
            carry = (flags >> 1) & 1
            charge[2 + 16] += carry * (1 + int(row["direct"] is not None))
            charge[2 + 17] += 1 + carry * int(row["direct"] is not None)
        return lower, tuple(charge), flags

    def distance(self, x):
        return tuple(map(sum, zip(self.zero, *(self.rank[i][digit] for i, digit in enumerate(x)), strict=True)))

    def decode(self, n):
        if n <= self.head[0]:
            wraps, remain = 0, self.head[0] - n
            x = self.initial.copy()
        else:
            q, mod = divmod(n - self.head[0] - 1, self.period[0])
            wraps, remain = q + 1, self.period[0] - 1 - mod
            x = self.restart.copy()
        for i in reversed(range(16)):
            if remain < self.rank[i][x[i]][0]:
                index = bisect_right(self.order[i], (remain, 16)) - 1
                x[i] = self.order[i][index][1]
                prev = self.inverse[i][x[i]]
                x[:i] = self.edges[i][prev][0][:i]
            remain -= self.rank[i][x[i]][0]
        require(remain == 0)
        return wraps, x

    def _boundary(self, n):
        wraps, x = self.decode(n)
        d = self.distance(x)
        charge = tuple(h + p * wraps - rest for h, p, rest in zip(self.head, self.period, d, strict=True))
        require(charge[0] == n)
        return x, charge

    def invert(self, clocks):
        if clocks <= self.head[1]:
            start, end = 0, self.head[0]
        else:
            wraps = (clocks - self.head[1]) // self.period[1]
            start = self.head[0] + wraps * self.period[0]
            end = start + self.period[0]
        while start < end:
            mid = (start + end + 1) // 2
            if self.boundary(mid)[1][1] <= clocks:
                start = mid
            else:
                end = mid - 1
        return start

    def query(self, kind, goal, stats):
        by_time = kind.startswith("run")
        n = self.invert(goal) if by_time else goal
        if self.visible:
            n = min(self.visible[0], n)
        x, charge = self.boundary(n)
        state = deepcopy(self.state)
        for i, row in enumerate(self.rows):
            state["ram"][row["digit"]] = x[i]
        if n:
            old, v = self.boundary(n - 1)
            j = next((i for i in range(16) if old[i] != self.ready[i]), 15)
            final, cost, flags = self.edges[j][old[j]]
            require(final + old[j + 1:] == x and plus(v, cost) == charge)
            state["regs"] = state["regs"] & 65520 | final[j]
            state["flags"] = flags
        left = goal - charge[1] if by_time else (256 if n < goal else 0)
        q = reference(self.board["devices"], self.board["wires"], [state], min(left, 256), stats)
        partial = q["elapsed"]
        if int(q["hits"][0]):
            require(n == self.visible[0] and int(q["hits"][0]) == (1 << 63) + (1 << self.stop))
            require(partial == self.stop * (5 + int(self.rows[1]["direct"] is not None)) + 4)
        else:
            require(left == partial and charge[1] + partial < self.boundary(n + 1)[1][1])
        q["counts"] = list(plus(charge[2:], q["counts"]))
        q["elapsed"] += charge[1]
        q["hits"] = list(map(int, q["hits"]))
        return q, n, partial

    def audit(self, stats):
        dev = self.board["devices"][0]
        wires = self.board["wires"]
        candidates = {pc: [i for i, w in enumerate(dev["watches"]) if "pc" not in w or w["pc"][1] == pc]
                      for pc in range(256)}
        require(all("op" in w and w["op"][1] >> 4 == 12 for w in dev["watches"]))
        for j in range(16):
            for x in range(16):
                if x == self.ready[j] and j < 15:
                    continue
                start = deepcopy(self.state)
                for i in range(j + 1):
                    start["ram"][self.rows[i]["digit"]] = x if i == j else self.ready[i]
                cpu = machine(start)
                counts = [0] * len(wires)
                steps = 0
                while True:
                    byte = dev["rom"][cpu.pc]
                    cpu.step(byte)
                    steps += 1
                    require(steps <= 256)
                    if byte >> 4 == 12:
                        bits = sum(1 << k for k in candidates[cpu.pc] if matches(cpu, byte, dev["watches"][k]))
                        deliver([cpu], wires, [bits], counts, stats)
                    if cpu.pc == start["pc"]:
                        break
                wanted = deepcopy(start)
                end, charge, flags = self.edges[j][x]
                for k, val in enumerate(end):
                    wanted["ram"][self.rows[k]["digit"]] = val
                wanted["regs"] = (wanted["regs"] & 65520) | end[-1]
                wanted["flags"] = flags
                require(snapshot(cpu) == wanted and tuple([1, steps] + counts) == charge, j, x)
                stats["terminal_rows"] += 1
                stats["instructions"] += steps

    def ablate(self, stats):
        original = deepcopy(self.board)
        original["devices"][0]["publish"] = "0"
        ablated = deepcopy(original)
        last = self.rows[-1]
        if last["direct"] == 0:
            ablated["devices"][0]["rom"][(last["pc"] + 4) % 256] = 0
        else:
            changed = [idx for j, idx, *_ in last["effects"] if j == 0]
            require(len(changed) == 1)
            ablated["wires"][changed[0]].update(mode="add", scale=0, bias=0)
        schedules = []
        for u in range(16):
            seed = deepcopy(self.state)
            for i, row in enumerate(self.rows):
                seed["ram"][row["digit"]] = self.ready[i] if i < 15 else u
            test = []
            charge = self.edges[-1][u][1][1]
            for b in (original, ablated):
                q = reference(b["devices"], b["wires"], [seed], charge, stats)
                state = q["states"][0]
                require(state["pc"] == seed["pc"])
                test.append(state)
            a, b = test
            root = self.rows[0]["digit"]
            if a["ram"][root] == b["ram"][root]:
                continue
            expected = deepcopy(a)
            expected["ram"][root] = b["ram"][root]
            require(expected == b)
            for board, s in zip((original, ablated), test, strict=True):
                for r in range(1, 17):
                    q = reference(board["devices"], board["wires"], [s], 6, stats)
                    if q["states"][0]["pc"] != s["pc"]:
                        schedules.append(r)
                        break
                    s = q["states"][0]
            require(len(schedules) == 2 and schedules[0] != schedules[1])
            return dict(top=u, root=[a["ram"][root], b["ram"][root]], next=schedules)
        raise ValueError("no active feedback witness")

    def extrema(self):
        weights = [{u:self.period[0] * v[1] - self.period[1] * v[0] for u, v in table.items()} for table in self.rank]

        @lru_cache(None)
        def walk(seed):
            if not seed:
                return 0, 0
            j = len(seed) - 1
            u = seed[j]
            rest = seed[:j]
            lo, hi = 0, 0
            while True:
                low, high = walk(rest)
                lo = min(lo, low + weights[j][u])
                hi = max(hi, high + weights[j][u])
                if u == self.ready[j]:
                    return lo, hi
                nxt = self.edges[j][u][0]
                rest = tuple(nxt[:j])
                u = nxt[j]

        start = self.period[0] * self.head[1] - self.period[1] * self.head[0]
        a, b = walk(tuple(self.initial))
        c, d = walk(tuple(self.restart))
        return start - max(b, d), start - min(a, c)
