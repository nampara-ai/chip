import hashlib
import importlib.util
import json
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ref = HERE.parents[1] / 'reference/ID4-3G/verify/id4.py'
spec = importlib.util.spec_from_file_location('id4_scalar', ref)
isa = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(isa)


def factors(n):
    ans = []
    d = 2
    while d*d <= n:
        if n % d == 0:
            ans.append(d)
            while n % d == 0:
                n //= d
        d += 1
    return ans + ([n] if n > 1 else [])


def update(x, n, left, mask):
    if left:
        return ((x << 1) & ((1 << n)-1)) ^ ((x >> (n-1))*mask)
    return (x >> 1) ^ ((x & 1)*mask)


def apply(cols, x):
    y = 0
    while x:
        i = (x & -x).bit_length()-1
        y ^= cols[i]
        x &= x-1
    return y


def certify(n, left, mask):
    powers = [[update(1 << k, n, left, mask) for k in range(n)]]
    for _ in range(n-1):
        c = powers[-1]
        powers.append([apply(c, y) for y in c])

    def orbit(t):
        x = 1
        for i in range(n):
            if (t >> i) & 1:
                x = apply(powers[i], x)
        return x

    period = (1 << n)-1
    if orbit(period) != 1:
        return None
    w = {str(p): orbit(period//p) for p in factors(period)}
    return w if 1 not in w.values() else None


def assemble(blocks, prefix, wrap, rng):
    head = len(prefix)
    rom = bytearray(prefix)
    extra = 0
    if wrap:
        for b in blocks:
            rom.extend(b)
        while len(rom) < 255:
            step = min(rng.randint(4, 7), 255-len(rom))
            rom.extend([240+step] + [0]*(step-1))
            extra += 1
        rom.append(241+head)
        extra += 1
    else:
        landing = head
        for k, b in enumerate(blocks):
            rom.extend(b)
            if k+1 != len(blocks):
                rom.append(0xf2)
                extra += 1
            assert 0 < len(rom)-landing <= 8
            current = len(rom)
            rom.append(0xf0 | ((landing-current) & 15))
            landing = current
            extra += 1
    assert len(rom) <= 256
    return bytes(rom), extra


def make(i, rng, used):
    n = (16, 20, 24)[i % 3]
    left = bool(i % 2)
    wrap = i % 4 < 2
    conditional = (i//3+i%3) % 2 == 0
    high = n-1 if left else 0
    attempts = 0
    while True:
        mask = rng.getrandbits(n) | (1 << (n-1-high))
        attempts += 1
        witness = certify(n, left, mask)
        if witness and (n, mask) not in used:
            used.add((n, mask))
            break

    cells = rng.sample(range(16), n//4)
    s = rng.randrange(len(cells))
    initial = rng.randint(1, 15) << (4*s)
    setup = [0x90 | (initial >> (4*s)), 0xc0 | cells[s]]
    if i % 3 == 1 or (i % 3 == 2 and left):
        k = (s+1) % len(cells)
        a = rng.randint(1, 15)
        initial |= a << (4*k)
        setup.extend([0x90 | a, 0xc0 | cells[k]])
    setup.extend([0x90, 0x10])
    blocks = []
    terms = []
    fixed = 0

    def emit(*seq):
        nonlocal fixed
        fixed += len(seq)
        for k in range(0, len(seq), 6):
            blocks.append(list(seq[k:k+6]))

    def branch(seq, shortest, test_mask, zero, delta):
        nonlocal fixed
        assert len(seq) <= 6
        blocks.append(seq)
        fixed += shortest
        terms.append([test_mask, zero, delta])

    count = (1, 4, 8, 6, 5, 3, 7, 2, 4, 8, 6, 5)[i]
    available = [k for k in range(n) if k != high]
    probe = rng.sample(available, count-int(conditional))
    for j, addr in enumerate(cells):
        v = sum(1 << (k % 4) for k in probe if k//4 == j)
        if not v:
            continue
        carry = v.bit_count() == 1 and (i+j) % 2 == 0
        if carry:
            k = v.bit_length()-1
            emit(0xb0 | addr, *([0x80]*(k+1) if k < 2 else [0x70]*(4-k)))
        else:
            emit(0x90 | v, 0xa8, 0xb0 | addr, 0x32)
        op = 0xe0 if carry else 0xd0
        if (i+j) % 3 == 0:
            branch([0xf4, 0xa8, 0xac, 0xf3, op | 13, 0xac], 3, v << (4*j), not carry, 2)
        else:
            d = rng.randint(1, 4)
            branch([op | (d+1)] + [0xa8, 0xac, 0x88, 0x7c][:d], 1, v << (4*j), carry, d)

    emit(0x90 | (8 if left else 1), 0xa4, 0xb0 | cells[high//4], 0x31, 0xa4)
    emit(*([0x80 if left else 0x70, 0x54]*3))
    for j in (reversed(range(len(cells))) if left else range(len(cells))):
        addr = cells[j]
        emit(0xb0 | addr, 0x70 if left else 0x80)
        k = j+(-1 if left else 1)
        if 0 <= k < len(cells):
            emit(0xa8, 0xb0 | cells[k], *([0x80 if left else 0x70]*3), 0x52)
        tap = (mask >> (4*j)) & 15
        if tap and conditional:
            emit(0xc0 | addr, 0x35)
            branch([0xd5, 0xa8, 0x90 | tap, 0x52, 0xc0 | addr], 1, 1 << high, False, 4)
        else:
            if tap:
                emit(0xa8, 0x90 | tap, 0x31, 0x52)
            emit(0xc0 | addr)
    emit(0x90, 0xa4, 0xa8, 0xac, 0x10)
    rom, extra = assemble(blocks, setup, wrap, rng)
    fixed += extra
    head = len(setup)
    support = sorted(probe + ([high] if conditional else []))

    def cost(x):
        return fixed + sum(d for m, z, d in terms if bool(x & m) != z)

    def ram(x):
        a = [0]*16
        for j, addr in enumerate(cells):
            a[addr] = (x >> (4*j)) & 15
        return a

    cpu = isa.CPU()
    for _ in setup:
        cpu.step(rom[cpu.pc])
    assert cpu.state() == (head, 0, 1, isa.pack(ram(initial)))

    def check(x):
        t = cost(x)
        for k in range(t):
            assert (cpu.pc == head) == (k == 0)
            cpu.step(rom[cpu.pc])
        y = update(x, n, left, mask)
        assert cpu.state() == (head, 0, 1, isa.pack(ram(y)))
        return y

    prices = set()
    contexts = [sum(((u >> j) & 1) << k for j, k in enumerate(support)) for u in range(1 << count)]
    for x in contexts + [1 << j for j in range(n)] + [rng.getrandbits(n) for _ in range(48)]:
        cpu.ram = ram(x)
        check(x)
        prices.add(cost(x))
    assert len(prices) > 1
    cpu.ram = ram(initial)
    x = initial
    for _ in range(64):
        x = check(x)

    return dict(name=f'dom_{i+1:02d}', family='Galois' + ('Conditional' if conditional else 'Masked'),
                hex=rom.hex(), head=head, width=n, cells=cells, direction='left' if left else 'right',
                mask=mask, initial=initial, period=(1 << n)-1, witnesses=witness, mask_draws=attempts,
                routing='wrap' if wrap else 'reverse', input_bits=support, base=fixed, terms=terms,
                prices=sorted(prices), scalar_returns=len(contexts)+n+48+64)


def main():
    seed = json.loads((HERE/'seeds.json').read_text())['blind']
    rng = random.Random(int.from_bytes(hashlib.sha256((seed+'/domain').encode('ascii')).digest(), 'big'))
    used = set()
    rows = [make(i, rng, used) for i in range(12)]
    (HERE/'domain.json').write_text(json.dumps(rows, indent=2)+'\n')
    for row in rows:
        print(*(row[k] for k in ('name', 'family', 'direction', 'width', 'head', 'routing', 'mask_draws',
                                  'mask', 'scalar_returns', 'prices')))


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Enable assertions')
    main()
