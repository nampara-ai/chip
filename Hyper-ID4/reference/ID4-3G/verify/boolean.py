from collections import OrderedDict
from functools import cache
from itertools import chain

class Logic:
    def when(self,condition,yes,no=None):
        return [self.ite(condition,y,n) for y,n in zip(yes,no if no is not None else [0]*len(yes),strict=True)]
    def equals(self,bits,index):
        x=self.neg(0)
        for i,v in enumerate(bits):
            x=self.both(x,v if index>>i&1 else self.neg(v))
        return x


class Boolean(Logic):
    def __init__(self):
        self.nodes=[(float("inf"),i,i) for i in (0,1)]
        self.table={}
        self.variables=0
        self.ite=cache(self.branch)
    def node(self,i,a,b):
        if a==b:return a
        key=i,a,b
        index=self.table.setdefault(key,len(self.nodes))
        if index==len(self.nodes):self.nodes.append(key)
        return index
    def var(self):
        self.variables+=1
        return self.node(self.variables,0,1)
    def branch(self,x,y,z):
        if x==1 or y==z:return y
        if x==0:return z
        if y==1 and z==0:return x
        (i,a,b),(j,c,d),(h,e,f)=self.nodes[x],self.nodes[y],self.nodes[z]
        k=min(i,j,h)
        if i>k:a=b=x
        if j>k:c=d=y
        if h>k:e=f=z
        return self.node(k,self.ite(a,c,e),self.ite(b,d,f))
    def neg(self,x):return self.ite(x,0,1)
    def both(self,x,y):return self.ite(x,y,0)
    def either(self,x,y):return self.ite(x,1,y)
    def diff(self,x,y):return self.ite(x,self.neg(y),y)


def topology(nodes,edges):
    adjacent={q:[] for q in nodes}
    gates=set()
    for edge in edges:
        d,s,g,_=edge
        for q in d,s,g:adjacent[q].append(edge)
        gates.add(g)
    return adjacent,sorted(gates)


def propagate(b,graph,pins,held):
    adjacent,gates=graph
    known=dict.fromkeys(adjacent,(0,0))
    todo=OrderedDict()
    def feed(q,l,h):
        if not (l or h):return
        a,z=old=known[q]
        pair=b.either(a,l),b.either(z,h)
        if pair==old:return
        if b.both(*pair):raise ValueError(('contention',q))
        known[q]=pair
        todo[q]=None
    for q,v in pins.items():feed(q,b.neg(v),v)
    control={q:(b.neg(v),v) for q,v in held.items()}
    todo.update(dict.fromkeys(held))
    while todo:
        q,_=todo.popitem(last=False)
        for d,s,g,k in adjacent[q]:
            on=control.get(g,known[g])[k]
            if not on:continue
            a,z=known[d],known[s]
            if a==z:continue
            feed(d,b.both(on,z[0]),b.both(on,z[1]))
            feed(s,b.both(on,a[0]),b.both(on,a[1]))
    for q in gates:
        if b.either(*known[q])!=b.neg(0):raise ValueError(('undriven gate',q))
    return known


def settle(b,c,driven,held,want):
    def edges():
        for k,(d,g,s,body),*_ in c.fets:
            if k not in ('p','n') or body!=(c.lo if k=='n' else c.hi):
                raise ValueError(('switch',k,body))
            yield d,s,g,k=='n'
    known=propagate(b,topology(c.nodes,edges()),driven,held)
    for x,v in chain(held.items(),want.items()):
        if known[x]!=(b.neg(v),v):raise ValueError(('wrong signal',c.labels.get(x,x),list(known[x]),v))
