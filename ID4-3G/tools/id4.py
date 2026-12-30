from collections import Counter
from pathlib import Path
from itertools import combinations
import json
if __package__:
    from .order import directed
else:
    from order import directed

def pattern(unknown,active,pins,*,with_scatter=True):
    order=directed(unknown,active)
    n=len(order)
    order+=pins
    ids={x:i for i,x in enumerate(order)}
    adj=[set() for _ in range(n)]
    for x,y in active:
        if ids[x]<ids[y]:adj[ids[x]].add(ids[y])
    for row in adj:
        for i,j in combinations(sorted(row),2):adj[i].add(j)
    col=[]
    first=[0]
    slots={}
    for i,row in enumerate(adj):
        for j in sorted(row):
            slots[i,j]=slots[j,i]=len(col)
            col.append(j)
        first.append(len(col))
    if not with_scatter:return order,ids,adj,first,col,slots
    scatter=[]
    start=[]
    for row in adj:
        for j in sorted(row):
            start.append(len(scatter))
            scatter.extend(slots[j,k] for k in sorted(row) if k>j)
    return order,ids,adj,first,col,slots,start,scatter

class Net:
    def __init__(self):
        self.pins=['VSS','VDD','CLK','CLKB','RESET']+[f'INSTR{i}' for i in range(8)]
        self.nodes=set(self.pins)
        self.fets=[]
        self.keep={}
        self.inverse={'VSS':'VDD','VDD':'VSS','CLK':'CLKB','CLKB':'CLK'}
        self.unit='CONTROL'
        self.group={}
        self.en={}
        self.build()

    def node(self,name=None):
        name=name or 'n'+str(len(self.nodes))
        assert name not in self.nodes,name
        self.nodes.add(name)
        return name

    def bus(self,name,n):
        return [self.node(name+str(i)) for i in range(n)]

    def m(self,p,d,g,s,w=1):
        assert {d,g,s}<=self.nodes and d!=s
        self.fets.append((p,d,g,s,w,self.unit))

    def inv(self,x,y=None,w=1):
        y=y or self.node()
        self.m(1,y,x,'VSS',w)
        self.m(-1,y,x,'VDD',w)
        return y

    def bar(self,x,w=1):
        if x not in self.inverse:self.inverse[x]=self.inv(x,w=w)
        return self.inverse[x]

    def buf(self,x,w=1):
        return self.inv(self.inv(x,w=max(1,w//2)),w=w)

    def gate(self,*xs,w=1,k=1):
        y=a=self.node()
        for i,x in enumerate(xs):
            b=self.node() if i+1<len(xs) else ('VSS' if k==1 else 'VDD')
            self.m(k,a,x,b,w)
            self.m(-k,y,x,'VDD' if k==1 else 'VSS',w)
            a=b
        return y

    def both(self,*xs,w=1):
        return self.inv(self.gate(*xs),w=w)

    def either(self,*xs,w=1):
        return self.inv(self.gate(*xs,k=-1),w=w)

    def tg(self,x,y,e,w=1):
        self.m(1,y,e,x,w)
        self.m(-1,y,self.bar(e),x,w)

    def mux(self,s,a,b):
        y=self.node()
        self.tg(a,y,self.bar(s))
        self.tg(b,y,s)
        return y

    def xor(self,x,y):
        return self.mux(x,y,self.bar(y))

    def decode(self,addr,w=1):
        if len(addr)>2:
            lo=self.decode(addr[:2],2)
            hi=self.decode(addr[2:],2)
            return [self.both(a,b,w=w) for b in hi for a in lo]
        return [self.both(*[x if (i>>j)&1 else self.bar(x,3) for j,x in enumerate(addr)],w=w) for i in range(1<<len(addr))]

    def select(self,addr,xs,w=1):
        y=self.node()
        for e,x in zip(addr,xs,strict=True):self.tg(x,y,e)
        return self.buf(y,w)

    def ff(self,q,d,en=None,w=1):
        if en:d=self.mux(en,q,d)
        x=self.node()
        self.tg(d,x,'CLKB')
        u=self.inv(x)
        self.tg(self.inv(u),x,'CLK')
        y=self.node()
        self.tg(u,y,'CLK')
        self.inv(y,q,w)
        self.tg(self.inv(q),y,'CLKB')
        self.keep[q]=0
        self.keep[y]=1
        self.en[q]=d

    def add(self,a,b,carry):
        out=[]
        for i,(x,y) in enumerate(zip(a,b,strict=True)):
            p=self.buf(self.xor(x,y))
            out.append(self.xor(p,carry))
            prev=carry
            if len(a)==4 or i+1<len(a):
                carry=self.buf(self.mux(p,x,carry))
        return out,carry,prev

    def memory(self,addr,write,r0):
        sel=self.decode(addr,4)
        rows=[]
        blb=[self.inv(x,w=6) for x in r0]
        bl=[self.inv(x,w=6) for x in blb]
        strobe=self.both(write,'CLKB',w=5)
        for i,e in enumerate(sel):
            wl=self.both(strobe,e,w=4)
            row=self.bus('RAM%d_'%i,4)
            rows.append(row)
            for j,q in enumerate(row):
                u=self.inv(q)
                self.inv(u,q)
                self.m(1,q,wl,bl[j],2)
                self.m(1,u,wl,blb[j],2)
                self.keep[q]=0
                self.keep[u]=1
        self.group['ram']=sum(rows,[])
        return [self.select(sel,col,2) for col in zip(*rows)]

    def build(self):
        g='VSS'
        rst='RESET'
        run=self.bar(rst,4)
        instr=self.pins[5:]
        addr=instr[:4]
        op=self.decode(instr[4:],3)
        pc=self.bus('PC',8)
        r=[self.bus('R%d_'%i,4) for i in range(4)]
        z,c,n,o=self.bus('F',4)
        self.group.update(instr=instr,pc=pc,r=sum(r,[]),flags=[z,c,n,o])
        math=self.either(op[1],op[2],w=3)
        shift=self.either(op[7],op[8],w=2)
        logic=self.either(*op[3:7])
        zn=self.either(math,shift,logic,op[11],w=2)
        load=self.either(op[9],op[11],op[12])
        wr=self.either(zn,op[9],op[10],w=3)
        branch=self.either(op[15],self.both(op[13],z),self.both(op[14],c),w=2)
        self.unit='PC'
        delta=[self.either(self.bar(branch),addr[0])]+[self.both(branch,x) for x in addr[1:]]
        target=self.add(pc,delta+[delta[3]]*4,g)[0]
        for q,d in zip(pc,target):self.ff(q,self.both(run,d))
        self.unit='REGFILE'
        ra=self.decode([self.both(self.bar(load),x) for x in addr[2:]],3)
        rb=self.decode(addr[:2],3)
        a=[self.select(ra,col,2) for col in zip(*r)]
        b=[self.select(rb,col,2) for col in zip(*r)]
        self.group.update(a=a,b=b)
        self.unit='SRAM'
        mem=self.memory(addr,self.both(run,op[12]),r[0])
        self.unit='ALU'
        sub=op[2]
        sums,carry,prev=self.add(a,[self.buf(self.xor(sub,x)) for x in b],sub)
        overflow=self.xor(carry,prev)
        cy=self.mux(shift,carry,self.mux(op[7],a[0],a[3]))
        sel=[math,op[3],op[4],op[5],op[6],op[7],op[8],op[9],op[10],op[11],self.bar(wr)]
        wb=[]
        for i,(x,y) in enumerate(zip(a,b)):
            choices=[sums[i],self.both(x,y),self.either(x,y),self.xor(x,y),self.bar(x),a[i-1] if i else g,a[i+1] if i<3 else g,addr[i],y,mem[i],g]
            wb.append(self.both(run,self.select(sel,choices),w=3))
        self.group['wb']=wb
        self.unit='REGFILE'
        for e,row in zip(ra,r):
            enable=self.either(rst,self.both(wr,e),w=2)
            for q,d in zip(row,wb):self.ff(q,d,enable,w=2)
        self.unit='FLAGS'
        for q,d,e in zip((z,c,n,o),(self.gate(*wb,k=-1),cy,wb[3],overflow),(zn,self.either(math,shift),zn,math)):
            self.ff(q,self.both(run,d),self.either(rst,e))
        self.group['din']=[self.en[x] for x in pc+sum(r,[])+[z,c,n,o]]

    def initial(self):
        volt={p:int(p in ('VDD','CLKB','RESET')) for p in self.pins}
        volt.update(self.keep)
        while True:
            t=volt.copy()
            for p,d,g,s,_,_ in self.fets:
                if volt.get(g)!=int(p>0):continue
                if s in volt:t[d]=volt[s]
                if d in volt:t[s]=volt[d]
            if t==volt:break
            volt=t
        for x in self.nodes:volt.setdefault(x,0)
        for p,d,g,s,_,_ in self.fets:
            if volt[g]==int(p>0):assert volt[d]==volt[s],(d,g,s)
        assert all(volt[k]==v for k,v in self.keep.items())
        return volt

    def generate(self):
        unknown=self.nodes-set(self.pins)
        active=set()
        for p,d,g,s,w,u in self.fets:
            for x,y in combinations((d,g,s),2):
                if x in unknown and y in unknown:
                    active.update(((x,y),(y,x)))
        order,ids,adj,first,col,slots=pattern(unknown,active,self.pins,with_scatter=False)
        n=len(unknown)
        volt=self.initial()
        nf=len(self.fets)
        geometry=dict.fromkeys((p,w,1) for p,_,_,_,w,_ in self.fets)
        models={key:i for i,key in enumerate(geometry)}
        output=[]
        def emit(line):output.append(line)
        emit('enum { NN=%d, NC=%d, NF=%d, NZ=%d, ND=%d, NR=0, GND=NN, VDD, CLK, CLKB, RESET, I0 };'%(n,len(order),nf,len(col),len(models)))
        def arr(t,s,v):
            emit('static const %s %s[]={'%(t,s))
            for i in range(0,len(v),14):emit(','.join(str(x) for x in v[i:i+14])+',')
            emit('};')
        arr('int','head',first)
        arr('int','col',col)
        arr('double','initial',[volt[x] for x in order])
        arr('char *const','labels',[json.dumps(x) for x in order])
        for k,bus in self.group.items():arr('int','pin_'+k,[ids[x] for x in bus])
        arr('Geometry','geometry',['{%d,%d,%d}'%key for key in models])
        arr('Branch','branches',['{0}'])
        emit('static const Device net[NF]={')
        for p,d,g,s,w,_ in self.fets:
            i,j,k=ids[d],ids[g],ids[s]
            emit('{%d,%d,%d,%d,%d,%d,%d,%d},'%(p,models[p,w,1],i,j,k,slots.get((i,j),len(col)),slots.get((i,k),len(col)),slots.get((j,k),len(col))))
        emit('};')
        Path('circuits/id4.h').write_text('\n'.join(output)+'\n')
        print(n,nf,len(col),sum(len(a)**2 for a in adj),Counter(x[-1] for x in self.fets))

if __name__=='__main__':Net().generate()
