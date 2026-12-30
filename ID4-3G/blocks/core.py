import re

def bits(x):
    return [x] if isinstance(x,str) else list(x)

class Circuit:
    hi='VPWR'
    lo='VGND'
    kind='block'
    def __init__(self,name):
        if not re.fullmatch('[a-z][a-z0-9_]*',name):raise ValueError(name)
        self.name=name
        self.inputs=[self.lo,self.hi]
        self.outputs=[]
        self.ports={}
        self.pads={}
        self.nodes=set(self.inputs)
        self.fets=[]
        self.res=[]
        self.capacitors=[]
        self.diodes=[]
        self.probes={}
        self.samples=[]
        self.state={}
        self.idx=0
        self.exclusive=[]
        self.clocks={}
    def node(self):
        self.idx+=1
        x=f'x{self.idx}'
        self.nodes.add(x)
        return x
    def bus(self,n=4):
        return [self.node() for _ in range(n)]
    def input(self,name,width=None):
        if name in self.ports:raise ValueError(name)
        group=self.bus(1 if width is None else width)
        if not group or len(group)+len(self.inputs)>98:raise ValueError(width)
        self.ports[name]=group
        self.state[name]=0
        self.inputs.extend(group)
        return group[0] if width is None else group
    def output(self,name,value,load=2.):
        group=bits(value)
        if name in self.pads or not group or len(group)+len(self.outputs)>96:raise ValueError(name)
        self.pads[name]=group
        for x in group:
            self.outputs.append(x)
            if load and x!=self.lo:self.cap(x,self.lo,load)
        return value
    def test(self,drive,observe,ps=8000):
        if ps<100 or set(drive)-self.ports.keys() or set(observe)-self.pads.keys():raise ValueError((drive,observe,ps))
        for name,v in drive.items():
            if not 0<=v<1<<len(self.ports[name]):raise ValueError((name,v))
        self.state.update(drive)
        pattern=[(self.state[k]>>i)&1 for k,g in self.ports.items() for i in range(len(g))]
        self.samples.append((ps,pattern,dict(observe)))
        return self
    def fet(self,kind,d,g,s,w,l):
        if any(x not in self.nodes for x in (d,g,s)) or w<=0 or l<=0:raise ValueError((kind,d,g,s))
        b=self.hi if kind=='p' else self.lo
        diff=(.26*w,.26*w,2*(.26+w),2*(.26+w))
        self.fets.append((kind,(d,g,s,b),w,l,diff,f'M{len(self.fets)}'))
        return d
    def n(self,d,g,s,w=.65,l=.15):
        return self.fet('n',d,g,s,w,l)
    def p(self,d,g,s,w=1.,l=.15):
        return self.fet('p',d,g,s,w,l)
    def cap(self,a,b,fF):
        if not (a in self.nodes and b in self.nodes and a!=b and fF>0):raise ValueError((a,b,fF))
        self.capacitors.append((a,b,fF))
    def resistor(self,a,b,ohms):
        if not (a in self.nodes and b in self.nodes and a!=b and ohms>0):raise ValueError((a,b,ohms))
        self.res.append((a,b,ohms))
    def inv(self,a,out=None):
        y=out or self.node()
        self.p(y,a,self.hi)
        self.n(y,a,self.lo)
        return y
    def buf(self,a,out=None):
        return self.inv(self.inv(a),out)
    def tg(self,a,b,en):
        self.n(a,en,b)
        self.p(a,self.inv(en),b)
        return b
    def tri(self,a,enable,out=None):
        y=out or self.node()
        self.tg(self.buf(a),y,enable)
        return y
    def nand(self,*args,out=None):
        if not args:raise ValueError()
        y=out or self.node()
        t=y
        for i,g in enumerate(args):
            s=self.lo if i+1==len(args) else self.node()
            self.p(y,g,self.hi)
            self.n(t,g,s,.65*len(args))
            t=s
        return y
    def nor(self,*args,out=None):
        if not args:raise ValueError()
        y=out or self.node()
        t=y
        for i,g in enumerate(args):
            s=self.hi if i+1==len(args) else self.node()
            self.n(y,g,self.lo)
            self.p(t,g,s,1.*len(args))
            t=s
        return y
    def and_(self,*x):return self.inv(self.nand(*x))
    def or_(self,*x):return self.inv(self.nor(*x))
    def aoi(self,a,b,c):
        y,u,v=self.bus(3)
        self.n(y,a,u,1.3);self.n(u,b,self.lo,1.3);self.n(y,c,self.lo)
        self.p(v,c,self.hi,2.);self.p(y,a,v,2.);self.p(y,b,v,2.)
        return y
    def oai(self,a,b,c):
        y,u,v=self.bus(3)
        self.p(y,a,u,2.);self.p(u,b,self.hi,2.);self.p(y,c,self.hi)
        self.n(v,c,self.lo,1.3);self.n(y,a,v,1.3);self.n(y,b,v,1.3)
        return y
    def mux(self,sel,a,b):
        return self.nand(self.nand(a,self.inv(sel)),self.nand(b,sel))
    def xor(self,a,b):
        t=self.nand(a,b)
        return self.nand(self.nand(a,t),self.nand(b,t))
    def xnor(self,a,b):return self.inv(self.xor(a,b))
    def sr(self,s,r,out=None):
        q=out or self.node()
        qb=self.node()
        self.nor(qb,r,out=q)
        self.nor(q,s,out=qb)
        return q,qb
    def latch(self,d,en,out=None):
        y=out or self.node()
        x=self.node()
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
