from hashlib import sha256
from random import Random


FAMILIES = ("single", "double", "mesh", "public")


def stream(seed, family, index):
    key = f"unsynchronized/{seed}/{family}/{index}".encode()
    return Random(int.from_bytes(sha256(key).digest(), "big"))


def image(seed, family, index):
    rng = stream(seed, family, index)
    gates = 3 if family == "control" else 1 if family == "single" else 2
    cells = rng.sample(range(16), 16)
    entry = 255 - rng.randrange(64)
    rom = [rng.randrange(256) for _ in range(256)]
    rows = []
    watches = []
    wires = []
    prev = entry
    multi = family in ("mesh", "public")
    for j, digit in enumerate(cells):
        op = 1 if j < gates else rng.choice((1, 2))
        src = 1 + j % 2 if j < gates else rng.choice((1, 2))
        direct = rng.randrange(2, 15) if j == 15 and multi else None
        pad = 1 if direct else rng.choice((0, 1, 2))
        test = rng.choice((1, 2))
        start = entry if j == 0 else prev + 1 + rng.randrange(3 - pad)
        end = start + 5 + pad
        rows.append(dict(d=digit, start=start, prev=prev, end=end, op=op, src=src,
                         carry=j < gates, pad=pad, test=test, direct=direct))
        prev = end

    def wire(bit, dest, mode, src, scale, bias):
        wires.append(dict(trigger=str(1 << bit), source=0, target=0, digit=cells[dest],
                          mode=mode, field="ram", index=cells[src], scale=scale, bias=bias))

    for j, row in enumerate(rows):
        opcode = 192 + row["d"]
        ops = [176 + row["d"], 83, 16 * row["op"] + row["src"], opcode]
        if row["direct"]:
            ops.append(192 + cells[row["direct"]])
        elif row["pad"] == 2:
            ops.extend([194 + 16 * row["test"], rng.randrange(16)])
        elif row["pad"]:
            ops.append(rng.randrange(16))
        if j < 15:
            jump = rows[j+1]["start"] - row["end"] + 1
            if not 1 <= jump <= 7:
                raise ValueError(jump)
            ops.append((224 if row["carry"] else 208) + jump)
        else:
            ops.append(rng.randrange(16))
        back = row["prev"] - row["end"]
        if not -8 <= back < 0:
            raise ValueError(back)
        ops.append(256 + back)
        for i, byte in enumerate(ops):
            rom[(row["start"] + i) % 256] = byte
        watches.append(dict(op=[255, opcode], pc=[255, (row["start"] + 4) % 256]))
        wire(j, j, "add", j, 0, 0)
    watches.append(dict(watches[-1], ram=[[cells[0], 1, 1]]))
    wire(15, 0, "add", 15, rng.choice((-5, -3, 1, 7)), rng.randrange(-8, 8))
    wire(16, 0, "add", 0, 0, rng.choice((-3, -1, 3, 5)))
    if multi:
        wire(15, 1, "set", 15, -3, rng.randrange(16))
        wire(15, 1, "xor", 0, 3, rng.randrange(16))
        wire(15, 1, "set", 1, 1, rng.randrange(16))
        wire(15, 1, "add", 15, 1, rng.randrange(16))
        dest = rng.choice([j for j in range(2, 15) if j != rows[-1]["direct"]])
        wire(15, dest, "xor", 0, rng.choice((1, -3, 5)), rng.randrange(16))
    publish = 0
    if family == "public":
        watches.extend([dict(watches[15]) for _ in range(64 - len(watches))])
        publish = (1 << 63) | (1 << 15)
    devices = [dict(rom=rom, watches=watches, publish=str(publish))]
    states = []
    for j in range(2):
        a, b = [(3, 5), (5, 3)][j ^ (index % 2)]
        if gates == 1:
            a = rng.choice((3, 5, 7, 9, 11, 13, 15))
            b = rng.randrange(1, 16, 2)
        mask = rng.choice((2, 4, 6, 10, 12, 14))
        regs = mask * 4096 + b * 256 + a * 16 + rng.randrange(16)
        ram = [rng.randrange(16) for _ in range(16)]
        states.append(dict(regs=regs, pc=entry, ram=ram, flags=rng.randrange(16)))
    return dict(devices=devices, wires=wires), states, rows
