from bisect import bisect_right
from pathlib import Path

from . import lfsr

ROOT = Path(__file__).resolve().parents[1]
MASK64 = (1 << 64) - 1
COUNTER12 = bytes.fromhex("91 AC 90 13 D2 FE 17 D2 FB 1B F9")
FIB = bytes.fromhex("91 A8 90 A6 A8 11 C0 FC")


def ram_counter():
    image = bytearray.fromhex("91 AC")
    for i in range(16):
        image.extend((0xB0 + i, 0x13, 0xC0 + i))
        if i == 15:
            image.append(0xFC)
        else:
            image.extend((0xE2, 0xFB if i else 0xFC))
    return bytes(image)


def counter32(mixed=False):
    image = bytearray.fromhex("91 A4")
    if mixed:
        image.extend(bytes.fromhex("B8 A8 78 B0 52 C8 F2 F9"))
    for i in range(8):
        image.extend((0xB0+i, 0x11, 0xC0+i))
        if i == 7:
            image.append(0xFC)
        else:
            image.extend((0xD2, 0xFB if mixed or i else 0xFC))
    return bytes(image)


RAM64 = ram_counter()
ROMS = {"counter12": COUNTER12, "ram64": RAM64, "lfsr32": lfsr.ROM, "fib": FIB,
        "counter32": counter32(), "mix32": counter32(True)}


def ticks12(n):
    return 3 + 3*n + 2*(n >> 4) + (n >> 8)


def ticks64(n):
    return 2 + 5*sum(n >> (4*i) for i in range(15)) + 4*(n >> 60)


def add_flags(v):
    return (3 if v == 0 else 12 if v == 8 else 4 if v > 8 else 0)


def digit_after(n, width):
    if not n:
        return 0
    zeros = (n & -n).bit_length() - 1
    return n >> (4 * min(zeros // 4, width - 1)) & 15


def completed(cycles, ticks, minimum):
    return bisect_right(range(cycles // minimum + 1), cycles, key=ticks) - 1


def counter12_state(cycles):
    if cycles < 3:
        return cycles, (0, 1, 0x1001)[cycles], 0, 0
    n = completed(cycles, ticks12, 3)
    remaining = cycles - ticks12(n)
    v = n & 4095
    f = add_flags(digit_after(n, 3)) if n else 0
    for i, pc in enumerate((3, 6, 9)):
        if remaining == 0:
            return pc, 0x1000 | v, f, 0
        pos = 4*i
        digit = ((v >> pos) + 1) & 15
        v = (v & ~(15 << pos)) | (digit << pos)
        f = add_flags(digit)
        if remaining == 1:
            return pc+1, 0x1000 | v, f, 0
        if digit:
            return pc+2, 0x1000 | v, f, 0
        remaining -= 2
    raise AssertionError(cycles)


def ram64_state(cycles):
    if cycles < 2:
        return cycles, cycles, 0, 0
    n = completed(cycles, ticks64, 5)
    t = cycles - ticks64(n)
    mem = n & MASK64
    a = digit_after(n, 16) if n else 1
    f = add_flags(a) if n else 0
    for i in range(16):
        pc = 2 + 5*i
        if not t:
            return pc, 0x1000 | a, f, mem
        a = (mem >> (4*i)) & 15
        if t == 1:
            f = (f & 10) | (a == 0) | ((a & 8) >> 1)
            return pc+1, 0x1000 | a, f, mem
        a = (a + 1) & 15
        f = add_flags(a)
        if t == 2:
            return pc+2, 0x1000 | a, f, mem
        mem = (mem & ~(15 << (4*i))) | (a << (4*i))
        if t == 3:
            return pc+3, 0x1000 | a, f, mem
        if a or i == 15:
            last = 6 + 5*min(i, 14)
            return last - 5*(t-4), 0x1000 | a, f, mem
        t -= 4
    raise AssertionError(cycles)


def ticks32(n, mixed=False):
    return 2 + 5*sum(n >> (4*i) for i in range(7)) + 4*(n >> 28) + 8*n*mixed


def mix_digit(n):
    result = 0
    for i in range(max(0, n-4), n):
        result = (result << 1 ^ i) & 15
    return result


def counter32_state(cycles, mixed=False):
    if cycles < 2:
        return cycles, cycles, 0, 0
    n = completed(cycles, lambda i: ticks32(i, mixed), 13 if mixed else 5)
    remaining = cycles - ticks32(n, mixed)
    word = n & 0xffffffff
    digit = digit_after(n, 8) if n else 1
    flags = add_flags(digit) if n else 0
    prev = (mix_digit(n-1) << 1) & 15 if mixed and n else 0
    mem = word | ((mix_digit(n) if mixed else 0) << 32)
    state = (2, 0x10 | digit | prev << 8, flags, mem)
    if not remaining:
        return state
    pc, regs, flags, mem = state
    a = regs & 15
    b = prev
    code = ROMS["mix32" if mixed else "counter32"]
    for _ in range(remaining):
        byte = code[pc]
        offset = 1
        if byte >> 4 == 11:
            a = mem >> (4*(byte & 15)) & 15
        elif byte >> 4 == 12:
            pos = 4*(byte & 15)
            mem = (mem & ~(15 << pos)) | (a << pos)
        elif byte == 0x11:
            a = (a+1) & 15
            flags = add_flags(a)
        elif byte == 0xA8:
            b = a
        elif byte == 0x78:
            flags = (flags & 8) | ((b & 8) >> 2)
            b = (b << 1) & 15
        elif byte == 0x52:
            a ^= b
        elif byte == 0xD2:
            offset = 2 if flags & 1 else 1
        elif byte >= 0xF0:
            offset = (byte & 15) if byte < 0xF8 else byte - 256
        else:
            raise AssertionError(byte)
        if byte >> 4 == 11 or byte in (0x52, 0x78):
            v = b if byte == 0x78 else a
            flags = (flags & 10) | int(v == 0) | ((v & 8) >> 1)
        pc += offset
    return pc, 0x10 | a | b << 8, flags, mem


def mix32_state(cycles):
    return counter32_state(cycles, True)


def fib_state(cycles):
    if cycles < 3:
        return cycles, (0, 1, 0x101)[cycles], 0, 0
    n, part = divmod(cycles - 3, 5)
    prev, cur = 1, 0
    f = 0
    for _ in range(1 + (n-1) % 24 if n else 0):
        prev, cur, f = cur, (prev + cur) & 15, fib_flags(prev, cur)
    ram = cur
    r1 = ((cur-prev) & 15) if n else 0
    r2 = prev
    if part >= 1:
        r1 = prev
    if part >= 2:
        r2 = cur
    if part >= 3:
        f = fib_flags(prev, cur)
        cur = (prev + cur) & 15
    if part >= 4:
        ram = cur
    return 3+part, cur | r1 << 4 | r2 << 8, f, ram


def fib_flags(a, b):
    v = (a+b) & 15
    return int(v == 0) | ((a+b >= 16) << 1) | ((v & 8) >> 1) | (~(a^b) & (a^v) & 8)


STATES = {"counter12": counter12_state, "ram64": ram64_state, "lfsr32": lfsr.state, "fib": fib_state,
          "counter32": counter32_state, "mix32": mix32_state}
PERIODS = {"counter12": ticks12(4096)-3, "ram64": ticks64(1 << 64)-2,
           "lfsr32": lfsr.COST * lfsr.PERIOD, "fib": 120,
           "counter32": ticks32(1 << 32)-2, "mix32": ticks32(1 << 32, True)-2}


if __name__ == "__main__":
    lfsr.verify_period()
    dest = ROOT / "roms"
    dest.mkdir(exist_ok=True)
    for name, rom in ROMS.items():
        (dest / (name + ".rom")).write_bytes(rom)
        print(name, len(rom), "bytes", PERIODS[name], "cycles per period")
