import random
from driver import *

def validate(lib,o,name,n,s=ZERO,t=0):
    expected,rounds,spent=o.check(name,n,s,t)
    states,m,_,_=sample(lib,[n],[s])
    require(states==[expected],name,n,s,t,states,expected)
    nr,de,ne,ce,probes,hist,_,_,_=m
    require(hist<=min(nr,529) and probes<=8193 and ne<=nr and ce<=de<=n and ne<=ce and nr-ne<=de-ce,'debits',m)
    if n>=(4096+(9 if s==ZERO else 0)):
        require(nr==rounds-1 and de==o.charge(name,nr,t),name,'return',s,t,n,m,rounds,spent)
        require(ne<=16386 and nr>=ne and probes<=8193,name,'residual',m)
    return states[0],m[:6]

def check(lib,o,name,code):
    lib.prepare(code,len(code),1)
    lib.hint(0,0)
    rng=random.Random(31126)
    for n in (0,1,4095,4096,4105,10**6,10**9):
        states,m,_,_=sample(lib,[n])
        require(states[0]==o.check(name,n)[0] and m[6:]==[0,0,0] and m[:2]==m[2:4],name,'direct',n,m)
    lib.hint(LIMIT,1)
    validate(lib,o,name,10**6)
    _,m,_,_=sample(lib,[LIMIT])
    require(m[8]==2 and m[6]==8388544,'subspace build',m)
    count=65535*8
    ts=(U*(count+1))()
    words=(c.c_uint32*(count+1))()
    require(lib.grid(ts,words)==count,'grid')
    for j in range(count+1):
        r=j*8192+j//8
        require(ts[j]==o.charge(name,r) and words[j]==o.word(r),name,j,ts[j],words[j])
    stops=set(range(0,8193))
    for j in [0,1,7,8,9,count-1,count]+[rng.randrange(count) for _ in range(360)]:
        for a in (9+ts[j],9+ts[j]+ts[count],9+ts[j]+(LIMIT-9-ts[j])//ts[count]*ts[count]):
            for delta in (-1,0,1,65,66,67,68,69,86,170):
                if 0<=a+delta<=LIMIT:stops.add(a+delta)
    stops.update([10**9,10**12,LIMIT])
    stops.update(rng.getrandbits(64) for _ in range(4096))
    reset=[validate(lib,o,name,n) for n in sorted(stops)]
    edited=[]
    for k in range(96):
        t=rng.randrange(P)
        s=(9,0x4710+rng.randrange(16),k%16,(rng.getrandbits(32)<<32)|o.dll.word_ref(t))
        for n in [0,1,4095,4096,10**6,LIMIT]+[rng.getrandbits(64) for _ in range(26)]:
            edited.append(validate(lib,o,name,n,s,t))
    split=[]
    for _ in range(512):
        end=rng.getrandbits(64)
        first=rng.randrange(end+1)
        a=sample(lib,[first])[0]
        b=sample(lib,[end-first],a)[0]
        require(b[0]==o.check(name,end)[0],'split',first,end,b)
        split.append(b)
    probes=[9+ts[1]+200+i for i in range(32)]+[LIMIT,10**12]+[rng.getrandbits(64) for _ in range(64)]
    expected=[o.check(name,n)[0] for n in probes]
    faults=[]
    for i in range(3):
        require(sample(lib,probes)[0]==expected,'positive control')
        lib.damage(i,1)
        bad=sum(x!=y for x,y in zip(sample(lib,probes)[0],expected,strict=True))
        lib.damage(i,-1)
        require(bad>0 and sample(lib,probes)[0]==expected,'fault',i,bad)
        faults.append(bad)
    require(sample(lib,[0])[1]==[0]*6+m[6:],'lifetime counters')
    lib.drop()
    return dict(segments=count,reset=len(reset),edited=len(edited),split=len(split),mutants=faults,per_fault=len(expected),sha256=digest([reset,edited,split]))

if __name__=='__main__':
    o=Oracle(sys.argv[1])
    lib=library(inspect=True)
    for k,raw in published().items():
        print(json.dumps(dict(program=k,**check(lib,o,k,raw))),flush=True)
