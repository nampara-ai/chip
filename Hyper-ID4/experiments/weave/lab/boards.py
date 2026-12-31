from copy import deepcopy
from hashlib import sha256
from random import Random

FAMILIES=("outer-left","outer-right","nested-left","nested-right")
TIE=(1<<63)|(1<<14)
NAMES=("base","early","late","shadow","branch","child","apart","inner")


def need(ok,*details):
    if not ok:
        raise ValueError(details)


def image(seed,family,index):
    rng=Random(sha256(f"weave lag {family} {index} {seed}".encode()).digest())
    nested=family.startswith("nested")
    left=family.endswith("left")
    origin=rng.randrange(235,256) if index%2 else rng.randrange(190)
    rom=list(rng.randbytes(256))
    marker,lag,lo,hi,top,passive=rng.sample(range(16),6)
    order=[marker,lo,lag,hi,top] if nested else [marker,lag,lo,hi,top]
    mask=rng.randrange(2,16,2)
    offset=rng.randrange(1,16,2)
    increment=15 if index%4>=2 else 1
    first=rng.choice([True,False])
    wait=rng.randrange(9,14)
    high=rng.randrange(5,9)
    ram=[rng.randrange(16) for i in range(16)]
    ram[lag]=0
    ram[marker],tag,reset=rng.sample(range(16),3)
    clocks={}
    previous=origin
    pc=origin
    for d in order:
        code=[176+d]
        if d==lag:
            code.append(112 if left else 128)
        elif d==marker:
            if rng.randrange(2):
                code.extend([83,83])
        elif d in (lo,hi):
            pre=first if d==lo else not first
            add=17 if increment==1 else 33
            code.extend([83,add] if pre else [add,83])
            seq=[]
            v=0 if pre else mask
            for _ in range(16):
                seq.append(v)
                v=((v^mask)+1)%16 if pre else ((v+1)%16)^mask
            need(len(set(seq))==16 and seq[0]==v and (seq[-1]^(mask if pre else 0))==15)
            clocks[d]=[0]+seq[::-1]
            ram[d]=clocks[d][wait if d==lo else high]
        else:
            code.append(18)
        for _ in range(rng.randrange(5-len(code))):
            code.insert(rng.randrange(1,len(code)+1),rng.randrange(16))
        code.append(192+d)
        gap=rng.randrange(2) if d!=top else 0
        if d!=top:
            code.append((226 if d in (lo,hi) else 242)+gap)
        back=pc+len(code)
        delta=previous-back
        need(-8<=delta<0)
        code.append(256+delta)
        for j,byte in enumerate(code):
            rom[(pc+j)%256]=byte
        previous=back
        pc+=len(code)+gap
    phase=rng.randrange(7,14)
    watches=[dict(op=[255,192+d]) for d in order]
    while len(watches)<64:
        watches.append(dict(op=[255,192+top]))
    bit=8 if left else 1
    watches[9]=dict(op=[255,192+lag],ram=[[lag,bit,bit]])
    watches[12]=dict(op=[255,192+marker],ram=[[marker,15,tag]])
    watches[14]=dict(op=[255,192+top],ram=[[top,15,(ram[top]+phase*offset)%16]])
    watches[63]=deepcopy(watches[14])
    def wire(trigger,d,mode="add",bias=0,field="ram",src=top,scale=0):
        return dict(source=0,target=0,trigger=str(trigger),mode=mode,digit=d,bias=bias,
                    field=field,index=src,scale=scale)
    tx=16|(1<<62)
    wires=[wire(1<<i,d) for i,d in enumerate(order)]
    wires.extend([wire(1<<9,lag),wire(1<<12,marker),wire(tx,marker,"set",reset),
                  wire(tx,lag,"set",0),wire(tx,hi,"set",clocks[hi][rng.randrange(1,4)])])
    field,src=rng.choice([("ram",top),("pc",1),("flags",0),("reg",0),("pc",0)])
    wires.append(wire(tx,lo,"set",rng.randrange(-128,128),field,src,rng.randrange(-127,128,2)))
    for mode in ("xor","add"):
        wires.append(wire(tx,lo,mode,rng.randrange(1,16)))
    rng.shuffle(wires)
    wires.insert(0,wire(tx,lo,"set",0,"ram",marker,3))
    wires.append(wire(TIE,lo,"xor",8))
    board=dict(devices=[dict(rom=rom,publish="0",watches=watches)],wires=wires)
    start=dict(pc=origin,ram=ram,flags=rng.randrange(16),
               regs=(mask<<12)+(offset<<8)+(increment<<4)+rng.randrange(16))
    shift=2+index%3
    starts={k:deepcopy(start) for k in NAMES if k!="inner"}
    for k,depth in [("early",4),("late",3),("shadow",shift),("child",shift)]:
        starts[k]["ram"][lag]=1<<(4-depth if left else depth-1)
    starts["early"]["ram"][lo]=clocks[lo][wait-2]
    starts["late"]["ram"][lo]=clocks[lo][wait+2]
    starts["branch"]["ram"][marker]=tag
    starts["child"]["ram"][marker]=tag
    starts["apart"]["ram"][passive]^=1<<rng.randrange(4)
    params=dict(order=order,passive=passive,marker=marker,lag=lag,lo=lo,hi=hi,top=top,
                shift=shift,wait=wait,high=high,phase=phase,offset=offset,increment=increment)
    return board,starts,params
