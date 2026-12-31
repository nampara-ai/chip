from hashlib import sha256
from random import Random

FAMILIES = ("full", "stores", "mixed", "triples", "irregular", "public")


def stream(seed, family, i):
    return Random(int(sha256(f"feedback/{seed}/{family}/{i}".encode()).hexdigest(), 16))


def wire(trigger, digit, mode, field, index, scale, bias):
    return dict(source=0, target=0, trigger=str(1 << trigger), digit=digit, mode=mode,
                field=field, index=index, scale=scale, bias=bias)


def image(seed, family, i):
    rng = stream(seed, family, i)
    full = family in ("full", "public")
    if full:
        widths = [2]*8
    elif family == "triples":
        widths = [3, 3, 2, 3, 2, 3][:2+i%4]
    elif family == "control":
        widths = [4, 2, 2]
    else:
        widths = [2]*(2+(i*5+FAMILIES.index(family))%7)
    addrs = rng.sample(range(16), sum(widths))
    entry = 255-rng.randrange(4) if i%2 == 0 else rng.randrange(256)
    groups = []
    rows = []
    watches = []
    wires = []
    for g, width in enumerate(widths):
        digits = [addrs.pop() for _ in range(width)]
        group = dict(digits=digits, ops=[], offset=len(wires), start=len(rows), family=family)
        groups.append(group)
        for k, d in enumerate(digits):
            src = 1 if k == 0 else 2
            sign = 1 if full else rng.choice((1, -1))
            gate = 2 if full or k+1 < width else rng.choice((1, 2))
            if family=="public" and k==1:
                gate = 1 if g%3 == 1 else 2
            logic = rng.choice((0x33,0x43,0x70,0x80,0x60)) if family=="irregular" else 0
            code = [176+d, 0x53, (16 if sign==1 else 32)+src]
            if logic:
                code += [rng.choice((0xd2,0xe2)),logic]
            code += [192+d]
            cross = k>0 and (family in ("stores", "control") or width>=3 and k+1<width)
            if cross:
                code += [192+digits[0]]
            r = dict(src=src, sign=sign, gate=gate, digit=d, logic=logic, cross=cross, body=code)
            group["ops"].append(r)
            rows.append(r)
            wires.append(wire(len(watches), d, "add", "reg", 0, 0, 0))
            watches.append(dict(op=[255,192+d]))
        group["feeds"] = []
        if family in ("stores", "control"):
            continue
        x, y = digits[0], digits[-1]
        if full:
            v = rng.choice((0,2))
            group["bit"] = v
            watches.append(dict(op=[255,192+y],ram=[[x,14,0]],regs=[2,v]))
            patch = [("xor","reg",0,0,1)]
        elif family=="mixed":
            watches.append(dict(op=[255,192+y]))
            patch = [("set","flags",0,1,rng.randrange(-8,8)),
                     ("set","ram",x,1,rng.randrange(-8,8)),
                     ("xor","ram",y,rng.choice((-1,3,5)),rng.randrange(-8,8)),
                     ("add","ram",x,rng.choice((2,4,6)),rng.randrange(-8,8))]
        else:
            watches.append(dict(op=[255,192+y]))
            patch = [(("set","xor","add")[(g+i)%3],"reg",0,rng.choice((-5,-3,1,7)),rng.randrange(-8,8))]
        for args in patch:
            edge = wire(len(watches)-1, x, *args)
            group["feeds"].append(edge)
            wires.append(edge)
        group["watch"] = len(watches)-1
    prior = entry
    for j, r in enumerate(rows):
        room = 6-len(r["body"])
        gap = rng.randrange(room+1) if j else 0
        pos = prior+1+gap if j else entry
        exitpc = pos+len(r["body"])+1
        r.update(pc=pos, back=prior, end=exitpc, last=j==len(rows)-1, depth=j)
        prior = exitpc
    rom = [rng.randrange(256) for _ in range(256)]
    for j, r in enumerate(rows):
        if r["last"]:
            jump = rng.randrange(16)
        else:
            delta = rows[j+1]["pc"]-r["end"]+1
            if not 1<=delta<=7:
                raise ValueError(delta)
            jump = 192+16*r["gate"]+delta
        if not 1<=r["end"]-r["back"]<=8:
            raise ValueError(r)
        for p, byte in enumerate([*r["body"],jump,256+r["back"]-r["end"]]):
            rom[(r["pc"]+p)&255] = byte
    stop = 5+i%2 if family=="public" else None
    publish = 0
    if stop is not None:
        j = groups[stop]["watch"]
        watches += [watches[j]]*(64-len(watches))
        publish = (1<<j) | (1<<63)
    board = dict(devices=[dict(rom=rom,watches=watches,publish=str(publish))],wires=wires)
    if family=="control":
        if i%3==1:
            rom[(entry+1)&255] = 0xe2
        if i%3==2:
            rom[(entry+1)&255] = 0xa4
    presets = []
    h = rng.sample((7,9,11,13,15),2)
    for p in range(2):
        m = rng.choice((2,4,6,8,10,12,14))
        k = 3 if full else rng.choice((3,5,7,9,11,13))
        presets.append(dict(pc=entry, regs=m*4096+h[p]*256+k*16+rng.randrange(16),
                            flags=rng.randrange(16),ram=[rng.randrange(16) for _ in range(16)]))
    return board,presets,dict(groups=groups,stop=stop)
