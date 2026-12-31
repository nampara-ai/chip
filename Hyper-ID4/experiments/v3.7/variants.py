import json
import random
from pathlib import Path
from freeze import HERE, verify

def apply(columns,x):
    y=0
    while x:
        y^=columns[(x&-x).bit_length()-1]
        x&=x-1
    return y

def order_ok(width,taps):
    p=(1<<width)-1
    m=p
    q=2
    factors=[]
    while q<=m//q:
        if not m%q:
            factors.append(q)
            while not m%q:m//=q
        q+=1
    if m>1:factors.append(m)
    a=[1<<(i+1) for i in range(width-1)]+[taps]
    powers=[a]
    for _ in range(1,width):
        a=[apply(a,x) for x in a]
        powers.append(a)
    def test(n):
        x=1
        for k,b in enumerate(powers):
            if n>>k&1:x=apply(b,x)
        return x
    return test(p)==1 and all(test(p//q)!=1 for q in factors)

def matrix(r,n):
    for _ in range(5000):
        a,b=r.sample(range(2,16),2)
        taps=[r.choice([1,a|1])]+[r.choice([0,1,a,b]) for _ in range(n-1)]
        if taps[0]!=1:
            a=taps[0]
            taps=[v if v in (0,1,b) else a for v in taps]
        if a==b or not (taps[-1] or taps[-2]):continue
        word=sum(v<<(4*i) for i,v in enumerate(taps))
        if order_ok(4*n,word):return a,b,taps
    raise RuntimeError(n)

def case(r,i,n,style):
    a,b,taps=matrix(r,n)
    if style=='reducible':
        taps=[1]+[0]*(n-1)
    regs=[0,1,a,b]
    cells=r.sample(range(16),16)
    x=r.randrange(1,1<<(4*n))
    init=[0]*r.randrange(1,6)
    for j,v in enumerate(regs[1:],1):init.extend([0x90+v,0xa0+4*j])
    for j in range(n):init.extend([0x90+(x>>(4*j)&15),0xc0+cells[j]])
    head=len(init)
    code=init+[0xb0+cells[0],0x70,0xc0+cells[0]]
    back=head
    def link():
        nonlocal back
        delta=len(code)+1-back
        assert 1<=delta<=8
        code.extend([0xf2,0x100-delta])
        back=len(code)-1
    link()
    track=r.sample(list(range(1,n)),r.randint(1,min(4,n-1)))
    for j in range(1,n):
        code.append(0xb0+cells[j])
        link()
        code.extend([0xe3,0x70,0xf4,0x70,0x41])
        if j in track:
            code.append(0xc0+cells[n+track.index(j)])
        else:
            code.append(0x40)
        link()
        code.append(0xc0+cells[j])
        link()
    for j,v in enumerate(taps):
        if not v:continue
        code.extend([0xb0+cells[j],0xe2,0xf2,0x50+regs.index(v),0xc0+cells[j]])
        link()
    j=r.choice(range(n))
    code.extend([0xb0+cells[j]]+[r.choice([0x70,0x80])]*r.randint(1,3))
    link()
    saved=0xc0+cells[-1]
    if style=='coupled':
        code.extend([0xb0+cells[n],0x52,0xc0+cells[n+1]])
        link()
        code.extend([0xb0+cells[n+1],0xc0+cells[j]])
    elif style=='bias':
        code.extend([0xb0+cells[j],0x51,0xc0+cells[j]])
    elif style=='toggle':
        code.extend([0xb0+cells[-1],0x60,saved])
    elif style=='zero':
        code.extend([0xd2,0xf2,saved])
    else:
        code.extend([0xe2,0xf2,saved])
    assert 1<=len(code)-back<=8
    code.append(0x100-(len(code)-back))
    assert len(code)<=256
    return dict(name='alt_%02d'%i,family=style,hex=bytes(code).hex(),width=4*n,head=head,
                cells=cells[:n],seed=x,taps=sum(v<<(4*j) for j,v in enumerate(taps)),history=track)

def main():
    verify()
    r=random.Random(int(json.loads((HERE/'seeds.json').read_text())['challenge'],16))
    design=[(n,k) for n in (4,5,6,7,8) for k in ('carry','zero')]
    design.extend((n,k) for n in (4,6,8) for k in ('coupled','bias','toggle','reducible'))
    rows=[case(r,i,n,k) for i,(n,k) in enumerate(design)]
    with (HERE/'variants.json').open('x') as f:print(json.dumps(rows,indent=2),file=f)

if __name__=="__main__":main()
