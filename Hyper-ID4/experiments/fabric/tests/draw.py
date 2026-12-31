import ctypes as c
import hashlib
import json
from pathlib import Path
import random
import sys
from collections import Counter

BASE = Path(__file__).resolve().parents[1]
ROOT = BASE.parents[1]
sys.path.insert(0, str(BASE.parent/"events"))
from distant import Timeline, CPU, matches, require, unpack, U64

B, U, N, P = c.c_uint8, c.c_uint64, c.c_size_t, c.POINTER


class State(c.Structure):
    _fields_ = [("ram", U), ("regs", c.c_uint16), ("pc", B), ("flags", B)]

    def values(self):
        return self.pc, self.regs, self.flags, self.ram


class Port(c.Structure):
    _fields_ = [("s", State), ("hits", U)]


class Watch(c.Structure):
    _fields_ = [("mask", State), ("value", State), ("mask_op", B), ("value_op", B)]


class Device(c.Structure):
    _fields_ = [("engine", c.c_void_p), ("w", P(Watch)), ("n", N), ("public", U)]


class Wire(c.Structure):
    _fields_ = [("a", N), ("b", N), ("trigger", U), ("kind", c.c_int), ("index", B),
                ("digit", B), ("scale", c.c_int8), ("bias", c.c_int8), ("op", c.c_int)]


class Run(c.Structure):
    _fields_ = [(x, U) for x in "elapsed signals routed queries replays scalar certified folded native".split()] + [("saturated", c.c_bool)]


class Rom(c.Structure):
    _fields_ = [("data", B*256), ("length", c.c_uint16), ("hash", U)]


def state(t):
    pc, regs, flags, ram = t
    return State(ram, regs, pc, flags)


def load(binary):
    lib = c.CDLL(str(Path(binary).resolve()))
    addr = c.c_void_p
    for fn, result, args in (
        ("engine_new", addr, [P(Rom), c.c_int]), ("engine_free", None, [addr]),
        ("fabric_new", addr, [P(Device), N, P(Wire), N, c.c_int]),
        ("fabric_groups", N, [addr]), ("fabric_free", None, [addr]),
        ("fabric_run", c.c_bool, [addr, P(Port), N, U, U, P(Run)])):
        proc = getattr(lib, fn)
        proc.restype = result
        proc.argtypes = args
    return lib


class Plan:
    def __init__(self, lib, machines, links, strategy, policy):
        self.lib = lib
        self.d = (Device*len(machines))()
        for i, (code, watch, public) in enumerate(machines):
            rom = Rom((B*256)(*code), len(code), 0)
            words = (Watch*len(watch))(*(Watch(state(m), state(v), a, b) for m, v, a, b in watch))
            engine = lib.engine_new(rom, policy)
            require(engine)
            self.d[i] = Device(engine, words, len(words), public)
        edges = (Wire*len(links))(*(Wire(*w) for w in links))
        self.f = lib.fabric_new(self.d, len(self.d), edges, len(edges), strategy)
        require(self.f)
        components = [{i} for i in range(len(machines))]
        for a, b, mask, *_ in links:
            if mask & ~machines[a][2]:
                left, right = (next(g for g in components if v in g) for v in (a, b))
                if left != right:
                    left.update(right)
                    components.remove(right)
        require(lib.fabric_groups(self.f) == (1 if strategy < 2 else len(components)))

    def query(self, states, cap, window, answer, context):
        n = len(states)
        p = (Port*n)(*(Port(state(s), U64) for s in states))
        r = Run()
        require(self.lib.fabric_run(self.f, p, n, cap, window, r), context)
        actual = r.elapsed, r.routed, [x.hits for x in p], [x.s.values() for x in p]
        require(actual == answer, context, actual, answer)
        require(r.signals == sum(bool(h) for h in answer[2]) and not r.saturated, context)
        work = r.scalar+r.native+r.folded+r.certified
        require(work >= r.elapsed*n and (r.replays or work == r.elapsed*n), context)
        return r

    def free(self):
        self.lib.fabric_free(self.f)
        for d in self.d:
            self.lib.engine_free(d.engine)


def oracle(machines, links, states, cap, coverage):
    cpus = []
    for pc, regs, flags, ram in states:
        cpu = CPU()
        cpu.pc, cpu.r, cpu.flags, cpu.ram = pc, unpack(regs, 4), flags, unpack(ram, 16)
        cpus.append(cpu)
    exposed = [0]*len(cpus)
    now = total = 0
    while now < cap and not any(exposed):
        now += 1
        raw = []
        for i, (rom, watches, public) in enumerate(machines):
            cpu = cpus[i]
            opcode = rom[cpu.pc]
            h = matches(cpu.step(opcode), opcode, watches)
            raw.append(h)
            exposed[i] = h & public
        pending = {}
        for a, b, mask, kind, index, digit, scale, bias, op in links:
            if not raw[a] & mask:
                continue
            total += 1
            src = cpus[a]
            data = (src.ram, src.r, [src.flags], unpack(src.pc, 2))[kind][index]
            box = pending.setdefault((b, digit), [[], [], []])
            box[op].append((scale*data+bias) % 16)
            coverage["fields_"+str(kind)] += 1
            coverage["multi_trigger"] += (raw[a] & mask).bit_count() > 1
        for (b, digit), (adds, xors, writes) in pending.items():
            value = writes[-1] if writes else cpus[b].ram[digit]
            for x in xors:
                value ^= x
            cpus[b].ram[digit] = (value+sum(adds)) % 16
            coverage["three_modes"] += bool(writes and xors and adds)
            coverage["set_race"] += len(writes) > 1
    return now, total, exposed, [s.state() for s in cpus]


def generate(rng, index):
    n = rng.randint(3, 8)
    devices, init = [], []
    for i in range(n):
        first = rng.choice([0, 254, rng.randrange(256)])
        a = rng.randrange(16)
        op = rng.choice([17, 33, 49, 65, 81, 96, 112, 128])
        body = [176+a, op, 192+a] + rng.choice([[], [210, 96], [226, 112]])
        body.append(256-len(body))
        code = [rng.randrange(256) for j in range(256)]
        if index%8 != 7 or i == 0:
            for j, x in enumerate(body):
                code[(first+j)%256] = x
        any_store = ((0, 0, 0, 0), (0, 0, 0, 0), 240, 192)
        watches = [any_store, any_store,
                   ((0, 0, 3, 0), (0, 0, rng.randrange(4), 0), 240, 192),
                   ((0, 7, 0, 0), (0, rng.randrange(8), 0, 0), 240, 192)]
        if index%5 == 0 and not i:
            watches += [((1, 0, 0, 0), (1, 0, 0, 0), 255, 168)]*59+[any_store]
        public = (0, 1, 2, 4, 8, 12, 1 << 63, U64)[index%8] if not i or rng.randrange(2) else 0
        devices.append((code, watches, public))
        init.append((first, rng.getrandbits(16), rng.randrange(16), rng.getrandbits(64)))
    links = []
    for op in (0, 2, 1, 2):
        a = rng.randrange(n)
        kind = rng.randrange(4)
        links.append((a, 0, 3, kind, rng.randrange((16, 4, 1, 2)[kind]), 0,
                      rng.randint(-128, 127), rng.randint(-128, 127), op))
    for _ in range(2*n):
        a, b, kind = rng.randrange(n), rng.randrange(n), rng.randrange(4)
        links.append((a, b, rng.choice([1, 3, 4, 8, 12, 1 << 63]), kind,
                      rng.randrange((16, 4, 1, 2)[kind]), rng.randrange(16),
                      rng.randint(-128, 127), rng.randint(-128, 127), rng.randrange(3)))
    return devices, links, init


def far(lib):
    rom = bytes.fromhex(json.loads((ROOT/"tests/weighted.json").read_text())["ram64"])
    model = Timeline(rom, 0, 16, False, False)
    stop = model.ticks(16**11-1)+4*11+3
    any_op = ((0,)*4, (0,)*4, 0, 0)
    alarm = ((0,)*4, (0,)*4, 255, 203)
    machines = [([240], [any_op], 0)]*2+[(rom, [alarm], 1)]
    edges = [(1, 0, 1, 0, 0, 0, 1, 0, 0), (1, 1, 1, 0, 0, 0, 0, 1, 0),
             (2, 0, 1, 1, 0, 0, 3, 2, 1), (2, 0, 1, 0, 11, 0, 1, 0, 2)]
    start = [(0, 0, 0, 7), (0, 0, 0, 3), model.state(0)]
    results = []
    for mode in (3, 4):
        p = Plan(lib, machines, edges, mode, 0)
        for cap in (stop-1, stop, stop+1, 2*stop):
            t, hit = min(cap, stop), int(cap >= stop)
            x = (4+3+t-1 if hit else 7+3*t+t*(t-1)//2) % 16
            final = [(0, 0, 0, x), (0, 0, 0, (3+t)%16), model.state(t)]
            expected = t, 2*t+2*hit, [0, 0, hit], final
            r = p.query(start, cap, U64, expected, ("alarm", cap))
            require(r.certified and r.native and r.folded)
            if cap == 2*stop:
                results.append(dict(mode=mode, clock=t, replays=r.replays, queries=r.queries,
                                    native=r.native, folded=r.folded, certified=r.certified,
                                    scalar=r.scalar, messages=r.routed, state=final))
        p.free()
    require(results[0]["replays"] and not results[1]["replays"])
    return results


def main():
    lib = load(sys.argv[1])
    seed = sys.argv[2]
    rng = random.Random(int(seed, 16))
    counts = Counter()
    digest = hashlib.sha256()
    for index in range(96):
        devices, wires, states = generate(rng, index)
        plans = [Plan(lib, devices, wires, m, int(m == 0)) for m in range(5)]
        for episode in range(10):
            if episode:
                i = rng.randrange(len(states))
                a, b, c0, d = states[i]
                states[i] = a, b ^ rng.randrange(1, 65536), c0 ^ rng.randrange(1, 16), d ^ rng.getrandbits(64)
            cap = [3, 0, 401, 1, 127, 511, 17, 53, 28, 97][episode]
            expected = oracle(devices, wires, states, cap, counts)
            digest.update(json.dumps([states, cap, expected]).encode())
            now, total, hits, final = expected
            counts["oracle_steps"] += now*len(states)
            counts["transfers"] += total
            counts["tied_ports"] += sum(bool(h) for h in hits) > 1
            counts["quiet_routes"] += bool(total and not any(hits))
            for j, plan in enumerate(plans):
                w = [1, 19, 43, U64][(episode+index)%4]
                r = plan.query(states, cap, w, expected, (index, episode, j))
                counts["checks"] += 1
                counts["folded"] += bool(r.folded)
                counts["replay"] += bool(r.replays)
                require((j or not r.native) and (not j or not r.scalar))
            states = final
        for plan in plans:
            plan.free()
    require(all(counts[k] for k in ("replay", "folded", "tied_ports", "multi_trigger", "three_modes", "quiet_routes", "set_race")))
    print(json.dumps(dict(seed=seed, networks=96, episodes=960, counts=counts,
                          digest=digest.hexdigest(), distant=far(lib)), sort_keys=True, indent=2))


if __name__ == "__main__":
    main()
