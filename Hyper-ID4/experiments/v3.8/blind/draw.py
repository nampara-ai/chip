import functools
import hashlib
import itertools
import math
import random

LAYOUTS = ("relay", "forward", "wrap", "rotated")
MATCHED = [(x,) for x in (16, 20, 24, 32)] + [(x, 16) for x in (8, 12, 13, 15)]
BROAD = [
    ("odd", 15), ("odd", 19), ("random", 17), ("random", 23),
    ("random", 27), ("random", 31), ("rotate", 16), ("rotate", 24),
    ("singular", 16), ("singular", 24), ("nonlinear", 16), ("nonlinear", 20),
    ("fixed", 16), ("fixed", 24), ("twins", 8, 8), ("twins", 12, 12),
]


def plan():
    for i, dims in enumerate(MATCHED):
        for layout in LAYOUTS:
            yield i, "split" if len(dims) > 1 else "single", dims, layout
    for j, (kind, *dims) in enumerate(BROAD):
        yield j + len(MATCHED), kind, tuple(dims), LAYOUTS[j % len(LAYOUTS)]


def primes(n):
    d = 2
    while d*d <= n:
        if n % d == 0:
            yield d
            while n % d == 0:
                n //= d
        d += 1
    if n > 1:
        yield n


def advance(x, mask):
    return (x >> 1) ^ (mask if x & 1 else 0)


def apply(columns, x):
    result = 0
    while x:
        result ^= columns[(x & -x).bit_length() - 1]
        x &= x - 1
    return result


def full(n, mask):
    target = (1 << n) - 1
    powers = [[advance(1 << i, mask) for i in range(n)]]
    for _ in range(n - 1):
        columns = powers[-1]
        powers.append([apply(columns, x) for x in columns])

    def at(k):
        x = 1
        for i, columns in enumerate(powers):
            if (k >> i) & 1:
                x = apply(columns, x)
        return x

    return at(target) == 1 and all(at(target // p) != 1 for p in primes(target))


@functools.cache
def recipe(seed, group, kind, dims):
    token = hashlib.sha256(bytes.fromhex(seed) + group.to_bytes(2, "big")).digest()
    rng = random.Random(int.from_bytes(token, "big"))
    cells = rng.sample(range(16), 16)
    machines = []
    for n in dims:
        top = 1 << (n - 1)
        if kind == "rotate":
            mask = top
        elif kind in ("random", "nonlinear", "singular"):
            mask = (top >> (kind == "singular")) | sum(1 << k for k in rng.sample(range(n - 2), 3))
        else:
            candidates = [top | sum(1 << j for j in bits)
                          for count in (1, 3) for bits in itertools.combinations(range(n - 1), count)]
            rng.shuffle(candidates)
            mask = next(m for m in candidates if full(n, m))
        lanes = [cells.pop() for _ in range((n + 3)//4)]
        machines.append(dict(width=n, mask=mask, initial=rng.randrange(1, top*2), lanes=lanes))
    regs = rng.sample([1, 2, 3], 3)
    bit = rng.randrange(4)
    field = rng.choice([3, 5, 7, 9, 10, 11, 12, 13, 14, 15])
    dp, dz = (0, 0) if kind == "fixed" else rng.sample([1, 2, 3], 2)
    return dict(group=group, family=kind, machines=machines, left=bool(rng.randrange(2)),
                regs=regs, bit=bit, field=field, dp=dp, dz=dz)


def encode(value, left):
    v = value & 15
    return int(format(v, "04b")[::-1], 2) if left else v


def body(r):
    left = r["left"]
    shr, shl = (0x70, 0x80) if left else (0x80, 0x70)
    tmp, pre, saved = r["regs"]
    first = r["machines"][0]["lanes"][0]
    second = r["machines"][-1]["lanes"][1 if len(r["machines"]) == 1 else 0]
    last = r["machines"][-1]["lanes"][0]
    init, blocks = [], []

    def seq(*codes):
        blocks.extend([x] for x in codes)

    def move(k):
        return 0xa0 + 4*k

    def load(k):
        return 0xb0 + k

    def imm(v):
        return 0x90 + encode(v, left)

    if r["dp"]:
        seq(load(first), move(tmp), load(second), 0x50 + tmp, *[shr]*(r["bit"] + 1))
        blocks.append([0xe1 + r["dp"]] + [0]*r["dp"])
        seq(imm(r["field"]), move(tmp), load(last), 0x30 + tmp)
        blocks.append([0xd1 + r["dz"]] + [0]*r["dz"])
    for m in r["machines"]:
        lanes = m["lanes"]
        seq(load(lanes[0]), move(saved))
        if r["family"] == "nonlinear":
            seq(load(lanes[1]), move(pre), load(lanes[2]), 0x30 + pre, 0x50 + saved, move(saved))
        for j, addr in enumerate(lanes):
            init.extend([imm(m["initial"] >> (4*j)), 0xc0 + addr])
            if j + 1 < len(lanes):
                seq(load(lanes[j + 1]), shl, shl, shl, move(pre), load(addr), shr, 0x50 + pre)
            else:
                seq(load(addr), shr)
            seq(0xc0 + addr)
        seq(shr + 4*saved)
        for j, addr in enumerate(lanes):
            v = (m["mask"] >> (4*j)) & 15
            if v:
                seq(imm(v), move(tmp), load(addr))
                blocks.append([0xe2, 0xf2, 0x50 + tmp])
                seq(0xc0 + addr)
    suffix = [load(first), shr, move(tmp), load(second), shl,
              0x50 + tmp, move(saved), load(first), 0x50 + saved, move(pre), 0x50]
    return init, blocks, suffix


def place(r, layout):
    init, blocks, suffix = body(r)
    if layout == "relay":
        image = init.copy()
        head = back = len(image)
        for block in blocks + [[x] for x in suffix]:
            if len(image) + len(block) > back + 7:
                d = back - len(image) - 1
                assert -8 <= d < 0
                back = len(image) + 1
                image.extend([0xf2, 0xf0 + d % 16])
            image.extend(block)
        d = back - len(image)
        assert -8 <= d < 0
        image.append(0xf0 + d % 16)
    else:
        image = []
        if layout == "rotated":
            image.extend([0xd2, 0xf7, *suffix[:5], 0xf2, 0xf7, *suffix[5:10], 0xf2, 0xf2, suffix[-1]])
        while init:
            chunk, init = init[:5], init[5:]
            image.extend([0xd0 + 1 + len(chunk)] + chunk)
        head = len(image)
        image.extend(x for block in blocks for x in block)
        if layout != "rotated":
            image.extend(suffix)
        end = 250 if layout == "forward" else 255
        while len(image) < end:
            d = min(7, end - len(image))
            image.extend([0xf0 + d] + [0]*(d - 1))
        assert len(image) == end
        image.append({"forward": 0xf6, "wrap": 0, "rotated": 0x50}[layout])
    assert 1 <= len(image) <= 256
    return r | dict(layout=layout, head=head, hex=bytes(image).hex())


def probe(r, state):
    x = state[0]
    y = state[-1] if len(state) == 2 else x >> 4
    return r["dp"] * (((x ^ y) >> r["bit"]) & 1) + r["dz"] * ((state[-1] & r["field"]) == 0)


def update(r, state):
    x = list(state)
    if r["family"] == "nonlinear":
        x[0] ^= (x[0] >> 4) & (x[0] >> 8) & 1
    return tuple(advance(v, m["mask"]) for v, m in zip(x, r["machines"], strict=True))


def full_lap(r):
    if r["family"] in ("singular", "nonlinear", "random"):
        return None
    m = r["machines"]
    if r["family"] == "rotate":
        seed = (m[0]["initial"],)
        state = seed
        lap = 0
        for p in range(1, m[0]["width"] + 1):
            lap += r["base"] - probe(r, state)
            state = update(r, state)
            if state == seed:
                return p, lap
        raise AssertionError("rotation")
    last = m[-1]["width"]
    zero = (1 << (last - r["field"].bit_count())) - 1
    if len(m) == 1:
        p = (1 << last) - 1
        parity = (p + 1)//2
    else:
        a, b = ((1 << u["width"]) - 1 for u in m)
        p = math.lcm(a, b)
        g = math.gcd(a, b)
        zero *= p // b

        def count(u, period):
            ones = [0]*g
            x = u["initial"]
            for i in range(period):
                ones[i % g] += (x >> r["bit"]) & 1
                x = advance(x, u["mask"])
            assert x == u["initial"]
            return ones

        parity = sum(u*(b//g - v) + v*(a//g - u)
                     for u, v in zip(count(m[0], a), count(m[1], b), strict=True))
    return p, p*r["base"] - parity*r["dp"] - zero*r["dz"]
