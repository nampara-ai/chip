from blocks.core import Circuit
from itertools import product

def gates(c,a,b,x):
    return [c.inv(a),c.nand(a,b),c.nor(a,b),c.and_(a,b),c.or_(a,b),c.xor(a,b),c.xnor(a,b),c.aoi(a,b,x),c.oai(a,b,x)]

def jk(c,j,k,clk,reset):
    q=c.node()
    d=c.mux(q,j,c.inv(k))
    return c.dff(c.and_(d,c.inv(reset)),clk,q)

def toggle(c,t,clk,reset):
    q=c.node()
    return c.dff(c.and_(c.xor(t,q),c.inv(reset)),clk,q)

def shift_register(c,bit,clk,reset,length=4):
    clear=c.inv(reset)
    result=[]
    for _ in range(length):
        bit=c.dff(c.and_(bit,clear),clk)
        result.append(bit)
    return result

def cycle(c,drive,expected,ps=4000):
    c.test(dict(drive,clk=0),{},ps)
    c.test({'clk':1},expected,ps)
    c.test({'clk':0},expected,ps)

def cases(factory=Circuit):
    c=factory('combinational')
    a,b,x=c.input('abc',3)
    c.output('y',gates(c,a,b,x))
    for a,b,x in product([0,1],repeat=3):
        v=[not a,not(a and b),not(a or b),a and b,a or b,a^b,a==b,not((a and b) or x),not((a or b) and x)]
        c.test({'abc':a+2*b+4*x},{'y':sum(int(t)<<j for j,t in enumerate(v))},3000)
    yield c
    c=factory('tri_state')
    d,en=c.input('d'),c.input('en')
    weak=c.input('external')
    y=c.tri(d,en)
    c.resistor(weak,y,70000.)
    c.output('y',y)
    for data,enable,bias in product([0,1],repeat=3):
        c.test(dict(d=data,en=enable,external=bias),dict(y=data if enable else bias))
    yield c
    c=factory('sr_latch')
    s,r=c.input('s'),c.input('r')
    c.output('pair',c.sr(s,r))
    for a,b,val in [(0,1,2),(0,0,2),(1,0,1),(0,0,1),(1,1,0),(0,1,2)]:
        c.test({'s':a,'r':b},{'pair':val},3000)
    yield c
    c=factory('data_storage')
    d,en,clk=c.input('d'),c.input('en'),c.input('clk')
    c.output('latch',c.latch(d,en))
    c.output('edge',c.dff(d,clk))
    for a,e,k,l,q in [(0,1,0,0,None),(0,1,1,0,0),(1,1,1,1,0),(1,0,0,1,0),(1,0,1,1,1),(0,0,1,1,1),(0,1,0,0,1),(0,1,1,0,0)]:
        expected={'latch':l}
        if q is not None:expected['edge']=q
        c.test({'d':a,'en':e,'clk':k},expected,3500)
    yield c
    c=factory('jk_t_shift')
    j,k,t,r,clk=(c.input(x) for x in ('j','k','t','rst','clk'))
    c.output('jk',jk(c,j,k,clk,r))
    c.output('toggle',toggle(c,t,clk,r))
    c.output('stages',shift_register(c,t,clk,r))
    cycle(c,dict(rst=1),dict(jk=0,toggle=0,stages=0))
    a=b=s=0
    for j,k,t in [(1,0,1),(0,0,0),(1,1,1),(1,1,1),(0,1,0),(1,1,1),(1,0,1),(0,0,0)]:
        a=(j&(1-a))|((1-k)&a)
        b^=t
        s=(2*s+t)&15
        cycle(c,dict(j=j,k=k,t=t,rst=0),dict(jk=a,toggle=b,stages=s))
    yield c
