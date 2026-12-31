import ctypes
import importlib.util
from pathlib import Path

from draw import encode, full_lap, probe, update

ROOT = Path(__file__).resolve().parents[3]
SPEC = importlib.util.spec_from_file_location("scalar", ROOT / "reference/ID4-3G/verify/id4.py")
CPU = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CPU)
MAX = (1 << 64) - 1
U64 = ctypes.c_uint64


def connect(binary):
    lib = ctypes.CDLL(str(binary))
    lib.trace.argtypes = [ctypes.POINTER(U64), U64, ctypes.POINTER(U64)]
    lib.trace.restype = None
    return lib.trace


def decode(cpu, r):
    return tuple(sum(encode(cpu.ram[a], r["left"]) << (4*j) for j, a in enumerate(m["lanes"]))
                 for m in r["machines"])


def restore(r, words, poison):
    s = CPU.CPU()
    s.flags = poison
    s.r = [poison]*4
    s.pc = r["head"]
    for m, x in zip(r["machines"], words, strict=True):
        for j, a in enumerate(m["lanes"]):
            s.ram[a] = encode(x >> (4*j), r["left"])
    return s


def one_trip(s, r, rom):
    for steps in range(1, 257):
        s.step(rom[s.pc])
        if s.pc == r["head"]:
            return steps
    raise AssertionError("loop did not return within 256 clocks")


def characterize(r, rom):
    cpu = CPU.CPU()
    setup = one_trip(cpu, r, rom)
    x = tuple(m["initial"] for m in r["machines"])
    assert decode(cpu, r) == x
    states, prices, bases = set(), set(), set()
    clocks = setup
    for _ in range(256):
        states.add(x)
        cost = one_trip(cpu, r, rom)
        clocks += cost
        prices.add(cost)
        bases.add(cost + probe(r, x))
        x = update(r, x)
        assert decode(cpu, r) == x
    assert len(bases) == 1
    return r | dict(setup=setup, base=bases.pop(), prefix=clocks,
                    distinct=len(states), prices=sorted(prices))


def result(r, rom, trace, stop):
    m = r["machines"]
    u, v = m[0], m[-1]
    p = (U64*11)(u["initial"], v["initial"], u["mask"], v["mask"], r["bit"],
                 r["field"], r["dp"], r["dz"], r["base"], r["family"] == "nonlinear", len(m) == 2)
    out = (U64*6)()
    trace(p, stop-r["setup"], out)
    last, now = tuple(out[:len(m)]), tuple(out[2:2+len(m)])
    assert out[4] >= 1 and update(r, last) == now and out[5] < r["base"] - probe(r, now)
    values = set()
    for poison in (0, 15):
        s = restore(r, last, poison)
        assert one_trip(s, r, rom) == r["base"] - probe(r, last)
        assert decode(s, r) == now
        for _ in range(out[5]):
            s.step(rom[s.pc])
        pc, regs, flags, ram = s.state()
        assert flags & 8 == poison & 8
        values.add((pc, regs, flags & 7, ram))
    assert len(values) == 1
    return values.pop()


def witnesses(row, trace):
    rom = bytes.fromhex(row["hex"]).ljust(256, b"\0")
    r = characterize(row, rom)
    lap = full_lap(r)
    basic = [(n, *result(r, rom, trace, n)) for n in (1000003, 1000000007)]
    distant = []
    if lap:
        period, cost = lap
        assert period <= 1 << 32 and cost >= period
        anchor = r["prefix"]
        copies = (MAX - anchor - 1)//cost
        assert copies > 0
        for offset in (-1, 0, 1):
            n = anchor + offset
            state = result(r, rom, trace, n)
            distant.append((n + copies*cost, *state))
        if period <= 1 << 24:
            assert result(r, rom, trace, anchor + cost) == tuple(distant[1][1:])
            n = r["setup"] + cost + (MAX - r["setup"]) % cost
            if distant[-1][0] != MAX:
                distant.append((MAX, *result(r, rom, trace, n)))
    return r | dict(lap=lap, basic=basic, distant=distant)
