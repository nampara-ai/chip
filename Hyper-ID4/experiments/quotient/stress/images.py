from copy import deepcopy
from hashlib import sha256
from random import Random

FAMILIES = ("predicate", "payload", "overwrite")


def require(ok, *notes):
    if not ok:
        raise ValueError(notes)


def stream(seed, family, index):
    return Random(sha256(f"quotient stress {seed} {family} {index}".encode()).digest())


def image(seed, family, index):
    rng = stream(seed, family, index)
    order = rng.sample(range(16), 16)
    origin = rng.randrange(185, 256)
    rom = [rng.randrange(256) for _ in range(256)]
    mask = rng.randrange(2, 16, 2)
    stages = []
    pc = origin
    for i, d in enumerate(order):
        k = 15 if index%2 == 0 or i == 0 else 13 if i == 1 else rng.choice((13, 15))
        pre = bool(rng.getrandbits(1))
        carry = {}
        outputs = []
        for u in range(16):
            y = (u ^ (mask if pre else 0)) + k
            v = (y & 15) ^ (0 if pre else mask)
            if y >= 16:
                carry[u] = v
            outputs.append(v)
        orbit = [0]
        for _ in range(15):
            orbit.append(outputs[orbit[-1]])
        require(len(carry) == len(set(carry.values())) == k)
        require(len(set(orbit)) == 16 and outputs[orbit[-1]] == 0)
        add = 17 if k == 15 else 18
        code = [176+d, *([83,add] if pre else [add,83]), 192+d]
        if rng.randrange(2):
            code.append(rng.randrange(16))
        gap = rng.randrange(8 - len(code) - 2)
        code.extend([226+gap if i < 15 else rng.randrange(16), 0])
        dest = origin if not stages else stages[-1]["exit"]
        jump = dest - (pc + len(code) - 1)
        require(-8 <= jump < 0)
        code[-1] = 256 + jump
        for j, op in enumerate(code):
            rom[(pc+j)%256] = op
        stages.append(dict(d=d, pc=pc%256, carry=carry, exit=pc+len(code)-1))
        pc += len(code) + gap

    test, dead = rng.sample(range(1,15), 2)
    bit = index % (3 if family == "payload" else 4)
    flip = 1 << bit
    def pair(i, f):
        table = stages[i]["carry"]
        a = rng.choice([v for v in table if v^f in table])
        b = a^f
        require((table[a]^table[b]) & f)
        return a, b, table[a], table[b]

    a, b, va, vb = pair(test, flip)
    h, t, _, _ = pair(dead, 1)
    watches = [dict(op=[255,192+d]) for d in order]
    top = watches[-1]
    watches.append(deepcopy(top))
    gate_mask = flip | (rng.randrange(16) & ~(va^vb))
    watches.append(dict(top, ram=[[order[test], gate_mask, vb]]))
    while len(watches)<64:
        watches.append(deepcopy(top))
    top_bit = 1 << 15
    tie = (1 << 63) | (1 << 16)
    def edge(trigger, dst, mode, src, scale, bias, field="ram"):
        return dict(source=0, target=0, trigger=str(trigger), digit=order[dst],
                    mode=mode, field=field, index=order[src] if field=="ram" else src,
                    scale=scale, bias=bias)

    links = [edge(1<<i, i, "add", i, 0, 0) for i in range(16)]
    for j in range(1,15):
        field, src = rng.choice((("ram",15), ("reg",0), ("flags",0), ("pc",1)))
        links.append(edge(top_bit, j, "set", src, rng.randrange(-127,128,2), rng.randrange(-32,32), field))
    root = next(v for v in range(16) if v not in stages[0]["carry"])
    assignment = rng.randrange(16)
    xor = rng.randrange(1,16)
    addition = root - (assignment^xor)
    if family == "payload":
        scale = rng.choice((-1,1))*(8>>bit)
        links.append(edge(top_bit, 0, "add", test, scale, -scale*va))
    elif family == "predicate":
        links.append(edge(1<<17, 0, "add", test, 0, 8))
    links.append(edge(tie, 0, "xor", 15, 0, xor))
    links.append(edge(top_bit, 0, "add", 15, 0, addition))
    rng.shuffle(links)
    positions = sorted(rng.sample(range(len(links)+1),3))
    sets = [edge(top_bit, 0, "set", dead, 8, rng.randrange(-8,8)),
            edge(top_bit, 0, "set", 15, 0, assignment)]
    if family == "overwrite":
        sets.append(edge(1<<17, 0, "set", 15, 0, assignment^8))
    for n, wire in enumerate(sets):
        links.insert(positions[n]+n, wire)
    board = dict(devices=[dict(rom=rom, watches=watches, publish="0")], wires=links)
    ram = [0]*16
    for stage in stages:
        ram[stage["d"]] = rng.choice(list(stage["carry"]))
    ram[order[test]], ram[order[dead]] = a, h
    ram[order[15]] = rng.randrange(16)
    start = dict(pc=origin, regs=mask*4096+13*256+15*16+rng.randrange(16), flags=rng.randrange(16), ram=ram)
    states = [start] + [deepcopy(start) for _ in range(3)]
    states[1]["ram"][order[test]] = b
    states[2]["ram"][order[dead]] = t
    states[3]["ram"] = [rng.randrange(16) for _ in range(16)]
    public = deepcopy(board)
    public["devices"][0]["publish"] = str(tie)
    return board, public, states, stages, dict(live=test, dead=dead, bit=bit, gate=gate_mask, root=root)
