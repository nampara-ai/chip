from collections import Counter
from importlib.util import module_from_spec, spec_from_file_location
from math import prod
from pathlib import Path
import sys

RADIX = (10, 10, 10, 6, 10, 6, 10, 10, 10, 10)
SPAN = prod(RADIX)
TICKS = 5*SPAN + 7*sum(SPAN//prod(RADIX[:i]) for i in range(1, 10)) + 1


def timer():
    data = bytearray.fromhex("91 A4 99 A8 95 AC")
    for i in range(9):
        data.extend((0xb0+i, 0x21, 0xe4, 0xa3 if RADIX[i] == 6 else 0xa2,
                     0xc0+i, 0xf3, 0xc0+i, 0xf8 if i else 0xf9))
    data.extend(bytes.fromhex("B9 21 E2 A2 C9 FA"))
    return bytes(data)


ROMS = {"timer": timer(), "slew": bytes.fromhex("91 AC A4 90 11 17 28 D5 E6 18 1B F9 A8 FE 18 2B FB")}
HEADS = {"timer": 6, "slew": 4}


def start(cpu_type, name):
    cpu = cpu_type()
    for _ in range(HEADS[name]):
        cpu.step(ROMS[name][cpu.pc])
    assert cpu.pc == HEADS[name]
    return cpu


def advance(cpu, name):
    for cost in range(1, 70):
        cpu.step(ROMS[name][cpu.pc])
        if cpu.pc == HEADS[name]:
            return cost
    raise AssertionError(name)


def digits(x):
    out = []
    for r in RADIX:
        out.append(x % r)
        x //= r
    assert x == 0
    return out


def check_timer(cpu_type):
    cpu = start(cpu_type, "timer")
    lengths = Counter()
    for n in range(4096):
        cost = advance(cpu, "timer")
        assert cpu.ram == digits((-n-1) % SPAN) + [0]*6
        lengths[cost] += 1
    for places in range(11):
        unit = prod(RADIX[:places])
        for n in (unit, SPAN - unit, 3*unit):
            cpu.ram[:10] = digits(n % SPAN)
            cost = advance(cpu, "timer")
            assert cpu.ram == digits((n-1) % SPAN) + [0]*6
            assert cost == 5 + 7*min(places, 9) + (places == 10)
            lengths[cost] += 1
    assert len(lengths) == 11
    print("timer", SPAN, TICKS, sorted(lengths.items()))


def check_slew(cpu_type):
    cpu = start(cpu_type, "slew")
    x, rate, output = 0, 1, 0
    costs = []
    seen = {}
    for n in range(128):
        state = cpu.state()
        if state in seen:
            idx = seen[state]
            lengths = costs[idx:]
            assert len(lengths) == 32 and sum(lengths) == 269
            print("slew", idx, len(lengths), sum(lengths), sorted(Counter(lengths).items()))
            return
        seen[state] = n
        x, rate = (x+rate) % 16, (rate+1) % 16
        change = (x > output) - (x < output)
        output += change
        cost = advance(cpu, "slew")
        assert cost == {0: 7, 1: 8, -1: 9}[change]
        assert cpu.r == [x, rate, output, 1] and cpu.ram == [0]*16
        costs.append(cost)
    raise AssertionError("missing recurrence")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions")
    ref = Path(sys.argv[1]) / "reference/ID4-3G/verify/id4.py"
    spec = spec_from_file_location("id4ref", ref)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    check_timer(module.CPU)
    check_slew(module.CPU)
