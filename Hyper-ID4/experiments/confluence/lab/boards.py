from copy import deepcopy
from hashlib import sha256
from random import Random

FAMILIES = ("add-left","add-right","sub-left","sub-right")
TIE = (1<<63) | (1<<14)


def need(ok,*notes):
    if not ok:
        raise ValueError(notes)


def image(seed,family,index):
    rng = Random(sha256(f"confluence cut {seed} {family} {index}".encode()).digest())
    left = family.endswith("left")
    borrow = family.startswith("sub")
    n = 5 + index%4
    cells = rng.sample(range(16),16)
    order = cells[:n]
    lag,top = order[-2:]
    origin = rng.randrange(239,256) if index%2 else rng.randrange(160)
    rom = list(rng.randbytes(256))
    mask = rng.randrange(2,16,2)
    gate = rng.choice((1,3,5)) if borrow else rng.choice((11,13,15))
    phase = rng.randrange(1,16,2)
    rows = []
    pc = origin
    ram = [rng.randrange(16) for _ in range(16)]
    for i,d in enumerate(order):
        pre = bool(rng.getrandbits(1))
        change = phase if d==top else -gate if borrow else gate
        code = [176+d]
        if d==lag:
            code.append(112 if left else 128)
            ram[d] = 0
        else:
            add = 18 if d==top else 33 if borrow else 17
            code.extend([83,add] if pre else [add,83])
            values = [(u^(mask if pre else 0))+change for u in range(16)]
            nxt = [(x%16)^(0 if pre else mask) for x in values]
            cycle = [0]
            for _ in range(15):
                cycle.append(nxt[cycle[-1]])
            need(len(set(cycle))==16 and nxt[cycle[-1]]==0)
            if d==top:
                outputs = [ram[d]]
                for _ in range(16):
                    outputs.append(nxt[outputs[-1]])
            else:
                fires = [x>=0 if borrow else x>=16 for x in values]
                need(sum(fires) in (11,13,15))
                if i:
                    ram[d] = rng.choice([u for u in range(16) if fires[u]])
                else:
                    slow = rng.choice([u for u in range(16) if not fires[u] and fires[nxt[u]]])
                    ram[d] = nxt[slow]
        if rng.randrange(2):
            code.insert(rng.randrange(1,len(code)+1),rng.randrange(16))
        code.append(192+d)
        gap = rng.randrange(6-len(code))
        if d!=top:
            code.append((242 if d==lag else 226)+gap)
        back = origin if not i else rows[-1]["return"]
        jump = back-(pc+len(code))
        need(-8<=jump<0)
        code.append(256+jump)
        for t,byte in enumerate(code):
            rom[(pc+t)%256] = byte
        rows.append({"cell":d,"pc":pc%256,"return":pc+len(code)-1})
        pc += len(code)+gap
    watches = [dict(op=[255,192+d]) for d in order]
    while len(watches)<64:
        watches.append(dict(op=[255,192+top]))
    watches[14] = dict(op=[255,192+top],ram=[[top,15,outputs[13]]])
    watches[63] = deepcopy(watches[14])
    bit = 8 if left else 1
    watches[12] = dict(op=[255,192+lag],ram=[[lag,bit,bit]])
    def wire(trigger,d,mode="add",field="ram",src=top,scale=0,bias=0):
        return dict(source=0,target=0,trigger=str(trigger),digit=d,mode=mode,
                    field=field,index=src,scale=scale,bias=bias)
    wires = [wire(1<<j,d) for j,d in enumerate(order)]
    wires.append(wire(1<<12,lag))
    tx = (1<<(n-1)) | (1<<62)
    for d in order[:-2]:
        field,src = rng.choice([("ram",top),("reg",0),("flags",0),("pc",0),("pc",1)])
        wires.append(wire(tx,d,"set",field,src,rng.randrange(-123,126,2),rng.randrange(-127,128)))
        wires.append(wire(tx,d,"xor",bias=rng.randrange(1,16)))
        wires.append(wire(tx,d,"add",bias=rng.randrange(1,16)))
    rng.shuffle(wires)
    wires.insert(0,wire(tx,order[0],"set","ram",lag,3,1))
    wires.append(wire(TIE,order[0],"xor",bias=8))
    board = dict(devices=[dict(rom=rom,watches=watches,publish="0")],wires=wires)
    scratch = outputs[0]^(14 if outputs[0]^outputs[index+1]==15 else 15)
    start = dict(pc=origin,flags=rng.randrange(16),regs=(mask<<12)+(phase<<8)+(gate<<4)+scratch,ram=ram)
    delay,skip = 2+index%3,1+index
    starts = {k:deepcopy(start) for k in ("base","slow","shift","ahead","apart","flags","scratch")}
    starts["slow"]["ram"][order[0]] = slow
    starts["shift"]["ram"][lag] = 1<<(4-delay if left else delay-1)
    starts["ahead"]["ram"][top] = outputs[skip]
    starts["apart"]["ram"][cells[-1]] ^= 1<<rng.randrange(4)
    starts["flags"]["flags"] ^= 1<<rng.randrange(4)
    starts["scratch"]["regs"] ^= 1<<rng.randrange(4)
    return board,starts,dict(delay=delay,skip=skip,order=order,passive=cells[-1],gate=gate)
