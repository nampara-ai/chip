from hashlib import sha256
from random import Random

FAMILIES = ("dense", "irregular", "transient", "echo", "optional", "public")


def stream(seed, family, i):
    return Random(int.from_bytes(sha256(f"{seed}/{family}/{i}".encode()).digest(), "big"))


def stage(rng, family, i, j, last, digit):
    op = rng.choice((1, 2))
    src = rng.choice((1, 2))
    sense = rng.choice((1, 2))
    gate = rng.choice((1, 2))
    invert = rng.choice((True, False)) and not last
    extra = rng.choice((0x33, 0x43, 0x53, 0x60, 0x70, 0x80))
    body = [176+digit]
    alu = 16*op + src
    test = 194 + 16*sense
    st = 192+digit
    if family in ("public", "dense"):
        body += [0x53, alu, st]
        gate = 1 if family == "public" else 2
        if family == "public":
            invert = False
    elif family == "irregular":
        body += [alu, test, extra, st]
    elif family == "echo":
        body += [alu, st, test, st]
    elif family == "optional":
        body += [alu, test, st]
    else:
        body += [alu, 0x33, st]
        if j == 0:
            gate, invert = 1, i % 3 == 0
    return dict(digit=digit, op=op, src=src, sense=sense, gate=gate, invert=invert, extra=extra,
                last=last, body=body, family=family)


def image(seed, family, i):
    rng = stream(seed, family, i)
    size = 16 if family in ("public", "dense") else 3+(i*5+FAMILIES.index(family))%14
    cells = rng.sample(range(16), size)
    entry = 255-i if i % 2 == 0 else rng.randrange(256)
    rows = [stage(rng, family, i, j, j+1 == size, cell) for j,cell in enumerate(cells)]
    prev, start = entry, entry
    for j, r in enumerate(rows):
        width = len(r["body"]) + 1 + int(r["invert"])
        gap = rng.randrange(8-width) if j else 0
        start = prev+1+gap if j else entry
        r.update(start=start, exit=start+width, gap=gap, prev=prev)
        prev = start+width
    rom = [rng.randrange(256) for _ in range(256)]
    for j, r in enumerate(rows):
        instructions = r["body"].copy()
        if r["last"]:
            instructions += [rng.randrange(16)]
        else:
            next_start = rows[j+1]["start"]
            condition = 192 + 16*r["gate"]
            if r["invert"]:
                instructions += [condition+2, 240 + next_start-r["exit"]+1]
            else:
                instructions += [condition + next_start-r["exit"]+1]
        assert len(instructions) == r["exit"]-r["start"]
        assert 1 <= r["exit"]-r["prev"] <= 8
        instructions.append(256+r["prev"]-r["exit"])
        for k, byte in enumerate(instructions):
            rom[(r["start"]+k)%256] = byte
    watches = [dict(op=[255, 192+k]) for k in cells]
    selected = rng.randrange(size)
    after = (rows[selected]["start"]+rows[selected]["body"].index(192+cells[selected])+1)%256
    probe = rng.randrange(16)
    watches += [dict(op=[240,192], flags=[2,2]), dict(op=[240,192], regs=[15,probe]),
                dict(op=[240,192], pc=[255,after])]
    triggers = [1<<j for j in range(size+3)] + [(1<<(size+3))-1]
    stop = 9 if family == "public" else -1
    if stop >= 0:
        watches += [dict(op=[255, 192+cells[stop]]) for _ in range(64-len(watches))]
        publish = (1<<stop) | (1<<63)
    else:
        publish = 0
    wires = []
    for mask in triggers:
        field = rng.choice(("reg","pc","flags"))
        wires.append(dict(source=0,target=0,trigger=str(mask),digit=rng.randrange(16),
                          mode=rng.choice(("xor","add")),field=field,index=0,scale=0,bias=0))
    board = dict(devices=[dict(rom=rom, watches=watches, publish=str(publish))],wires=wires)

    def state(revision):
        odd = rng.sample((3,5,7,9,11,13),2)
        m = rng.choice((2,4,6,10,12,14))
        if family=="transient" and i%3==0:
            m=0
        ram = [rng.randrange(16) for _ in range(16)]
        if family == "transient":
            ram[cells[0]] |= 1
        if family=="public":
            for digit in cells:
                ram[digit] = 0
        regs = m*4096 + odd[1]*256 + odd[0]*16 + rng.randrange(16)
        if revision:
            regs ^= 32
        return dict(pc=entry, flags=rng.randrange(16),ram=ram,regs=regs)
    initial = [state(0),state(1)]
    if initial[1]["regs"]>>4 == initial[0]["regs"]>>4:
        initial[1]["regs"] ^= 128
    return board, initial, dict(rows=rows, stop=stop, probe=probe, selected=selected)


def control(seed, i):
    board, states, meta = image(seed, "dense", 64+i)
    rows = meta["rows"]
    d = board["devices"][0]
    rom = d["rom"]
    n = i % 5
    if n == 0:
        board["wires"][0].update(bias=1,digit=rows[1]["digit"])
    elif n == 1:
        p = rows[1]["start"]%256
        rom[p] = 176+rows[0]["digit"]
        rom[(p+3)%256] = 192+rows[0]["digit"]
    elif n == 2:
        rom[(rows[0]["start"]+3)%256] = 192+rows[1]["digit"]
    elif n == 3:
        rom[(rows[0]["start"]+1)%256] = 0xA4
    else:
        d["watches"][0]["ram"] = [[rows[1]["digit"],1,1]]
    return board,states
