import argparse
import hashlib
import json
import random
import subprocess
import sys
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "reference/ID4-3G/verify"))
from id4 import CPU

U64 = (1 << 64) - 1


def require(ok, *evidence):
    if not ok:
        raise AssertionError(evidence)


def unpack(x, n):
    return [x >> (4 * i) & 15 for i in range(n)]


def matches(post, op, watches):
    hits = 0
    for i, (mask, value, op_mask, op_value) in enumerate(watches):
        if (op ^ op_value) & op_mask:
            continue
        if all((x ^ y) & m == 0 for x, y, m in zip(post, value, mask, strict=True)):
            hits |= 1 << i
    return hits


class Timeline:
    def __init__(self, image, base, width, borrow, repeat):
        self.base, self.width, self.borrow = base, width, borrow
        self.code = image[:-1] + bytes([image[-2], image[-1] - 1]) if repeat else image
        self.reg = (image[1] >> 2) & 3
        self.period = 16 ** width
        self.high = self.period // 16
        self.word_mask = (self.period - 1) << (4 * base)
        self.fixed = 0xA09CDF47216B3E58 & ~self.word_mask
        self.store = len(self.code) - 2 - borrow
        self.stage = 5 + borrow
        self.last = self.stage - 1 + repeat
        self.lap = self.ticks(self.period)

    def ticks(self, n):
        return self.stage * sum(n >> (4 * i) for i in range(self.width - 1)) + self.last * (n // self.high)

    def entry(self, n):
        cpu = CPU()
        cpu.pc = 2
        cpu.flags = 11
        cpu.r = [13, 0, 0, 0]
        cpu.r[self.reg] = 1
        word = (~n if self.borrow else n) % self.period
        cpu.ram = unpack(self.fixed | (word << (4 * self.base)), 16)
        return cpu

    def traversal(self, n):
        cpu = self.entry(n)
        for _ in range(256):
            op = self.code[cpu.pc]
            post = cpu.step(op)
            yield post, op
            if cpu.pc == 2:
                return
        raise AssertionError("Reference failed to return")

    @lru_cache(maxsize=8192)
    def state(self, t):
        lo, hi = 0, t // self.stage + 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if self.ticks(mid) > t:
                hi = mid
            else:
                lo = mid
        cpu = self.entry(max(0, lo - 1))
        steps = t - self.ticks(max(0, lo - 1))
        require(0 <= steps < 512, t, lo, steps)
        for _ in range(steps):
            cpu.step(self.code[cpu.pc])
        return cpu.state()

    def validate(self):
        probes = {(j << (4 * d)) - 1 for d in range(self.width) for j in range(1, 17)}
        for n in probes:
            path = list(self.traversal(n))
            require(len(path) == self.ticks(n + 1) - self.ticks(n), n, len(path))
            require(path[-1][0][3] == self.entry(n + 1).state()[3], n)
        cpu = self.entry(0)
        t = 0
        for n in range(1, 4097):
            for _ in range(256):
                cpu.step(self.code[cpu.pc])
                t += 1
                if cpu.pc == 2:
                    break
            require(cpu.pc == 2 and t == self.ticks(n), n, t)
            if n % 257 == 0 or n == 4096:
                require(self.state(t) == cpu.state(), n, t)
        return len(probes)

    def watches(self):
        slot = self.base + self.width - 1
        target = 7 if self.borrow else 8
        op = 0xC0 + slot
        address = (255, 0, 0, 0)
        where = (self.store + 1, 0, 0, 0)
        mask = (255, 15, 0, 0)
        value = (self.store + 1, target, 0, 0)
        same = (mask, value, 255, op)
        yield "write", [(address, where, 255, op)]
        yield "impossible", [((255, 0, 5, 0), (self.store + 1, 0, 5, 0), 255, op)]
        previous = self.code[self.store - 1] & 240
        yield "race", [same, (mask, (self.store + 1, target ^ 1, 0, 0), 255, op),
                       (mask, (self.store, target, 0, 0), 240, previous)]
        ties = []
        for i in range(64):
            m = sum(15 << (4 * (self.base + j)) for j in range(6) if (i >> j) & 1)
            expected = m if self.borrow else 0
            ties.append(((255, 15, 0, m), (*value[:3], expected), 255, op))
        yield "ties", ties

    def schedule(self, watches):
        high_pc = 2 + (self.width - 1) * self.stage
        require(all(mask[0] == 255 and high_pc < value[0] < len(self.code)
                    for mask, value, _, _ in watches), watches)
        events = []
        for j in range(1, 17):
            n = self.high * j - 1
            for k, (post, op) in enumerate(self.traversal(n), 1):
                hits = matches(post, op, watches)
                if hits:
                    t = self.ticks(n) + k
                    require(post == self.state(t), post, t)
                    events.append((t, hits))
        for j in range(1, 17):
            n = self.high * j - 1
            start = self.ticks(n)
            cpu = self.entry(n)
            cpu.pc, regs, cpu.flags, ram = self.state(start)
            cpu.r, cpu.ram = unpack(regs, 4), unpack(ram, 16)
            for k in range(1, self.ticks(n + 1) - start + 1):
                op = self.code[cpu.pc]
                state = cpu.step(op)
                hit = matches(state, op, watches)
                if hit:
                    require(self.expected(events, start, k) == (*state, k, hit), n, k)
                    break
            else:
                require(self.expected(events, start, k) == (*state, k, 0), n, k)
        return events

    def expected(self, schedule, start, limit):
        t, hits = min((((t - start - 1) % self.lap + 1, mask)
                       for t, mask in schedule), default=(limit + 1, 0))
        if t > limit:
            t, hits = limit, 0
        return (*self.state(start + t), t, hits)

    def queries(self, schedule):
        rng = random.Random(82131)
        pairs = {(0, n) for n in (0, 1, 2, 3, 10 ** 9, 10 ** 12, U64 - 1, U64)}
        for _ in range(48):
            pairs.add((rng.randrange(self.lap), rng.getrandbits(64)))
        for t, _ in schedule:
            for start in (t - 2, t - 1, t, t + 1, t // 2, t - U64):
                if start < 0:
                    continue
                hit, mask = self.expected(schedule, start, U64)[-2:]
                limits = (hit - 1, hit, min(U64, hit + 1)) if mask else (U64,)
                pairs.update((start, u) for u in limits)
        for start, limit in sorted(pairs):
            yield start, (*self.state(start), limit), self.expected(schedule, start, limit)


def check(got, expected, actions):
    require(got[:6] == expected, expected, got)
    elapsed, _, certified, scalar, blocks = got[4:]
    require(certified + scalar == elapsed and 0 <= blocks <= certified and
            bool(certified) == bool(blocks) and blocks + scalar <= actions, got, actions)
    if elapsed > 10 ** 12:
        require(certified > 0, got)


def run(binary, nodes, model, watches, rows, schedule):
    lines = [[len(model.code), *model.code], [len(watches)]]
    lines += [[*mask, *value, m, v] for mask, value, m, v in watches]
    required = min(52, max(expected[4] for _, _, expected in rows).bit_length() - 6)
    fuel = [(i * 29) % 113 for i in range(len(rows))]
    lines += [[nodes, required, len(rows)]]
    lines += [[*args, f] for (_, args, _), f in zip(rows, fuel, strict=True)]
    data = "".join(" ".join(map(str, line)) + "\n" for line in lines)
    result = subprocess.run([binary], input=data, text=True, stdout=subprocess.PIPE, check=True)
    info, *out = [tuple(map(int, line.split())) for line in result.stdout.splitlines()]
    require(len(info) == 4 and required <= info[0] <= 64, info)
    complete, prefix, suffix = out[::3], out[1::3], out[2::3]
    splits = 0
    for (start, _, expected), f, got, a, b in zip(rows, fuel, complete, prefix, suffix, strict=True):
        check(got, expected, 65536)
        check(a, model.expected(schedule, start, a[4]), f)
        require(a[4] <= got[4] and (a[4] == got[4] or a[7] + a[8] == f), got, a)
        check(b, (*got[:4], got[4] - a[4], got[5] if not a[5] else 0), 65536)
        splits += 0 < a[4] < got[4]
    return dict(levels=info[0], nodes=info[1], head=info[2], bytes=info[3], splits=splits,
                max_scalar=max(x[7] for x in complete), max_blocks=max(x[8] for x in complete))


def campaign(binary, nodes):
    fixtures = json.loads((ROOT / "tests/weighted.json").read_text())
    cases = [("ram64", 0, 16, False, False), ("borrow64", 0, 16, True, False),
             ("borrow44", 3, 11, True, False), ("counter32", 0, 8, False, False),
             ("ram64", 0, 16, False, True)]
    for name, *args in cases:
        model = Timeline(bytes.fromhex(fixtures[name]), *args)
        if args[-1]:
            name += "_double"
        checks = model.validate()
        for group, watches in model.watches():
            schedule = model.schedule(watches)
            require(len(schedule) == dict(write=16, ties=1, race=3, impossible=0)[group], name, group, schedule)
            rows = list(model.queries(schedule))
            max_hits = sum(row[4] == U64 and row[5] != 0 for _, _, row in rows)
            if group == "ties":
                require(schedule[0][1] == U64, schedule)
                if model.width == 16:
                    require(max_hits > 0, name)
            record = dict(case=name, watch=group, depth_probes_per_rom=checks, queries=len(rows),
                          over_trillion=sum(row[4] > 10 ** 12 for _, _, row in rows),
                          hits=sum(row[5] != 0 for _, _, row in rows), max_hits=max_hits,
                          sha256=hashlib.sha256(json.dumps(rows).encode()).hexdigest())
            if max_hits:
                record["at_uint64_max"] = [(start, row) for _, start, row in rows if row[4] == U64 and row[5]]
            if binary:
                record.update(run(binary, nodes, model, watches, rows, schedule))
            print(json.dumps(record), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--binary", type=Path)
    parser.add_argument("--nodes", type=int, default=0)
    parser.add_argument("--oracle-only", action="store_true")
    options = parser.parse_args()
    if options.binary or options.oracle_only:
        campaign(options.binary.resolve() if options.binary else None, options.nodes)
    else:
        with TemporaryDirectory() as temp:
            test = Path(temp) / "distant"
            subprocess.run(["gcc", "-std=c17", "-O3", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                            HERE / "distant.c", HERE / "events.c", "-o", test], check=True)
            campaign(test, options.nodes)
