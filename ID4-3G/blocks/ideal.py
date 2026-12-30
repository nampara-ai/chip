from collections import defaultdict
from itertools import product
import json

from blocks.core import Circuit
from blocks.logic import gates
from blocks.arithmetic import ripple_adder


class Inconsistent(ValueError):
    pass


def _search(clauses,known):
    watch=defaultdict(list)
    pending=list(known)
    for row in clauses:
        if not row:return None
        if len(row)==1:pending.extend(row)
        for k in row:watch[-k].append(row)
    stack=[(set(),pending)]
    while stack:
        state,queue=stack.pop()
        while queue:
            value=queue.pop()
            if value in state:continue
            if -value in state:break
            state.add(value)
            for row in watch[value]:
                if any(lit in state for lit in row):continue
                unresolved=[lit for lit in row if -lit not in state]
                if not unresolved:break
                if len(unresolved)==1:queue.append(unresolved[0])
            else:
                continue
            break
        else:
            for row in clauses:
                if any(lit in state for lit in row):continue
                pick=next((x for x in row if -x not in state),None)
                if pick is not None:
                    stack.append((state.copy(),[-pick]))
                    stack.append((state,[pick]))
                break
            else:
                return state
    return None


class Solver:
    def __init__(self,circuit):
        self.c=circuit
        if circuit.res or circuit.diodes:raise ValueError('non-switch element')
        self.index={x:i for i,x in enumerate(sorted(circuit.nodes),1)}
        self.clauses=[(self.index[circuit.hi],),(-self.index[circuit.lo],)]
        for kind,(d,g,s,body),*rest in circuit.fets:
            if kind not in ('p','n') or body!=(circuit.lo if kind=='n' else circuit.hi):
                raise ValueError((kind,body))
            a,b=self.index[d],self.index[s]
            off=self.index[g]*(-1 if kind=='n' else 1)
            if a!=b:
                for row in ((off,-a,b),(off,a,-b)):
                    if any(-v in row for v in row):continue
                    self.clauses.append(tuple(dict.fromkeys(row)))

    def _pins(self,name):
        if name in self.c.ports:return self.c.ports[name]
        if name in self.c.pads:return self.c.pads[name]
        if name in self.index:return [name]
        raise ValueError(('signal',name))

    def _known(self,known):
        given=[]
        for name,value in known.items():
            pins=self._pins(name)
            if not isinstance(value,int) or not 0<=value<1<<len(pins):raise ValueError((name,value))
            for i,p in enumerate(pins):
                given.append(self.index[p]*(1 if value>>i&1 else -1))
        return given

    def _query(self,query):
        if query is None:query=self.c.pads or self.c.outputs
        if isinstance(query,str):query=[query]
        return {k:self._pins(k) for k in query}

    def consistent(self,known):
        return _search(self.clauses,self._known(known)) is not None

    def bits(self,known,query=None):
        given=self._known(known)
        model=_search(self.clauses,given)
        if model is None:raise Inconsistent(known)
        values={}
        for pins in self._query(query).values():
            for pin in pins:
                k=self.index[pin]
                test=-k if k in model else k
                forced=_search(self.clauses,given+[test]) is None
                values[pin]=int(k in model) if forced else None
        return values

    def solve(self,known,query=None):
        selection=self._query(query)
        values=self.bits(known,selection)
        return {name:None if any(values[x] is None for x in pins) else
                sum(values[x]<<i for i,x in enumerate(pins)) for name,pins in selection.items()}

    def solutions(self,known,query=None):
        given=self._known(known)
        groups=self._query(query)
        indices=sorted({self.index[p] for pins in groups.values() for p in pins})
        clauses=self.clauses.copy()
        while (model:=_search(clauses,given)) is not None:
            yield {k:sum(int(self.index[x] in model)<<i for i,x in enumerate(pins)) for k,pins in groups.items()}
            clauses.append(tuple(-x if x in model else x for x in indices))


def verify():
    if not __debug__:raise RuntimeError('assertions disabled')
    c=Circuit('gates')
    c.output('result',gates(c,*c.input('abc',3)))
    s=Solver(c)
    for i in range(8):
        a,b,x=(i>>k&1 for k in range(3))
        expected=(not a,not(a&b),not(a|b),a&b,a|b,a^b,a==b,not((a&b)|x),not((a|b)&x))
        assert s.solve({'abc':i})=={'result':sum(int(v)<<k for k,v in enumerate(expected))}
    c=Circuit('adder')
    total,carry=ripple_adder(c,c.input('a',4),c.input('b',4),c.input('cin'))
    c.output('sum',total+[carry])
    s=Solver(c)
    for x,y,k in product(range(16),range(16),range(2)):
        assert s.solve(dict(a=x,b=y,cin=k))=={'sum':x+y+k}
    c=Circuit('latch')
    c.output('q',c.sr(c.input('s'),c.input('r')))
    s=Solver(c)
    for i,valid in enumerate(({1,2},{1},{2},{0})):
        assert {m['q'] for m in s.solutions(dict(s=i&1,r=i>>1))}==valid
    c=Circuit('tri')
    c.output('q',c.tri(c.input('d'),c.input('en')))
    s=Solver(c)
    assert s.solve(dict(d=1,en=0))==dict(q=None)
    assert s.solve(dict(d=1,en=1))==dict(q=1)
    assert not s.consistent(dict(d=1,en=1,q=0))
    try:s.solve(dict(d=1,en=1,q=0))
    except Inconsistent:pass
    else:raise AssertionError('short')
    return dict(gates=8,additions=512,latch_states=4,tri_state=True,contention=True)


if __name__=='__main__':print(json.dumps(verify()))
