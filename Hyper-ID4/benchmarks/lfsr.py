MASK = 0x00400007
PERIOD = (1 << 32) - 1
ENTRY = 9
COST = 59
SEED = 2


def make_rom():
    code = bytearray.fromhex('91 A4 97 A8 94 AC 92 C0 B0 B0 70 C0')
    for i in range(1, 8):
        code.extend([0xB0+i, 0xE4, 0x70, 0xF4, 0xF9 if i == 1 else 0xF8, 0x70, 0x41, 0xC0+i])
    code.extend(bytes.fromhex('B0 E4 40 F4 F8 52 F1 C0 B5 E4 40 F4 F8 53 F1 C5 B0 FB'))
    return bytes(code)


ROM = make_rom()


def shift(x):
    return ((x << 1) & PERIOD) ^ (MASK if x >> 31 else 0)


def apply(columns, x):
    result = 0
    while x:
        bit = x & -x
        result ^= columns[bit.bit_length()-1]
        x -= bit
    return result


def make_powers():
    powers = [tuple(shift(1 << i) for i in range(32))]
    for _ in range(31):
        prev = powers[-1]
        powers.append(tuple(apply(prev, v) for v in prev))
    return powers


POWERS = make_powers()


def advance(n):
    if not 0 <= n <= PERIOD:
        raise ValueError(n)
    x = SEED
    for i, cols in enumerate(POWERS):
        if n & (1 << i):
            x = apply(cols, x)
    return x


def verify_period():
    assert PERIOD == 3*5*17*257*65537
    assert advance(PERIOD) == SEED
    for p in (3, 5, 17, 257, 65537):
        assert advance(PERIOD // p) != SEED


def flags(v, carry):
    return int(v == 0) + 2 * carry + (4 if v >= 8 else 0)


def state(cycles):
    if cycles < 0:
        raise ValueError(cycles)
    if cycles < ENTRY:
        regs = (0, 1, 0x11, 0x17, 0x717, 0x714, 0x4714, 0x4712, 0x4712)
        return cycles, regs[cycles], 0, SEED if cycles == 8 else 0
    steps, tail = divmod(cycles - ENTRY, COST)
    x = advance(steps % PERIOD)
    a = x & 15
    carry = x & 1
    pc = ENTRY
    for _ in range(tail):
        op = ROM[pc]
        delta = 1
        if 0xb0 <= op <= 0xb7:
            a = (x >> (4 * (op & 7))) & 15
        elif 0xc0 <= op <= 0xc7:
            offset = 4 * (op & 7)
            x = (x & ~(15 << offset)) | (a << offset)
        elif op == 0x70:
            carry, a = divmod(2 * a, 16)
        elif op == 0x41:
            a |= 1
        elif op == 0x52:
            a ^= 7
        elif op == 0x53:
            a ^= 4
        elif op == 0xe4:
            delta = 4 if carry else 1
        elif op >= 0xf0:
            delta = (op & 15) if op < 0xf8 else op - 256
        elif op != 0x40:
            raise AssertionError(op)
        pc += delta
    return pc, 0x4710 | a, flags(a, carry), x


if __name__ == '__main__':
    verify_period()
    print(ROM.hex())
    print(COST * PERIOD, 'cycles per period')
    for count in (1, 9, 68, 10**6, 10**8, 10**9, 10**12, 10**15, ENTRY+COST*PERIOD):
        print(count, state(count))
