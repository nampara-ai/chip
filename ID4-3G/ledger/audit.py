import sys
from fractions import Fraction as Q
from .benches import cases
from .catalog import kit
from .physics import DT


def coverage():
    targets = {part.build.__code__ for part in kit.values()}
    calls = set()
    def track(frame,event,arg):
        if event=='call' and frame.f_code in targets:
            c = frame.f_locals[frame.f_code.co_varnames[0]]
            calls.add((c.name,frame.f_code))
    previous = sys.getprofile()
    try:
        sys.setprofile(track)
        circuits = list(cases())
    finally:
        sys.setprofile(previous)
    names = {c.name for c in circuits}
    missing = [name for name,p in kit.items() if (p.bench,p.build.__code__) not in calls]
    if len(names)!=len(circuits) or names!={part.bench for part in kit.values()} or missing:
        raise AssertionError((missing,names.symmetric_difference(p.bench for p in kit.values())))
    return circuits


def conservation(c,matched):
    e = c.equations(matched)
    def point(seed):
        v = {node:Q((i*7+seed)%21,20) for i,node in enumerate(e.labels)}
        v.update({c.lo:Q(0),c.hi:Q(1)})
        return v
    before = e.evaluate(point(0))
    after = point(11)
    current = e.evaluate(after,before)
    for z in before,current:
        if sum(z.charge) or sum(z.current) or z.dissipation<0:
            raise AssertionError(c.name)
    v = tuple(after[x] for x in e.labels)
    power = sum(x*i for x,i in zip(v,current.current,strict=True))
    work = sum(x*(q-q0) for x,q,q0 in zip(v,current.charge,before.charge,strict=True))
    if (power-current.dissipation)*DT!=work:
        raise AssertionError(c.name)
    rows,cols = [Q(0)]*len(v),[Q(0)]*len(v)
    for (i,j),value in current.jacobian.items():
        rows[i] += value
        cols[j] += value
    if any(rows) or any(cols):
        raise AssertionError(c.name)
    return len(current.jacobian)


def verify():
    circuits = coverage()
    counts = [conservation(c,m) for c in circuits for m in (True,False)]
    return dict(parts=len(kit),families=len({p.family for p in kit.values()}),circuits=len(circuits),
                exact_matrices=len(counts),entries=sum(counts))


if __name__=='__main__':
    print(verify())
