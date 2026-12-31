from bisect import bisect_right
from functools import cache
import ctypes as c
import hashlib
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/"v3.5"))
from reference import BASE, ROMS, BUDGET, require, state
from queries import CAPS, EXACT as OLD, MAXIMUM, BATCH, oracle as old, hash64, requests, encoded
from benchmarks.workloads import STATES, ticks12, ticks32
from tests.test_codegen import cpu_from

COLD = ("ripple32","scan32","classify32")
EXACT = tuple(k for k in ROMS if k not in COLD)
CASCADES = {"counter12":3, "c12_down":3, "timer":6, "mix32":2}
CONTROLLERS = {"slew":(4,9), "fork16":(5,6), "shift8":(6,17)}
HEADS = CASCADES | {k:v[0] for k,v in CONTROLLERS.items()} | {"hist32":4}
BYTES = {k:bytes.fromhex(v) for k,v in ROMS.items()}


def advance(key, cpu, steps):
    code = BYTES[key]
    for _ in range(steps):
        cpu.step(code[cpu.pc])
    return cpu.state()


@cache
def itinerary(key):
    cpu = cpu_from((0,0,0,0))
    head = HEADS[key]
    advance(key,cpu,head)
    times, states, seen = [0], [], {}
    while cpu.state() not in seen:
        seen[cpu.state()] = len(states)
        states.append(cpu.state())
        require(len(states) <= 1 << 18, "reference itinerary bound")
        times.append(times[-1])
        while True:
            cpu.step(BYTES[key][cpu.pc])
            times[-1] += 1
            if cpu.pc == head:
                break
    return states, times, seen[cpu.state()]


def small(key, clock):
    states, prefix, first = itinerary(key)
    full, rem = divmod(max(0,clock-prefix[first]),prefix[-1]-prefix[first])
    t = rem+prefix[first] if clock >= prefix[first] else clock
    i = bisect_right(prefix,t)-1
    return states[i], full*(len(states)-first)+i, t-prefix[i]


RADIX = [10,10,10,6,10,6,10,10,10,10]


def timer(n):
    visits = n
    cost = 0
    ram = 0
    x = -n
    for i,r in enumerate(RADIX):
        x,digit = divmod(x,r)
        ram |= digit << (4*i)
        rolls = (visits+r-1)//r
        cost += (5+i)*(visits-rolls) + rolls*(6 if i+1<len(RADIX) else 6+i)
        visits = rolls
    return cost, ram


def latest(n, price, minimum):
    lo,hi = 0,n//minimum+1
    while hi > lo+1:
        m = (lo+hi)//2
        if price(m) <= n:
            lo = m
        else:
            hi = m
    return lo


def cascade(key,n):
    if key == "timer":
        ticks = lambda r: timer(r)[0]+6
        k = latest(n,ticks,5)
        x = cpu_from((6,0x5910,0,timer(k-1)[1]))
        result = advance(key,x,n-ticks(k-1))
    else:
        if key == "c12_down":
            x,k,left = small(key,n-3)
            result = advance(key,cpu_from(x),left)
            ticks = lambda r: 3+2*(r+(r+15)//16+(r+255)//256)
            require(n-left == ticks(k), (key,n,"price"))
        else:
            ticks = ticks12 if key == "counter12" else lambda r: ticks32(r,True)
            result = STATES[key](n)
            k = latest(n,ticks,3 if key=="counter12" else 13)
    count = k-(4 if key=="mix32" else 1)
    return result,count,ticks(count)-HEADS[key]


@cache
def orbit():
    with TemporaryDirectory() as d:
        so = str(Path(d)/"orbit.so")
        subprocess.run(["gcc","-std=c17","-Wall","-Wextra","-Wpedantic","-Werror","-O3","-march=native",
                        "-shared","-fPIC",str(HERE/"orbit.c"),"-o",so],check=True)
        lib = c.CDLL(so)
    lib.initialize.restype = lib.locate.restype = c.c_uint64
    lib.locate.argtypes = (c.c_uint64,c.POINTER(c.c_uint64))
    lib.price.argtypes = (c.c_uint64,)
    lib.price.restype = c.c_uint64
    total = lib.initialize()
    price = (71<<32)-(1<<30)-sum(((0x21221211 % (16**d))<<32)//(16**d) for d in range(1,8))
    require(total == price,"histogram independent full period")
    return lib


def hist(n):
    x = (c.c_uint64*3)()
    rounds = orbit().locate(n-4,x)
    cpu = cpu_from((4,0x210,0,x[0]))
    for i in range(1,73):
        cpu.step(BYTES["hist32"][cpu.pc])
        if cpu.pc == 4:
            break
    require(cpu.pc==4 and cpu.state()[3] & 0xffffffff == x[2], "hist boundary")
    result = advance("hist32",cpu,x[1])
    count = orbit().locate(n-4-71,x)
    return result,count,n-4-71-x[1]


@cache
def oracle(name,n):
    require(n>=500, (n,"oracle lower bound"))
    if name in OLD:
        return old(name,n)
    if name in CASCADES:
        return cascade(name,n)
    if name in CONTROLLERS:
        head,longest = CONTROLLERS[name]
        initial,_,tail = small(name,n-head)
        _,count,unused = small(name,n-head-longest)
        return advance(name,cpu_from(initial),tail),count,n-head-longest-unused
    require(name=="hist32", name)
    return hist(n)


def checks(name, ns):
    pairs = [oracle(name,n) for n in ns]
    outputs, rounds, cycles = zip(*pairs)
    raw = encoded(outputs)
    return raw, pairs, dict(state_sha=hashlib.sha256(raw).hexdigest(), rounds_sha=hash64(rounds),
                            debit_sha=hash64(cycles), budgets_sha=hash64(ns),
                            minimum_debit=min(cycles), max_tail=max(n-d for n,d in zip(ns, cycles)))


if __name__ == "__main__":
    import json
    for row in map(json.loads,(HERE/"results/scalar.jsonl").read_text().splitlines()):
        key = row["name"]
        if key in EXACT:
            result = oracle(key,BUDGET[key])
            require(result[0]==state(row["result"]),(key,result,state(row["result"])))
            print(key,result,oracle(key,MAXIMUM),flush=True)
            cpu = cpu_from((0,0,0,0))
            for n in range(1,4097):
                cpu.step(BYTES[key][cpu.pc])
                if n>=500:
                    require(cpu.state()==oracle(key,n)[0],(key,n,cpu.state(),oracle(key,n)))


@cache
def edge(name, rounds, debit):
    if name != "hist32":
        return 0,0
    a = min(4095,rounds)
    b = (rounds-a)%4096
    price = orbit().price
    require(price(rounds)==debit,"histogram debit mismatch")
    return a+b, price(a)+debit-price(rounds-b)
