from blocks.core import Circuit,_pins,_rise,_vectors,_fields,_bench
from itertools import product

def gates(c,a,b,x):
    return [c.inv(a),c.nand(a,b),c.nor(a,b),c.and_(a,b),c.or_(a,b),c.xor(a,b),c.xnor(a,b),c.aoi(a,b,x),c.oai(a,b,x)]

def jk(c,j,k,clk,reset):
    q=c.node()
    return c.dff(c.and_(c.mux(q,j,c.inv(k)),c.inv(reset)),clk,q)

def toggle(c,t,clk,reset):
    q=c.node()
    return c.dff(c.and_(c.xor(t,q),c.inv(reset)),clk,q)

def shift_register(c,bit,clk,reset,length=4):
    clear=c.inv(reset)
    return [(bit:=c.dff(c.and_(bit,clear),clk)) for _ in range(length)]

def cycle(c,drive,expected,ps=4000):
    _rise(c,drive,expected,ps)
    c.test({'clk':0},_fields(c.pads,expected),ps)

def cases(factory=Circuit):
    c=_bench(factory,'combinational','abc:3',lambda c,abc:gates(c,*abc),'y')
    for a,b,x in product([0,1],repeat=3):
        v=[not a,not(a and b),not(a or b),a and b,a or b,a^b,a==b,not((a and b) or x),not((a or b) and x)]
        c.test({'abc':a+2*b+4*x},{'y':sum(int(t)<<j for j,t in enumerate(v))},3000)
    yield c
    c=factory('tri_state')
    d,en,weak=_pins(c,'d en external')
    y=c.tri(d,en)
    c.resistor(weak,y,70000.)
    c.output('y',y)
    yield _vectors(c,product(range(2),repeat=3),lambda d,e,b:(d if e else b,))

    c=_bench(factory,'sr_latch','s r',lambda c,s,r:c.sr(s,r),'pair')
    for a,b,val in [(0,1,2),(0,0,2),(1,0,1),(0,0,1),(1,1,0),(0,1,2)]:
        c.test({'s':a,'r':b},{'pair':val},3000)
    yield c
    c=_bench(factory,'data_storage','d en clk',lambda c,d,e,k:(c.latch(d,e),c.dff(d,k)),'latch edge')
    for a,e,k,l,q in [(0,1,0,0,None),(0,1,1,0,0),(1,1,1,1,0),(1,0,0,1,0),(1,0,1,1,1),(0,0,1,1,1),(0,1,0,0,1),(0,1,1,0,0)]:
        expected={'latch':l}
        if q is not None:expected['edge']=q
        c.test({'d':a,'en':e,'clk':k},expected,3500)
    yield c
    c=_bench(factory,'jk_t_shift','j k t rst clk',
             lambda c,j,k,t,r,h:(jk(c,j,k,h,r),toggle(c,t,h,r),shift_register(c,t,h,r)),'jk toggle stages')
    cycle(c,dict(rst=1),(0,0,0))
    a=b=s=0
    for j,k,t in [(1,0,1),(0,0,0),(1,1,1),(1,1,1),(0,1,0),(1,1,1),(1,0,1),(0,0,0)]:
        a=1-k if a else j
        b^=t
        s=(2*s+t)&15
        cycle(c,(j,k,t,0),(a,b,s))
    yield c
