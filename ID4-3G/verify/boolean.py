from collections import deque
from functools import lru_cache
from itertools import chain

class Boolean:
    def __init__(self):
        self.nodes=[(1000,0,0),(1000,1,1)]
        self.table={}
        self.variables=0
        self.ite=lru_cache(None)(self.branch)
    def node(self,i,a,b):
        if a==b:return a
        key=i,a,b
        if key not in self.table:
            self.table[key]=len(self.nodes)
            self.nodes.append(key)
        return self.table[key]
    def var(self):
        self.variables+=1
        return self.node(self.variables,0,1)
    def branch(self,x,y,z):
        if x==1 or y==z:return y
        if x==0:return z
        if y==1 and z==0:return x
        n=self.nodes
        k=min(n[x][0],n[y][0],n[z][0])
        a,b,c=((n[i][1],n[i][2]) if n[i][0]==k else (i,i) for i in (x,y,z))
        return self.node(k,self.ite(a[0],b[0],c[0]),self.ite(a[1],b[1],c[1]))
    def neg(self,x):return self.ite(x,0,1)
    def both(self,x,y):return self.ite(x,y,0)
    def either(self,x,y):return self.ite(x,1,y)
    def diff(self,x,y):return self.ite(x,self.neg(y),y)
    def equals(self,bits,index):
        x=1
        for i,v in enumerate(bits):
            x=self.both(x,v if index>>i&1 else self.neg(v))
        return x

def settle(b,c,driven,held,want):
    known={x:[0,0] for x in c.nodes}
    adjacent={x:[] for x in c.nodes}
    gates=set()
    for k,(d,g,s,body),*rest in c.fets:
        assert k in ('p','n') and body==(c.lo if k=='n' else c.hi)
        edge=(d,s,g,int(k=='n'))
        for x in (d,s,g):adjacent[x].append(edge)
        gates.add(g)
    todo=deque()
    dirty=set()
    def send(x,lo,hi):
        old=known[x]
        a=b.either(old[0],lo)
        z=b.either(old[1],hi)
        if a==old[0] and z==old[1]:return
        if b.both(a,z):raise ValueError(('contention',x))
        known[x]=[a,z]
        if x not in dirty:todo.append(x);dirty.add(x)
    for x,v in driven.items():send(x,b.neg(v),v)
    controls={x:[b.neg(v),v] for x,v in held.items()}
    for x in held:todo.append(x);dirty.add(x)
    while todo:
        x=todo.popleft()
        dirty.remove(x)
        for d,s,g,k in adjacent[x]:
            on=controls.get(g,known[g])[k]
            if on==0:continue
            u,v=known[d],known[s]
            if u==v:continue
            send(d,b.both(on,v[0]),b.both(on,v[1]))
            send(s,b.both(on,u[0]),b.both(on,u[1]))
    for g in gates:
        if b.either(*known[g])!=1:raise ValueError(('undriven gate',g))
    for x,v in chain(held.items(),want.items()):
        if known[x]!=[b.neg(v),v]:raise ValueError(('wrong signal',c.labels.get(x,x),known[x],v))
