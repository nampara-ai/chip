import ctypes as c
import hashlib
import json
from pathlib import Path
import random
import subprocess
import sys
import tempfile
from collections import Counter

BASE = Path(__file__).resolve().parents[1]
ROOT = BASE.parents[1]
sys.path.insert(0, str(ROOT/"reference/ID4-3G/verify"))
from id4 import CPU

U, N, B = c.c_uint64, c.c_size_t, c.c_uint8
ptr = c.POINTER


class State(c.Structure):
    _fields_ = [("ram", U), ("regs", c.c_uint16), ("pc", B), ("flags", B)]


class Rom(c.Structure):
    _fields_ = [("data", B*256), ("length", c.c_uint16), ("hash", U)]


class Watch(c.Structure):
    _fields_ = [("mask", State), ("value", State), ("opmask", B), ("opcode", B)]


class Link(c.Structure):
    _fields_ = [("a", N), ("b", N), ("trigger", U), ("digit", B), ("delta", c.c_int8)]


class Unit(c.Structure):
    pass


Unit._fields_ = [("runtime", c.c_void_p), ("watch", ptr(Watch)), ("count", N),
                 ("children", ptr(Unit)), ("arity", N), ("links", ptr(Link)),
                 ("routes", N), ("forward", U), ("fold", c.c_bool)]


class Port(c.Structure):
    _fields_ = [("state", State), ("hits", U)]


class Stats(c.Structure):
    fields = "elapsed signals routes kept queries replays windows scalar certified folds folded".split()
    _fields_ = [(name, U) for name in fields] + [("saturated", c.c_bool)]


class Options(c.Structure):
    _fields_ = [(name, c.c_uint) for name in ("nodes", "slots", "policy")]


def require(ok, *detail):
    if not ok:
        raise AssertionError(detail)


def library(directory):
    path = Path(directory)/"network.so"
    subprocess.run(["gcc", "-std=c17", "-O3", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                    "-shared", "-fPIC", BASE/"runtime.c", BASE/"tree.c", "-o", path], check=True)
    lib = c.CDLL(str(path))
    lib.id4_runtime_new.argtypes = [ptr(Rom), Options]
    lib.id4_runtime_new.restype = c.c_void_p
    lib.id4_runtime_free.argtypes = [c.c_void_p]
    lib.id4_runtime_free.restype = None
    lib.id4_tree_until.argtypes = [ptr(Unit), ptr(Port), N, U, U, ptr(Stats)]
    lib.id4_tree_until.restype = c.c_bool
    return lib


def machine(rng, i):
    cpu = CPU()
    lane = 0 if i < 2 else rng.randrange(4)
    start = rng.choice([0, 254, rng.randrange(256)])
    body = [176+lane, rng.choice([17, 33]) if i >= 2 else 17, 192+lane]
    body += rng.choice([[], [210, 96], [224+2, 112]]) if i >= 2 else []
    body.append(256-len(body))
    cpu.pc = start
    cpu.r[1] = 1
    cpu.ram[lane] = 0 if i < 2 else rng.randrange(16)
    code = [0]*256
    for j, op in enumerate(body):
        code[(start+j)%256] = op
    shift = 4*lane
    watches = [(0, 0, 0, 0, 255, 192+lane),
               (1 << shift, 1 << shift, 0, 0, 240, 192),
               (7 << shift, 3 << shift, 4, 0, 240, 192)]
    return cpu, code, watches, lane


def subtree(rng, first, n):
    if n == 1:
        return first
    cut = rng.randrange(1, n)
    edges = [(rng.randrange(n), rng.randrange(n), rng.randrange(1, 8),
              rng.randrange(4), rng.choice([-7, -1, 1, 5])) for _ in range(2*n)]
    return rng.choice([1, 3, 5, 7]), edges, [subtree(rng, first, cut), subtree(rng, first+cut, n-cut)]


def network(rng, n):
    hidden = (0, [(0, 1, 1, 0, 1), (1, 0, 1, 0, 1)], [0, 1])
    edges = [(2, 0, 1, 0, 5), (n-1, 2, 3, 0, 1), (2, 2, 1, 0, 1)]
    return 0, edges, [hidden, subtree(rng, 2, n-3), n-1]


def flatten(node, start, edges):
    if isinstance(node, int):
        require(node == start)
        return [7]
    forward, links, children = node
    masks = []
    for child in children:
        masks.extend(flatten(child, start+len(masks), edges))
    for src, dst, bits, digit, delta in links:
        edges.append((start+src, start+dst, masks[src]&bits, digit, delta))
    return [x&forward for x in masks]


def oracle(machines, root, limit):
    edges = []
    output = flatten(root, 0, edges)
    routes, elapsed = 0, 0
    hits = [0]*len(output)
    while elapsed < limit and not any(hits):
        elapsed += 1
        for i, (cpu, code, watches, _) in enumerate(machines):
            op = code[cpu.pc]
            _, _, flags, ram = cpu.step(op)
            hits[i] = sum(1 << k for k, (rm, rv, fm, fv, om, ov) in enumerate(watches)
                          if ram&rm == rv and flags&fm == fv and op&om == ov)
        for src, dst, trigger, digit, delta in edges:
            if trigger&hits[src]:
                bank = machines[dst][0].ram
                bank[digit] = (bank[digit]+delta)%16
                routes += 1
        hits = [h&m for h, m in zip(hits, output, strict=True)]
    return elapsed, routes, hits, [x[0].state() for x in machines]


def build(node, leaves, fold):
    if isinstance(node, int):
        return leaves[node]
    forward, links, children = node
    group = (Unit*len(children))(*(build(k, leaves, fold) for k in children))
    table = (Link*len(links))(*(Link(*a) for a in links))
    return Unit(None, None, 0, group, len(group), table, len(table), forward, fold)


def exercise(lib, rng, i, reports, digest):
    n = rng.randrange(6, 10)
    machines = [machine(rng, j) for j in range(n)]
    _, edges, children = network(rng, n)
    cpu, code, watches, digit = machines[-1]
    value = (cpu.ram[digit] + (1 if code[(cpu.pc+1)%256] == 17 else -1)) % 16
    watches[0] = (15 << (4*digit), value << (4*digit), 0, 0, 255, 192+digit)
    runtimes, bank = [], []
    try:
        for policy in (0, 1, 2):
            leaves = []
            for _, code, watches, _ in machines:
                rt = lib.id4_runtime_new(Rom((B*256)(*code), 256, 0), Options(4096, 2, policy))
                require(rt)
                runtimes.append(rt)
                table = (Watch*3)(*(Watch(State(ram=rm, flags=fm), State(ram=rv, flags=fv), om, ov)
                                    for rm, rv, fm, fv, om, ov in watches))
                leaves.append(Unit(rt, table, 3))
            bank.append(leaves)
        for j, (forward, limit) in enumerate([(1, 3), (0, 1025), (7, 0), (6, 151),
                                                (4, 193), (0, 257), (3, 44), (7, 110), (4, 256), (0, 1025)]):
            counts = reports['quiet_extension' if j == 9 else 'original']
            if 2 <= j < 9:
                cpu, _, _, lane = rng.choice(machines)
                cpu.ram[lane] ^= rng.randrange(1, 16)
                cpu.flags ^= 3
                cpu.r[1] ^= 2
                counts["edits"] += 1
            root = (forward, edges, children)
            if j == 9:
                inner = [(a-2, b-2, mask, digit, delta) for a, b, mask, digit, delta in edges if b >= 2]
                root = (0, [], [children[0], (0, inner, children[1:])])
            initial = [m[0].state() for m in machines]
            dt, routes, hits, states = oracle(machines, root, limit)
            digest.update(json.dumps([initial, dt, routes, hits, states]).encode())
            counts["scenarios"] += 1
            counts["routes"] += routes
            counts["steps"] += dt*n
            counts["ties"] += sum(map(bool, hits)) > 1
            counts["quiet_routes"] += bool(routes and not any(hits))
            for policy, fold, window in [(1, False, 1), (2, False, 307), (2, True, 307), (0, True, 17)]:
                ports = (Port*n)(*(Port(State(ram, reg, pc, flags), 7) for pc, reg, flags, ram in initial))
                tree = build(root, bank[policy], fold)
                s = Stats()
                require(lib.id4_tree_until(tree, ports, n, limit, window, s))
                got = [(p.state.pc, p.state.regs, p.state.flags, p.state.ram) for p in ports]
                require(dt == s.elapsed and routes == s.routes and hits == [p.hits for p in ports]
                        and s.signals == sum(map(bool, hits)) and states == got, i, j, policy, fold)
                require(not s.saturated and s.queries >= s.kept and (s.queries > s.kept) == bool(s.replays))
                require(s.scalar+s.certified+s.folded >= dt*n and (fold or not (s.folds or s.folded)))
                if window == 1:
                    require(not s.replays and s.scalar == dt*n)
                counts["checked"] += 1
                counts["rolled_back"] += bool(s.replays)
                counts["folded"] += bool(s.folded)
                counts["trial_folds"] += bool(s.folds)
                counts["certified"] += bool(s.certified)
    finally:
        for rt in runtimes:
            lib.id4_runtime_free(rt)


def main():
    seed = hashlib.sha256(bytes.fromhex((BASE/"blind/SEED").read_text().strip())+b"hierarchy-network-v1").digest()
    rng = random.Random(int.from_bytes(seed, "big"))
    digest = hashlib.sha256()
    reports = dict(original=Counter(), quiet_extension=Counter())
    with tempfile.TemporaryDirectory() as tmp:
        lib = library(tmp)
        for i in range(16):
            exercise(lib, rng, i, reports, digest)
    a, b = reports.values()
    print(reports, file=sys.stderr)
    require(a["checked"] == 576 and a["ties"] >= 16 and a["rolled_back"] and b["checked"] == 64 and b["folded"])
    print(json.dumps(dict(seed=seed.hex(), oracle=digest.hexdigest(), **reports), sort_keys=True))


if __name__ == "__main__":
    main()
