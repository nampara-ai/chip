import hashlib
import random
import struct
import sys

from reference import BASE, ROMS, require

sys.path.insert(0, str(BASE))
from benchmarks.workloads import STATES, lfsr
from tests.test_codegen import cpu_from

MAXIMUM = (1 << 64) - 1
CAPS = (10**3, 10**6, 10**9, 10**12, MAXIMUM)
FIELDS = {"ram64": (16, 0, 1, 3), "counter32": (8, 0, 1, 1),
          "borrow44": (11, 3, -1, 3), "borrow64": (16, 0, -1, 3)}
EXACT = ("lfsr32", *FIELDS)
BATCH = 1024


def requests(cap):
    rng = random.Random(cap)
    return [cap] + [rng.randint(cap//2, cap) for i in range(BATCH-1)]


def word_oracle(name, n):
    w, offset, sign, unit = FIELDS[name]
    cost = 5 if sign == 1 else 6
    rom = bytes.fromhex(ROMS[name])
    mask = (1 << (4*w))-1
    require(n >= 2 + cost*w, "use scalar for short stops")
    partial = [0]
    for depth in range(1, w+1):
        partial.append(16*partial[-1] + 15*(depth*cost-(depth == w)))
    ring = partial[w] + w*cost - 1
    left = n-2
    rounds = 0
    for j in reversed(range(16)):
        step = 1 << (4*j)
        while True:
            if j >= w:
                price = ring << (4*(j-w))
            else:
                boundary = rounds + (step if sign > 0 else 0)
                depth = j+1
                while depth < w and boundary % (1 << (4*depth)) == 0:
                    depth += 1
                price = partial[j] + depth*cost - (depth == w)
            if price > left:
                break
            rounds += step
            left -= price
    value = (sign*(rounds-1)) & mask
    cpu = cpu_from((2, 1 << (4*unit), 0, value << (4*offset)))
    for _ in range(cost*w):
        cpu.step(rom[cpu.pc])
        if cpu.pc == 2:
            break
    require(cpu.pc == 2 and cpu.state()[3] == ((rounds*sign) & mask) << (4*offset), "round")
    for _ in range(left):
        cpu.step(rom[cpu.pc])
        require(cpu.pc != 2, "residual trip")
    return cpu.state(), rounds, n-left-2


def oracle(name, n):
    if name == "lfsr32":
        rounds = (n-lfsr.ENTRY)//lfsr.COST - 1
        return lfsr.state(n), rounds, rounds*lfsr.COST
    result = word_oracle(name, n)
    if name in STATES:
        require(result[0] == STATES[name](n), (name, n, result))
    return result


def encoded(rows):
    return b"".join(struct.pack("<QHBB4x", ram, regs, pc, flags) for pc, regs, flags, ram in rows)


def hash64(data):
    return hashlib.sha256(struct.pack(f"<{len(data)}Q", *data)).hexdigest()


def checks(name, ns):
    pairs = [oracle(name, n) for n in ns]
    outputs, rounds, cycles = zip(*pairs)
    raw = encoded(outputs)
    return raw, pairs, dict(state_sha=hashlib.sha256(raw).hexdigest(), rounds_sha=hash64(rounds),
                            debit_sha=hash64(cycles), budgets_sha=hash64(ns),
                            minimum_debit=min(cycles), max_tail=max(n-d for n,d in zip(ns, cycles)))


if __name__ == "__main__":
    for name in EXACT:
        for cap in CAPS:
            print(name, cap, checks(name, requests(cap))[2]["max_tail"], flush=True)
