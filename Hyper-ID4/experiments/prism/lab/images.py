from copy import deepcopy
from hashlib import sha256
from random import Random

FAMILIES=("plus-forward","minus-forward","plus-reverse","minus-reverse")
TIE=(1<<63)|(1<<14)


def need(ok,*context):
    if not ok:
        raise ValueError(context)


def draw(seed,family,index):
    rng=Random(sha256(f"prism {seed} {family} {index}".encode()).digest())
    x,y,z,d,a,b,e,passive=rng.sample(range(16),8)
    p,q=rng.sample((3,rng.choice([5,7])),2)
    odd=rng.randrange(3,15,2)
    forward=family.endswith("forward")
    plus=family.startswith("plus")
    code=[]
    def push(*seq):
        need(1<=len(seq)<=6)
        pos=rng.randrange(len(seq),7)
        code.append([rng.randrange(16) for _ in range(pos-len(seq))]+list(seq))
    def gate(i,width,op,long):
        push(176+i,op)
        if long:
            push(210,243,160-width,rng.randrange(16),192+i)
        else:
            push(211,rng.randrange(16),242,160-width,192+i)
    first,second=(x,y) if forward else (y,x)
    if index&2:
        gate(a,p,17 if plus else 34,bool(index&4))
    push(176+first,19 if plus else 35,192+first,172)
    push(176+second,17 if forward else 33,192+second,83,192+z)
    push(144+odd,172)
    if not index&2:
        gate(a,p,17 if plus else 34,bool(index&4))
    gate(b,q,34 if plus else 17,not index&4)
    size=sum(len(line)+2 for line in code)-1
    entry=rng.randrange(257-size,256) if index%2 else rng.randrange(257-size)
    rom=list(rng.randbytes(256))
    pc=last=entry
    for j,line in enumerate(code):
        block=line+([242] if j+1<len(code) else [])
        back=pc+len(block)
        need(-8<=last-back<0)
        block.append(256+last-back)
        for byte in block:
            rom[pc%256]=byte
            pc+=1
        last=back
    need(pc==entry+size and (pc>256)==bool(index%2))
    ram=[rng.randrange(16) for _ in range(16)]
    ram[a]=16-rng.randrange(1,p+1)
    ram[b]=16-rng.randrange(1,q+1)
    when=rng.randrange(2,q+1)
    target=16-q+(ram[b]+when-16)%q
    watches=[dict(op=[255,192+i]) for i in (x,y,z,a,b)]
    for i,m,v in [(x,3,rng.randrange(4)),(y,7,rng.randrange(8)),(z,8,8),(a,15,16-p),(b,15,16-q)]:
        watches.append(dict(op=[255,192+i],ram=[[i,m,v]]))
    watches.extend(dict(op=[255,192+z]) for _ in range(64-len(watches)))
    watches[14]=dict(op=[255,192+b],ram=[[b,15,target]])
    watches[63]=deepcopy(watches[14])
    def wire(mask,digit,mode="add",src=z,scale=0,bias=0):
        return dict(source=0,target=0,trigger=str(mask),digit=digit,mode=mode,field="ram",index=src,scale=scale,bias=bias)
    wires=[wire(1<<i,k) for i,k in enumerate([x,y,z,a,b,x,y,z,a,b])]
    stamp=4|(1<<62)
    wires.extend([wire(stamp,d,"set",z,rng.randrange(-127,128,2),rng.randrange(16)),
                  wire(stamp,d,"xor",z,rng.randrange(-128,128),rng.randrange(16)),
                  wire(stamp,d,"add",z,0,rng.randrange(1,16)),
                  wire(16,e,"set",b,rng.randrange(-127,128,2),rng.randrange(16))])
    rng.shuffle(wires)
    wires.insert(0,wire(stamp,d,"set",x,1,1))
    wires.append(wire(TIE,e,"xor",b,0,rng.randrange(1,16)))
    board=dict(devices=[dict(rom=rom,publish="0",watches=watches)],wires=wires)
    start=dict(pc=entry,ram=ram,regs=(odd<<12)|0xf10|rng.randrange(16),flags=rng.randrange(16))
    starts=[start]
    for changes in ({z:7,d:3,e:5},{},{x:8,y:8},{x:8},{y:8},{x:2},{y:1},{passive:9}):
        s=deepcopy(start)
        for i,m in changes.items():
            s["ram"][i]^=m
        if not changes:
            s["regs"]^=rng.randrange(1,16)
            s["flags"]^=rng.randrange(1,16)
        starts.append(s)
    for i,m in [(a,p),(b,q)]:
        s=deepcopy(start)
        s["ram"][i]=16-m+(ram[i]+1-16)%m
        starts.append(s)
    u=deepcopy(starts[3])
    u["ram"][z]^=15
    u["ram"][passive]^=6
    u["flags"]^=8
    starts.append(u)
    return board,starts,dict(x=x,y=y,z=z,d=d,e=e,a=a,b=b,p=p,q=q,step=odd,entry=entry,
                             size=size,when=when,passive=passive,order=[x,y,z,d,a,b,e])
