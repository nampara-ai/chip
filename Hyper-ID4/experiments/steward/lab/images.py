from copy import deepcopy
from hashlib import sha256
from random import Random

FAMILIES=("early-add","early-sub","split-add","split-sub")
TIE=(1<<63)|(1<<14)


def need(ok,*notes):
    if not ok:
        raise ValueError(notes)


def draw(seed,family,index):
    rng=Random(sha256(f"steward dual {seed} {family} {index}".encode()).digest())
    split=family.startswith("split")
    borrow=family.endswith("sub")
    rom=list(rng.randbytes(256))
    entry=rng.randrange(236,256) if index%2 else rng.randrange(175)
    mark,a,b,lo,hi,phase,passive=rng.sample(range(16),7)
    order=[mark,a,lo,b,hi,phase] if split else [mark,a,b,lo,hi,phase]
    sign=bool(index&2)
    left={a:sign,b:not sign}
    fan=7 if index&4 else 5
    step=rng.randrange(1,16,2)
    mask=rng.randrange(1,16)
    arith=16-fan if borrow else fan
    shift={x:112 if left[x] else 128 for x in (a,b)}
    previous=pc=entry
    for x in order:
        ops=[176+x]
        if x in shift:
            ops.extend([shift[x],83] if rng.getrandbits(1) else [83,shift[x]])
        elif x==mark:
            if rng.getrandbits(1):
                ops.extend([83,83])
        else:
            ops.append(18 if x==phase else 33 if borrow else 17)
        for _ in range(rng.randrange(5-len(ops))):
            ops.insert(rng.randrange(1,len(ops)+1),rng.randrange(16))
        ops.append(192+x)
        gap=rng.randrange(2) if x!=phase else 0
        if x!=phase:
            ops.append((226 if x in (lo,hi) else 242)+gap)
        back=pc+len(ops)
        need(-8<=previous-back<0)
        ops.append(256+previous-back)
        for j,op in enumerate(ops):
            rom[(pc+j)%256]=op
        pc+=len(ops)+gap
        previous=back
    ram=[rng.randrange(16) for _ in range(16)]
    ram[lo]=ram[hi]=0
    ram[mark],alternative,reset=rng.sample(range(16),3)
    when=rng.randrange(3,16)
    watches=[dict(op=[255,192+x]) for x in order]
    while len(watches)<64:
        watches.append(dict(op=[255,192+phase]))
    for i,x in enumerate((a,b)):
        bit=8 if left[x] else 1
        watches[8+i]=dict(op=[255,192+x],ram=[[x,bit,bit]])
    watches[14]=dict(op=[255,192+phase],ram=[[phase,15,(ram[phase]+step*when)%16]])
    watches[63]=deepcopy(watches[14])
    def wire(bits,digit,mode="add",bias=0,field="ram",src=phase,scale=0):
        return dict(source=0,target=0,trigger=str(bits),digit=digit,mode=mode,field=field,
                    index=src,scale=scale,bias=bias)
    wires=[wire(1<<i,x) for i,x in enumerate(order)]
    wires.extend(wire(1<<(8+i),x) for i,x in enumerate((a,b)))
    tx=(1<<5)|(1<<61)
    wires.append(wire(tx,mark,"set",reset))
    for x in (a,b,lo,hi):
        field,src=rng.choice([("pc",0),("pc",1),("reg",0),("ram",phase),("flags",0)])
        wires.append(wire(tx,x,"set",rng.randint(-128,127),field,src,rng.randrange(-127,128,2)))
    for mode in ("xor","add"):
        wires.append(wire(tx,lo,mode,rng.randrange(1,16)))
    rng.shuffle(wires)
    wires.insert(0,wire(tx,lo,"set",3,"ram",mark,7))
    wires.append(wire(TIE,hi,"xor",8))
    need(len(wires)==17)
    board=dict(devices=[dict(rom=rom,publish="0",watches=watches)],wires=wires)
    base=dict(pc=entry,ram=ram,regs=(mask<<12)+(step<<8)+(arith<<4)+rng.randrange(16),flags=rng.randrange(16))
    starts=[deepcopy(base) for _ in range(15)]
    for j in range(1,5):
        starts[j]["ram"][passive]^=j
    def lag(index,x,delay):
        starts[index]["ram"][x]^=1<<(4-delay if left[x] else delay-1)
    lag(5,a,4)
    lag(6,b,2)
    lag(7,a,3)
    lag(7,b,2)
    starts[8]["ram"][mark]=alternative
    starts[9]["ram"][mark]=alternative
    lag(9,a,4)
    for j,advance in enumerate(rng.sample(range(1,16),5),10):
        starts[j]["ram"][phase]=(ram[phase]+advance*step)%16
        starts[j]["ram"][passive]^=j
        starts[j]["flags"]=rng.randrange(16)
        starts[j]["regs"]^=rng.randrange(1,16)
    return board,starts,dict(order=order,passive=passive,entry=entry,step=step,fan=fan,event=when)
