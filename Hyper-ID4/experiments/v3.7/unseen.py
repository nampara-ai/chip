import importlib.util
import json
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("cpu", HERE.parents[1] / "reference/ID4-3G/verify/id4.py")
CPU = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CPU)
SEED = int(json.loads((HERE / "seeds.json").read_text())["blind"], 16)
COUNT = 512
PLAN = [
    ("serial", "bit", 16, 19, 23, 26, 30, 32),
    ("serial", "parity", 17, 20, 22, 25, 28, 31),
    ("serial", "lag", 18, 21, 24, 27, 29, 32),
    ("serial", "zero", 20, 25, 32),
    ("serial", "fixed", 19, 30),
    ("paired", "bit", 16, 24, 32),
    ("coupled", "parity", 21, 31),
]


def layout(init, blocks, wrap, rng):
    if wrap:
        data = []
        while init:
            chunk, init = init[:5], init[5:]
            data.extend([0xd0 + len(chunk) + 1 + bool(init)] + chunk)
            if init:
                data.append(0xf2)
        head = len(data)
        data.extend(b for block in blocks for b in block)
        p = len(data)
        assert p <= 255
        data.extend([0] * (255 - p) + [0x2f])
        while p < 255:
            d = min(255 - p, rng.randint(3, 7))
            data[p] = 0xf0 | d
            p += d
    else:
        data = init.copy()
        head = back = len(data)
        for block in blocks:
            if len(data) + len(block) > back + 7:
                delta = back - (len(data) + 1)
                assert -8 <= delta <= -2
                back = len(data) + 1
                data.extend([0xf2, 0xf0 | (delta & 15)])
            data.extend(block)
        delta = back - len(data)
        assert -8 <= delta <= -1
        data.append(0xf0 | (delta & 15))
    assert len(data) <= 256
    return bytes(data), head


def build(i, mode, clock, n):
    rng = random.Random(SEED + i)
    size = (n + 3) // 4
    left = bool((i ^ (i >> 1)) & 1)
    wrap = bool(i & 1)
    addr = list(range(16))
    if i % 3 == 0:
        rng.shuffle(addr)
    elif i % 3 == 1:
        addr.reverse()
    else:
        j = rng.randrange(16)
        addr = addr[j:] + addr[:j]
    mem, lag = addr[:size], addr[-1]
    shifts = (0x70, 0x80) if left else (0x80, 0x70)
    tmp, pre, saved = rng.sample([1, 2, 3], 3)

    def encode(x):
        v = x & 15
        return int(f"{v:04b}"[::-1], 2) if left else v

    def load(j):
        return 0xb0 + mem[j]

    def store(j):
        return 0xc0 + mem[j]

    def move(r):
        return 0xa0 + 4 * r

    def immediate(value):
        return 0x90 + encode(value)

    def lane(x, j):
        return (x >> (4 * j)) & 15

    seed = (1 << rng.randrange(n)) if i % 5 == 0 else rng.randrange(1, 1 << n)
    wide = mode == "paired"
    weight = 2 if wide else 1
    mask = 1 << (n - 1)
    for bit in rng.sample(range(n - 1), 2 + i % 5):
        mask |= 1 << bit
    if wide:
        mask |= 1 << (n - 2)
    blocks = []

    def seq(*code):
        blocks.extend([x] for x in code)

    probes = []
    for q in range(0 if clock == "fixed" else 1 + i % 2):
        kind = clock if q == 0 else "bit"
        lanes = rng.sample(range(size - 1), min(2 + i % 2, size - 1) if kind == "parity" else 1)
        field = rng.choice([3, 5, 7, 15]) if kind == "zero" else 1 << rng.randrange(4)
        delta = rng.choice([-5, -3, -2, 1, 2, 3])
        probes.append((kind, lanes, field, delta))

    def emit_probe(probe):
        kind, lanes, field, delta = probe
        seq(load(lanes[0]))
        for j in lanes[1:]:
            seq(move(tmp), load(j), 0x50 + tmp)
        if kind == "lag":
            seq(move(tmp), 0xb0 + lag, move(pre), 0xa0 + tmp, 0xc0 + lag, 0x50 + pre)
        if kind == "zero":
            seq(move(tmp), immediate(field), 0x30 + tmp)
            branch = 0xd0
        else:
            seq(*([shifts[0]] * field.bit_length()))
            branch = 0xe0
        if delta < 0:
            blocks.append([branch + 1 - delta] + [0] * -delta)
        else:
            blocks.append([branch + 2, 0xf2 + delta] + [0] * (delta + 1))

    for probe in probes:
        emit_probe(probe)
    seq(load(0), move(saved))
    if mode == "coupled":
        seq(load(1), move(pre), load(2), 0x30 + pre, 0x50 + saved, move(saved))
    for j in range(size):
        if j + 1 < size:
            seq(load(j + 1), *([shifts[1]] * (4 - weight)), move(pre))
        seq(load(j), *([shifts[0]] * weight))
        if j + 1 < size:
            seq(0x50 + pre)
        seq(store(j))
    guard_xor = i % 3 == 0 and clock != "fixed"
    for k in range(weight):
        seq(shifts[0] + 4 * saved)
        for j in range(size):
            v = lane(mask >> (weight - 1 - k), j)
            if v:
                if guard_xor:
                    seq(immediate(v), move(tmp), load(j))
                    blocks.append([0xe2, 0xf2, 0x50 + tmp])
                    seq(store(j))
                else:
                    seq(immediate(0))
                    blocks.append([0xe2, 0xf2, immediate(v)])
                    seq(move(tmp), load(j), 0x50 + tmp, store(j))
    init = []
    order = list(range(size))
    rng.shuffle(order)
    for j in order:
        if lane(seed, j):
            init.extend([immediate(lane(seed, j)), store(j)])
    image, head = layout(init, blocks, wrap, rng)
    rom = image.ljust(256, b'\0')
    cpu = CPU.CPU()
    x, history = seed, 0

    def at_head():
        state = sum(encode(cpu.ram[a]) << (4 * j) for j, a in enumerate(mem))
        assert cpu.pc == head and state == x and encode(cpu.ram[lag]) == history

    def advance():
        for t in range(1, 1025):
            cpu.step(rom[cpu.pc])
            if cpu.pc == head:
                return t
        raise AssertionError("head unreachable")

    init_cost = advance()
    at_head()
    seen, costs, bases = set(), set(), set()
    for _ in range(COUNT):
        seen.add(x)
        diff = 0
        for kind, lanes, field, delta in probes:
            z = 0
            for j in lanes:
                z ^= lane(x, j)
            if kind == "lag":
                z, history = z ^ history, z
            diff += delta * ((not (z & field)) if kind == "zero" else bool(z & field))
        feedback = x & ((1 << weight) - 1)
        if mode == "coupled":
            feedback ^= lane(x, 1) & lane(x, 2) & 1
        x >>= weight
        for k in range(weight):
            if feedback >> k & 1:
                x ^= mask >> (weight - 1 - k)
        steps = advance()
        at_head()
        costs.add(steps)
        bases.add(steps - diff)
    assert len(bases) == 1 and len(seen) > 1 and ((len(costs) == 1) == (clock == "fixed"))
    return dict(name=f"unt_{i:02d}{mode}{n}", family=f"{mode}_{clock}", hex=image.hex(), head=head,
                width=n, direction="left" if left else "right", layout="wrap" if wrap else "relay",
                lanes=mem, initial=seed, feedback_mask=mask, probes=probes, reset_cost=init_cost,
                states_sampled=len(seen), prices=sorted(costs), price_base=bases.pop())


def generate():
    cases = [(mode, clock, n) for mode, clock, *widths in PLAN for n in widths]
    rows = [build(i, *case) for i, case in enumerate(cases)]
    assert len(set(row["hex"].ljust(512, "0") for row in rows)) == len(rows)
    return rows


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    rows = generate()
    (HERE / "unseen.json").write_text(json.dumps(rows, indent=2) + "\n")
    for row in rows:
        print(row["name"], row["family"], row["layout"], row["head"], row["states_sampled"], row["prices"])
