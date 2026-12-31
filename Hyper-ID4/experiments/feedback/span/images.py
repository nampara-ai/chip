from hashlib import sha256
from random import Random


FAMILIES = ("bridge", "store", "mesh", "public")


def stream(seed, family, index):
    key = f"span/{seed}/{family}/{index}"
    return Random(int.from_bytes(sha256(key.encode()).digest(), "big"))


def image(seed, family, index):
    rng = stream(seed, family, index)
    cells = rng.sample(range(16), 16)
    entry = 255 - rng.randrange(32)
    rom = [rng.randrange(256) for _ in range(256)]
    wires = []
    watches = []
    rows = []
    stop = 8 + index if family == "public" else 16
    rung = entry
    for i in range(16):
        digit = cells[i]
        op = rng.choice((1, 2))
        src = rng.choice((1, 2))
        direct = None
        if i > 0 and family == "store":
            direct = 0 if i == 15 else rng.randrange(i)
        width = 5 + int(direct is not None)
        pc = entry if i == 0 else rung + 1 + rng.randrange(8 - width)
        rows.append(dict(pc=pc, op=op, src=src, digit=digit, direct=direct, end=pc + width, rung=rung))
        rung = pc + width

    def wire(mask, digit, mode="xor", scale=0, bias=0, field="reg", origin=0):
        wires.append(dict(source=0, target=0, trigger=str(mask), digit=digit,
                          mode=mode, scale=scale, bias=bias, field=field, index=origin))

    for i, row in enumerate(rows):
        digit = row["digit"]
        op = 192 + digit
        code = [176 + digit, 83, 16 * row["op"] + row["src"], op]
        if row["direct"] is not None:
            code.append(192 + cells[row["direct"]])
        if i < 15:
            offset = rows[i + 1]["pc"] - row["end"] + 1
            if not 2 <= offset <= 7:
                raise ValueError(offset)
            code.append(208 + offset)
        else:
            code.append(rng.randrange(16))
        back = row["rung"] - row["end"]
        if not -8 <= back < 0:
            raise ValueError(back)
        code.append(256 + back)
        for k, byte in enumerate(code):
            rom[(row["pc"] + k) % 256] = byte
        watches.append(dict(op=[255, op], pc=[255, (row["pc"] + 4) % 256]))
        wire(1 << i, digit)
    watches.append(dict(op=[240, 192], flags=[2, 2]))
    wire(1 << 16, cells[0])
    wire((1 << 17) - 1, cells[0])
    for i, row in enumerate(rows):
        row["effects"] = []

        def effect(j, mode, scale, bias):
            field = rng.choice(("reg", "ram"))
            origin = 0 if field == "reg" else row["digit"]
            row["effects"].append((j, len(wires), mode, scale, bias))
            wire(1 << i, cells[j], mode, scale, bias, field, origin)

        def simple(j):
            effect(j, rng.choice(("set", "xor", "add")), rng.choice((-5, -1, 1, 3, 7)), rng.randrange(-15, 16))

        if i == 15 and family != "store":
            simple(0)
        if family in ("mesh", "public") and i >= 2:
            j = rng.randrange(1, i)
            effect(j, "set", -1, rng.randrange(-5, 5))
            effect(j, "xor", 2, rng.randrange(16))
            effect(j, "add", 1, rng.randrange(16))
            effect(j, "set", 3, rng.randrange(16))
            if i > 2:
                simple(rng.choice([k for k in range(int(i == 15), i) if k != j]))
        if family == "store" and i >= 3:
            simple(rng.choice([k for k in range(i) if k != row["direct"]]))
    if stop < 16:
        watches += [dict(watches[stop]) for _ in range(64 - len(watches))]
        publish = (1 << 63) | (1 << stop)
    else:
        publish = 0
    board = dict(devices=[dict(rom=rom, watches=watches, publish=str(publish))], wires=wires)
    states = []
    mask = rng.choice((2, 4, 6, 10, 12, 14))
    for n in range(2):
        a, b = rng.sample(range(1, 16, 2), 2)
        regs = (mask << 12) + (b << 8) + (a << 4) + rng.randrange(16)
        ram = [rng.randrange(16) if n else 0 for _ in range(16)]
        states.append(dict(pc=entry, ram=ram, regs=regs, flags=rng.randrange(16)))
        mask ^= 8
    return board, states, rows, stop
