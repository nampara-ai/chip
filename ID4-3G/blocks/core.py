import re
from math import inf

def _pins(c,names,*width):
    if width:return [c.input(name,*width) for name in names.split()]
    return [c.input(k,int(w)) if w else c.input(k) for k,_,w in (n.partition(':') for n in names.split())]

def _outputs(c,names,values):
    for name,value in zip(names.split(),values,strict=True):c.output(name,value)

def _bench(factory,name,spec,build,outputs,*args):
    c=factory(name)
    result=build(c,*_pins(c,spec),*args)
    _outputs(c,outputs,result if ' ' in outputs else [result])
    return c

def _fields(names,values):
    return dict(zip(names,values,strict=True)) if isinstance(values,tuple) else values

def _vectors(c,rows,reference,*duration):
    for row in rows:
        c.test(_fields(c.ports,row),_fields(c.pads,reference(*row)),*duration)
    return c

def _rise(c,drive,expected,ps=4500,before=None):
    pins=_fields((p for p in c.ports if p!='clk'),drive)
    c.test(dict(pins,clk=0),_fields(c.pads,before or {}),ps)
    c.test(dict(clk=1),_fields(c.pads,expected),ps)

def bits(x):
    return [x] if isinstance(x,str) else list(x)

class Circuit:
    hi='VPWR'
    lo='VGND'
    kind='block'
    _limit=96
    def __init__(self,name):
        if not re.fullmatch('[a-z][a-z0-9_]*',name):raise ValueError(name)
        self.name=name
        self.inputs,self.outputs=[self.lo,self.hi],[]
        self.ports,self.pads={},{}
        self.nodes=set(self.inputs)
        self.fets=[]
        self.res,self.capacitors,self.diodes=[],[],[]
        self.probes={}
        self.samples,self.state=[],{}
        self.idx=0
        self.exclusive,self.clocks=[],{}
    def node(self):
        self.idx+=1
        x=f'x{self.idx}'
        self.nodes.add(x)
        return x
    def bus(self,n=4):
        return [self.node() for _ in range(n)]
    def input(self,name,width=None):
        n=1 if width is None else width
        if (name in self.ports or self.samples or type(n) is not int
                or n<1 or n+len(self.inputs)-2>self._limit):
            raise ValueError((name,width))
        group=self.bus(n)
        self.ports[name]=group
        self.state[name]=0
        self.inputs.extend(group)
        return group[0] if width is None else group
    def output(self,name,value,load=2.):
        group=bits(value)
        if (name in self.pads or not group or len(group)+len(self.outputs)>self._limit
                or not self.nodes.issuperset(group) or not 0<=load<inf):
            raise ValueError((name,value,load))
        self.pads[name]=group
        self.outputs.extend(group)
        if load:
            for x in group:
                if x!=self.lo:self.cap(x,self.lo,load)
        return value
    def _words(self,drive):
        for name,v in drive.items():
            if name not in self.ports or not isinstance(v,int) or not 0<=v<1<<len(self.ports[name]):
                raise ValueError((name,v))
        return drive
    def test(self,drive,observe,ps=8000):
        if not 100<=ps<inf or set(observe)-self.pads.keys():raise ValueError((drive,observe,ps))
        self.state.update(self._words(drive))
        pattern=[(self.state[k]>>i)&1 for k,g in self.ports.items() for i in range(len(g))]
        self.samples.append((ps,pattern,dict(observe)))
        return self
    def fet(self,kind,d,g,s,w,l):
        if kind not in ('n','p') or not self.nodes.issuperset((d,g,s)) or not (0<w<inf and 0<l<inf):
            raise ValueError((kind,d,g,s))
        b=self.hi if kind=='p' else self.lo
        diff=(.26*w,)*2+(2*(.26+w),)*2
        self.fets.append((kind,(d,g,s,b),w,l,diff,f'M{len(self.fets)}'))
        return d
    def n(self,d,g,s,w=.65,l=.15):
        return self.fet('n',d,g,s,w,l)
    def p(self,d,g,s,w=1.,l=.15):
        return self.fet('p',d,g,s,w,l)
    def _passive(self,parts,a,b,value):
        if a==b or not self.nodes.issuperset((a,b)) or not 0<value<inf:raise ValueError((a,b,value))
        parts.append((a,b,value))
    def cap(self,a,b,fF):
        self._passive(self.capacitors,a,b,fF)
    def resistor(self,a,b,ohms):
        self._passive(self.res,a,b,ohms)
    def inv(self,a,out=None):
        y=out or self.node()
        self.p(y,a,self.hi)
        return self.n(y,a,self.lo)
    def buf(self,a,out=None):
        return self.inv(self.inv(a),out)
    def tg(self,a,b,en):
        self.n(a,en,b)
        self.p(a,self.inv(en),b)
        return b
    def tri(self,a,enable,out=None):
        y=out or self.node()
        return self.tg(self.buf(a),y,enable)
    def _stack(self,gates,out,series,parallel,rail,supply,width):
        if not gates:raise ValueError()
        drain=y=out or self.node()
        for i,gate in enumerate(gates):
            source=rail if i+1==len(gates) else self.node()
            parallel(y,gate,supply)
            series(drain,gate,source,width*len(gates))
            drain=source
        return y
    def nand(self,*args,out=None):
        return self._stack(args,out,self.n,self.p,self.lo,self.hi,.65)
    def nor(self,*args,out=None):
        return self._stack(args,out,self.p,self.n,self.hi,self.lo,1.)
    def and_(self,*x):return self.inv(self.nand(*x))
    def or_(self,*x):return self.inv(self.nor(*x))
    def _compound(self,a,b,c,series,parallel,rail,supply,w,s):
        y,u,v=self.bus(3)
        series(y,a,u,w)
        series(u,b,rail,w)
        series(y,c,rail)
        parallel(v,c,supply,s)
        for x in a,b:parallel(y,x,v,s)
        return y
    def aoi(self,a,b,c):
        return self._compound(a,b,c,self.n,self.p,self.lo,self.hi,1.3,2.)
    def oai(self,a,b,c):
        return self._compound(a,b,c,self.p,self.n,self.hi,self.lo,2.,1.3)
    def mux(self,sel,a,b):
        return self.nand(self.nand(a,self.inv(sel)),self.nand(b,sel))
    def xor(self,a,b):
        t=self.nand(a,b)
        return self.nand(self.nand(a,t),self.nand(b,t))
    def xnor(self,a,b):return self.inv(self.xor(a,b))
    def sr(self,s,r,out=None):
        q,qb=out or self.node(),self.node()
        self.nor(qb,r,out=q)
        self.nor(q,s,out=qb)
        return q,qb
    def latch(self,d,en,out=None):
        y,x=out or self.node(),self.node()
        self.tg(d,x,en)
        self.buf(x,y)
        self.tg(y,x,self.inv(en))
        return y
    def phases(self,clk):
        if clk not in self.clocks:
            lag=self.buf(self.buf(clk))
            self.clocks[clk]=(self.nor(clk,lag),self.and_(clk,lag))
        return self.clocks[clk]
    def dff(self,d,clk,out=None):
        a,b=self.phases(clk)
        return self.latch(self.latch(d,a),b,out)
