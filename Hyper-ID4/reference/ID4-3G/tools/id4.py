from collections import Counter, defaultdict
from pathlib import Path
from string import ascii_lowercase
from itertools import accumulate, chain, combinations, compress, count, permutations
import json
if __package__:
    from .order import directed
else:
    from order import directed

def pattern(unknown,active,pins,*,with_scatter=True):
    edges = set(map(tuple,active))
    fill = directed(unknown,edges,fill=True)
    n = len(fill)
    order = [*fill,*pins]
    ids = {node:i for i,node in enumerate(order)}
    if all((y,x) in edges for x,y in edges):
        adj = [set(map(ids.__getitem__,row)) for row in fill.values()]
    else:
        adj = [set() for _ in fill]
        for x,y in edges:
            if ids[x]<ids[y]<n:adj[ids[x]].add(ids[y])
        for row in adj:
            for i,j in combinations(sorted(row),2):adj[i].add(j)
    rows = list(map(sorted,adj))
    first = list(accumulate(map(len,rows),initial=0))
    slots = {}
    for i,row in enumerate(rows):
        for k,j in enumerate(row,first[i]):slots[i,j]=slots[j,i]=k
    base = order,ids,adj,first,list(chain.from_iterable(rows)),slots
    if not with_scatter:return base
    widths = chain.from_iterable(range(len(row)-1,-1,-1) for row in rows)
    return *base,list(accumulate(widths,initial=0))[:-1],[slots[pair] for row in rows for pair in combinations(row,2)]


def record(row):
    return '{'+','.join(map(str,row))+'}'


def cells(devices):
    rows,rules = list(devices),{}
    for width in (28,24,16,12,8,6,4,2):
        groups = defaultdict(list)
        for i in range(len(rows)-width+1):
            run = rows[i:i+width]
            if not all(type(row) is tuple for row in run):continue
            ports = {}
            body = tuple((m,*(ports.setdefault(x,len(ports)) for x in pins)) for m,*pins in run)
            groups[body].append((i,tuple(ports)))
        for body,hits in sorted(groups.items(),key=lambda item:-len(item[1])):
            if len(hits)<6:break
            picks = []
            for i,pins in hits:
                if picks and i<picks[-1][0]+width:continue
                if all(type(r) is tuple for r in rows[i:i+width]):picks.append((i,pins))
            if len(picks)<6:continue
            name = 'V7_C'+str(len(rules))
            vary = [len(set(col))>1 for col in zip(*(pins for _,pins in picks))]
            seq = chain(ascii_lowercase,('x'+str(i) for i in count()))
            args = [next(seq) if slot else str(pin) for slot,pin in zip(vary,picks[0][1])]
            def bind(pins):return ','.join(map(str,compress(pins,vary)))
            rhs = ','.join(record((m,*(args[j] for j in nodes))) for m,*nodes in body)
            rules[name] = f"#define {name}({bind(args)}) {rhs}"
            for i,pins in picks:
                rows[i:i+width] = [name+'('+bind(pins)+')']+[None]*(width-1)
    return rules,(record(r) if type(r) is tuple else r for r in rows if r)


def compile_layout(nodes,pins,devices,passive,initial,pads,probes=None,*,compact=True):
    pins,devices,passive = map(tuple,(pins,devices,passive))
    unknown = nodes-set(pins)
    groups = chain((m[1:4] for m in devices),(b[:2] for b in passive))
    edges = chain.from_iterable(permutations(unknown.intersection(g),2) for g in groups)
    order,ids,rows,head,col,slots = pattern(unknown,edges,pins,with_scatter=False)
    models = {}
    net = [(models.setdefault((p,w,l),len(models)),ids[d],ids[g],ids[s]) for p,d,g,s,w,l in devices]
    nz = len(col)
    branches = [(ids[a],ids[b],slots.get((ids[a],ids[b]),nz),g,f) for a,b,g,f in passive]
    names = ', CLK, CLKB, RESET, I0' if probes is None else ''
    index = 'int16_t' if max(len(order),nz,len(models))<=32767 else 'int'
    lines = [f'enum {{ NN={len(rows)}, NC={len(order)}, NF={len(net)}, NZ={nz}, ND={len(models)}, NR={len(branches)}, GND=NN, VDD{names} }};']
    def array(kind,name,items,width=14,tail=""):
        values = list(map(str,items)) or ['0']
        lines.append(f'static const {kind} {name}[]{tail}={{')
        lines.extend(','.join(values[i:i+width])+',' for i in range(0,len(values),width))
        lines.append('};')
    def records(kind,name,items):
        array(kind,name,map(record,items),1)
    symbolic = compact and probes is None and not branches and index=='int16_t'
    if symbolic:
        lines.append('#define V7_SYMBOLIC 1')
        if nz and max(map(len,rows))<=32:
            masks = {sum(1<<(slots[col[j],col[t]]-head[col[j]]) for t in range(j+1,b))
                     for a,b in zip(head,head[1:]) for j in range(a,b)}
            if max(Counter(map(int.bit_count,masks)).values())<=256:
                lines.append(f'#define V7_PATHS {len(masks)}')
    else:
        array(index,'head',head)
        array(index,'col',col)
    binary = compact and all(type(v) is int and v in (0,1) for v in initial.values())
    values = [initial.get(node,0) for node in order]
    if symbolic and binary:
        words = (sum(x<<j for j,x in enumerate(values[i:i+64])) for i in range(0,len(values),64))
        array('uint64_t','initial',map(lambda w:f'0x{w:x}ULL',words),4)
        lines.append('#define V7_INITIAL(i) ((initial[(i)/64]>>((i)%64))&1)')
    else:array('uint8_t' if binary else 'double','initial',values)
    fixed = symbolic and all(x.isascii() and len(x)<8 for x in order)
    array('char' if fixed else 'char *const','labels',map(json.dumps,order),tail='[8]' if fixed else '')
    records('Geometry','geometry',models)
    if compact:
        lines.append('#define V7_COMPACT_LAYOUT 1')
        fields = f'{index} w,d,g,s'
        free = {m for m,d,g,s in net if s not in (len(rows),len(rows)+1)}
        bank = min(free,default=0)
        if symbolic and len(order)<=1024 and len(models)<=512 and max(free,default=0)<bank+3:
            fields = 'unsigned w:2,d:10,g:10,s:10'
            lines.append(f'#define V7_BANK {bank}')
            net = [(m-bank,d,g,s) if bank<=m<bank+3 else (3,d,g,m*2+s-len(rows)) for m,d,g,s in net]
        rules,rows_text = cells(net) if probes is None else ({},map(record,net))
        lines.extend(rules.values())
        array(f'struct {{ {fields}; }}','net',rows_text,1)
        lines.extend('#undef '+name for name in rules)
    else:
        def legacy(p,m,d,g,s):
            return p,m,d,g,s,slots.get((d,g),nz),slots.get((d,s),nz),slots.get((g,s),nz)
        records('Device','net',(legacy(f[0],*row) for f,row in zip(devices,net,strict=True)))
    records('Branch','branches',branches)
    if probes is None:
        for name,group in pads.items():
            array('int','pin_'+name,map(ids.__getitem__,group))
    else:
        clock,outputs,pairs = probes
        lines.append(f'enum {{ CLOCK_PIN={ids.get(clock,0)}, NP={len(outputs)}, NX={len(pairs)} }};')
        array('int','probe',map(ids.__getitem__,outputs))
        array('int','exclusive',(ids[pads[key][0]] for pair in pairs for key in pair))
    return '\n'.join(lines)+'\n',ids,rows


class Net:
    def __init__(self):
        self.pins=['VSS','VDD','CLK','CLKB','RESET']+[f'INSTR{i}' for i in range(8)]
        self.nodes,self.fets,self.keep=set(self.pins),[],{}
        self.inverse={'VSS':'VDD','VDD':'VSS','CLK':'CLKB','CLKB':'CLK'}
        self.unit='CONTROL'
        self.group,self.en={},{}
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
        self.tg(a,y:=self.node(),self.bar(s))
        self.tg(b,y,s)
        return y

    def xor(self,x,y):
        return self.mux(x,y,self.bar(y))

    def decode(self,addr,w=1):
        if len(addr)>2:
            lo,hi=self.decode(addr[:2],2),self.decode(addr[2:],2)
            return [self.both(a,b,w=w) for b in hi for a in lo]
        return [self.both(*[x if (i>>j)&1 else self.bar(x,3) for j,x in enumerate(addr)],w=w) for i in range(1<<len(addr))]

    def select(self,addr,xs,w=1):
        y=self.node()
        for e,x in zip(addr,xs,strict=True):self.tg(x,y,e)
        return self.buf(y,w)

    def ff(self,q,d,en=None,w=1):
        if en:d=self.mux(en,q,d)
        self.tg(d,x:=self.node(),'CLKB')
        u=self.inv(x)
        self.tg(self.inv(u),x,'CLK')
        self.tg(u,y:=self.node(),'CLK')
        self.inv(y,q,w)
        self.tg(self.inv(q),y,'CLKB')
        self.keep[q],self.keep[y]=0,1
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
        def invert(xs):return [self.inv(x,w=6) for x in xs]
        bl=invert(blb:=invert(r0))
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
                self.keep[q],self.keep[u]=0,1
        self.group['ram']=sum(rows,[])
        return [self.select(sel,col,2) for col in zip(*rows)]

    def build(self):
        g,_,_,_,rst,*instr=self.pins
        run=self.bar(rst,4)
        addr,op=instr[:4],self.decode(instr[4:],3)
        pc=self.bus('PC',8)
        r=[self.bus('R%d_'%i,4) for i in range(4)]
        flags=self.bus('F',4)
        self.group.update(instr=instr,pc=pc,r=sum(r,[]),flags=flags)
        math=self.either(op[1],op[2],w=3)
        shift=self.either(op[7],op[8],w=2)
        zn=self.either(math,shift,self.either(*op[3:7]),op[11],w=2)
        load=self.either(op[9],op[11],op[12])
        wr=self.either(zn,op[9],op[10],w=3)
        branch=self.either(op[15],self.both(op[13],flags[0]),self.both(op[14],flags[1]),w=2)
        self.unit='PC'
        delta=[self.either(self.bar(branch),addr[0])]+[self.both(branch,x) for x in addr[1:]]
        target=self.add(pc,delta+[delta[3]]*4,g)[0]
        for q,d in zip(pc,target):self.ff(q,self.both(run,d))
        self.unit='REGFILE'
        ra=self.decode([self.both(self.bar(load),x) for x in addr[2:]],3)
        rb=self.decode(addr[:2],3)
        a,b=([self.select(port,col,2) for col in zip(*r)] for port in (ra,rb))
        self.group.update(a=a,b=b)
        self.unit='SRAM'
        mem=self.memory(addr,self.both(run,op[12]),r[0])
        self.unit='ALU'
        sub=op[2]
        sums,carry,prev=self.add(a,[self.buf(self.xor(sub,x)) for x in b],sub)
        overflow=self.xor(carry,prev)
        cy=self.mux(shift,carry,self.mux(op[7],a[0],a[3]))
        sel=[math,*op[3:12],self.bar(wr)]
        wb=[]
        for x,y,t,l,h,k,m in zip(a,b,sums,[g,*a[:3]],[*a[1:],g],addr,mem,strict=True):
            choices=[t,self.both(x,y),self.either(x,y),self.xor(x,y),self.bar(x),l,h,k,y,m,g]
            wb.append(self.both(run,self.select(sel,choices),w=3))
        self.group['wb']=wb
        self.unit='REGFILE'
        for e,row in zip(ra,r):
            enable=self.either(rst,self.both(wr,e),w=2)
            for q,d in zip(row,wb):self.ff(q,d,enable,w=2)
        self.unit='FLAGS'
        for q,d,e in zip(flags,(self.gate(*wb,k=-1),cy,wb[3],overflow),(zn,self.either(math,shift),zn,math)):
            self.ff(q,self.both(run,d),self.either(rst,e))
        self.group['din']=[self.en[x] for x in pc+self.group['r']+flags]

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

    def layout(self):
        devices = [(p,d,g,s,w,1) for p,d,g,s,w,_ in self.fets]
        return compile_layout(self.nodes,self.pins,devices,[],self.initial(),self.group)

    def generate(self,path='circuits/id4.h'):
        header,_,rows = self.layout()
        Path(path).write_bytes(header.encode())
        print(len(rows),len(self.fets),sum(map(len,rows)),sum(len(row)**2 for row in rows),
              Counter(device[-1] for device in self.fets))


if __name__=='__main__':Net().generate()
