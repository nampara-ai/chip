import io,json,random,tempfile
from contextlib import redirect_stdout
from itertools import islice,product
from pathlib import Path
from tools.id4 import Net
from verify.id4 import CPU,cases
from verify.boolean import Boolean,Logic,topology,propagate


def one(values):
    x,=values
    return x


class Parallel(Logic):
    def __init__(self,n):
        self.full=(1<<n)-1
    def neg(self,x):return x^self.full
    def both(self,x,y):return x&y
    def either(self,x,y):return x|y
    def diff(self,x,y):return x^y
    def ite(self,x,y,z):return z^(x&(z^y))


class Switches:
    def __init__(self,net):
        self.net=net
        self.state=net.group['pc']+net.group['r']+net.group['flags']
        self.ram=net.group['ram']
        assert len(self.state)==28 and len(self.ram)==64 and len(net.keep)==184
        def inverse(q):
            return one(g for p,d,g,s,_,_ in net.fets if p==1 and d==q and s=='VSS')
        def cell(q):
            j,g,s=one((i,g,s) for i,(p,d,g,s,_,_) in enumerate(net.fets) if p==1 and d==q and s!='VSS')
            self.omit.add(j)
            return g,s
        self.master={q:one(d for p,d,g,s,_,_ in net.fets if p==1 and g=='CLKB' and s==net.en[q]) for q in self.state}
        self.slave={q:inverse(q) for q in self.state}
        self.access={}
        self.omit=set()
        for q in self.ram:
            word,line=cell(q)
            comp,bar=cell(inverse(q))
            assert word==comp and bar!=line
            self.access[q]=word,line,bar
        assert len(self.omit)==128
        self.nodes=sorted(net.nodes)
        self.graph=[self.wires(skip) for skip in (False,True)]

    def wires(self,skip):
        def edges():
            for i,(p,d,g,s,w,_) in enumerate(self.net.fets):
                assert w>0 and p in (-1,1)
                if not skip or i not in self.omit:yield d,s,g,p>0
        return topology(self.nodes,edges())

    def settle(self,b,pins,held,skip=False):
        try:return propagate(b,self.graph[skip],pins,held)
        except ValueError as e:
            fault,q=e.args[0]
            raise AssertionError(({'contention':'short','undriven gate':'floating'}[fault],q)) from e

    def prove(self,b,op,reset,state,ram,nxt,mem):
        pins=dict(zip(self.net.pins,[0,b.neg(0),0,b.neg(0),reset,*op],strict=True))
        store=b.both(b.neg(reset),b.equals(op[4:],12))
        words=[b.both(store,b.equals(op[:4],i)) for i in range(16)]
        for phase in (0,1,2):
            high=phase==2
            pins['CLK']=b.neg(0) if high else 0
            pins['CLKB']=b.neg(pins['CLK'])
            held={self.master[q] if high else self.slave[q]:d if high else b.neg(x)
                  for q,x,d in zip(self.state,state,nxt,strict=True)}
            held.update(zip(self.ram,mem if phase else ram,strict=True))
            actual=self.settle(b,pins,held,phase==0)
            def expect(x,value):
                if actual[x]!=(b.neg(value),value):raise AssertionError((phase,x,'mismatch'))
            for x,y in held.items():expect(x,y)
            for q,x,d in zip(self.state,state,nxt,strict=True):
                expect(q,d if high else x)
                expect(self.master[q],d)
                if not high:expect(self.net.en[q],d)
            for i,q in enumerate(self.ram):
                word,line,bar=self.access[q]
                expect(word,0 if high else words[i//4])
                value=(nxt if high else state)[8+i%4]
                expect(line,value)
                expect(bar,b.neg(value))
                expect(q,(mem if phase else ram)[i])


def select(b,bits,words):
    for bit in bits:
        words=[[b.ite(bit,v,u) for u,v in zip(a,c,strict=True)] for a,c in zip(words[::2],words[1::2],strict=True)]
    return one(words)


def add(b,x,y,carry=0):
    out=[]
    for u,v in zip(x,y,strict=True):
        p=b.diff(u,v)
        out.append(b.diff(p,carry))
        prev,carry=carry,b.ite(p,carry,u)
    return out,carry,b.diff(carry,prev)


def expected(b,code,rst,state,ram):
    pc,reg,f=state[:8],state[8:24],state[24:]
    arg=code[:4]
    op=[b.equals(code[4:],i) for i in range(16)]
    words=[reg[j:j+4] for j in range(0,16,4)]
    x=select(b,arg[2:],words)
    y=select(b,arg[:2],words)
    data=select(b,arg,[ram[j:j+4] for j in range(0,64,4)])
    taken=b.either(op[15],b.either(b.both(op[13],f[0]),b.both(op[14],f[1])))
    delta=[b.ite(taken,v,b.neg(0) if k==0 else 0) for k,v in enumerate(arg+[arg[-1]]*4)]
    pc1=add(b,pc,delta)[0]
    plus,cy_p,ov_p=add(b,x,y)
    minus,cy_m,ov_m=add(b,x,[b.neg(v) for v in y],b.neg(0))
    logic=[list(map(fn,x,y)) for fn in (b.both,b.either,b.diff)]
    routes=[x,plus,minus,*logic,list(map(b.neg,x)),[0,*x[:3]],[*x[1:],0],arg,y,data,x,x,x,x]
    result=select(b,code[4:],routes)
    next_reg=[]
    write=b.either(b.both(b.neg(op[0]),b.neg(code[7])),b.either(op[8],op[10]))
    for i,old in enumerate(words):
        enable=b.both(b.equals(arg[2:],i),write)
        if i==0:enable=b.either(enable,b.either(op[9],op[11]))
        next_reg.extend(b.ite(enable,d,a) for d,a in zip(result,old))
    zn=0
    for i in (*range(1,9),11):zn=b.either(zn,op[i])
    cy=b.ite(op[1],cy_p,b.ite(op[2],cy_m,b.ite(op[7],x[3],b.ite(op[8],x[0],f[1]))))
    ov=b.ite(op[1],ov_p,b.ite(op[2],ov_m,f[3]))
    flags=[b.ite(zn,b.equals(result,0),f[0]),cy,b.ite(zn,result[3],f[2]),ov]
    mem=[b.ite(b.both(b.both(b.neg(rst),op[12]),b.equals(arg,i//4)),reg[i%4],v) for i,v in enumerate(ram)]
    return [b.ite(rst,0,x) for x in pc1+next_reg+flags],mem


def symbolic(w):
    b=Boolean()
    reset=b.var()
    opcode,arg,flags,pc,registers,ram=([b.var() for _ in range(n)] for n in (4,4,4,8,16,len(w.ram)))
    code=arg+opcode
    state=pc+[registers[i*4+j] for j in range(4) for i in range(4)]+flags
    nxt,mem=expected(b,code,reset,state,ram)
    w.prove(b,code,reset,state,ram,nxt,mem)
    n=len(b.nodes)
    b.ite.cache_clear()
    return 1<<b.variables,n


def vector(c,code,reset=0):
    def state():
        pc,r,flags,ram=c.state()
        return pc|(r<<8)|(flags<<24)|(ram<<28)
    old=state()
    if reset:
        c.pc=c.flags=0
        c.r=[0]*4
    else:c.step(code)
    return code|(reset<<8)|(old<<9)|(state()<<101)


def suite():
    r=random.Random(7613681)
    for name,image,k in cases():
        c=CPU()
        for _ in range(k):yield vector(c,image.ljust(256,b'\0')[c.pc])
    for op,d,s in product(range(1,9),range(4),range(4)):
        for a,b,f in product(range(16),range(16) if d!=s else range(1),range(8) if d!=s else range(16)):
            c=CPU()
            c.r=[5,10,1,14]
            c.r[d],c.r[s]=a,b if d!=s else a
            c.flags=f|((a^b)&8) if d!=s else f
            c.pc=r.randrange(256)
            yield vector(c,(op<<4)|(d<<2)|s)
    for code,flags,index in product(range(256),range(16),range(12)):
        c=CPU()
        c.pc=r.randrange(256)
        c.flags=flags
        c.r=[r.randrange(16) for _ in range(4)]
        c.ram=[r.randrange(16) for _ in range(16)]
        yield vector(c,code,int(index==0))


def transpose(rows):
    n=len(rows)
    arrays=[bytearray((n+7)//8) for _ in range(193)]
    for j in range(0,n,8):
        chunk=rows[j:j+8]
        for k in range(0,193,8):
            x=sum(((v>>k)&255)<<(8*i) for i,v in enumerate(chunk))
            for shift,mask in ((7,0x00aa00aa00aa00aa),(14,0x0000cccc0000cccc),(28,0x00000000f0f0f0f0)):
                q=(x^(x>>shift))&mask
                x=x^q^(q<<shift)
            for i in range(min(8,193-k)):arrays[k+i][j>>3]=(x>>(8*i))&255
    return [int.from_bytes(row,'little') for row in arrays]


def concrete(w):
    entries=iter(suite())
    total=0
    while rows:=list(islice(entries,16384)):
        packed=transpose(rows)
        args=Parallel(len(rows)),packed[:8],packed[8],packed[9:37],packed[37:101]
        result=packed[101:129],packed[129:]
        assert expected(*args)==result
        w.prove(*args,*result)
        total+=len(rows)
    return total


def header_match(net):
    with tempfile.TemporaryDirectory() as d,redirect_stdout(io.StringIO()):
        header=Path(d)/'id4.h'
        net.generate(header)
        return header.read_bytes()==Path('circuits/id4.h').read_bytes()


def verify():
    if not __debug__:raise RuntimeError('assertions disabled')
    net=Net()
    match=header_match(net)
    assert match
    w=Switches(net)
    count,nodes=symbolic(w)
    checked=concrete(w)
    assert count==1<<101 and checked==254137
    broken=Net()
    broken.fets=[m for m in broken.fets if not (m[1]==broken.group['wb'][0] and m[0]==-1)]
    assert len(broken.fets)<len(net.fets)
    damaged=Switches(broken)
    try:symbolic(damaged)
    except AssertionError as e:detected=e.args[0]==('floating',broken.group['wb'][0])
    else:detected=False
    assert detected,'open circuit'
    return dict(transistors=len(net.fets),cases=checked,symbolic=count,bdd_nodes=nodes,
                header_match=match,open_circuit_detected=detected)


if __name__=='__main__':print(json.dumps(verify()))
