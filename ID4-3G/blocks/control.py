from blocks.core import Circuit,_pins,_outputs,_rise,_bench,_vectors
from blocks.arithmetic import decoder,priority_encoder,_reduce,_steps


def _any(c,terms):
    return _reduce(c.or_,row) if (row:=list(terms)) else c.lo


def _match(c,bits,number):
    if number<0 or number>=1<<len(bits):raise ValueError(number)
    return _reduce(c.and_,[q if number>>i&1 else c.inv(q) for i,q in enumerate(bits)]) if len(bits) else c.hi


def _capture(c,q,data,clk,active,select,steps):
    for (state,step),d in zip(steps,data,strict=True):
        c.dff(c.and_(active,c.mux(select,step,d)),clk,state)
    return q


def instruction_register(c,data,clk,load,reset):
    if not data:raise ValueError('width')
    q=c.bus(len(data))
    return _capture(c,q,data,clk,c.inv(reset),load,zip(q,q))


def instruction_decoder(c,op,enable=None):
    if not op:raise ValueError('width')
    return decoder(c,op,enable)


def microcode_rom(c,address,words,width):
    if width<1 or len(words)!=1<<len(address):raise ValueError('ROM size')
    if any(not 0<=value<1<<width for value in words):raise ValueError('ROM contents')
    row=decoder(c,address)
    return [c.buf(_any(c,(sel for sel,w in zip(row,words) if w>>i&1))) for i in range(width)]


def microprogram_counter(c,target,clk,run,jump,reset):
    if not target:raise ValueError('width')
    q=c.bus(len(target))
    return _capture(c,q,target,clk,c.inv(reset),jump,_steps(c,q,run))


def timing_sequencer(c,clk,run,reset,stages=4):
    if stages<2:raise ValueError("stages")
    q=c.bus(stages)
    active=c.inv(reset)
    for i,state in enumerate(q):
        d=c.mux(run,state,q[i-1])
        c.dff(c.or_(d,reset) if i==0 else c.and_(d,active),clk,state)
    return q


def control_gates(c,word,phase,enable,inhibit):
    strobe=c.and_(phase,enable,c.inv(inhibit))
    return [c.and_(d,strobe) for d in word]


def phase_generator(c,clk):
    low,high=c.bus(2)
    c.nor(clk,c.buf(c.buf(high)),out=low)
    c.nor(c.inv(clk),c.buf(c.buf(low)),out=high)
    return low,high


def clock_distribution(c,clk,depth=2):
    if depth<1:raise ValueError('depth')
    level=[clk]
    for _ in range(depth):
        level=[c.buf(source) for source in level for j in range(2)]
    return level


def interrupt_enables(c,bits,write,reset):
    if not bits:raise ValueError('width')
    transparent=c.or_(write,reset)
    run=c.inv(reset)
    return [c.latch(c.and_(d,run),transparent) for d in bits]


def interrupt_controller(c,requests,enables,global_enable):
    if len(requests)!=len(enables) or len(requests)<2:raise ValueError('width')
    pending=[c.and_(r,e,global_enable) for r,e in zip(requests,enables)]
    vector,valid=priority_encoder(c,pending)
    return valid,vector,decoder(c,vector,valid)[:len(requests)]


def _clear_latch(c,d,en,clear,out=None):
    return c.sr(c.and_(d,en,c.inv(clear)),c.or_(clear,c.and_(c.inv(d),en)),out)[0]


def _clear_dff(c,d,clk,clear,out=None):
    a,b=c.phases(clk)
    return _clear_latch(c,_clear_latch(c,d,a,clear),b,clear,out)


def reset_synchronizer(c,asynchronous,clk,stages=2):
    if stages<2:raise ValueError('stages')
    q=c.hi
    for _ in range(stages):
        q=_clear_dff(c,q,clk,asynchronous)
    return c.inv(q)


def ripple_counter(c,clk,reset,width=4):
    if width<1:raise ValueError('width')
    q=c.bus(width)
    for state in q:
        inverse=c.inv(state)
        _clear_dff(c,inverse,clk,reset,state)
        clk=inverse
    return q


def prescaler(c,clk,run,reset,divisor):
    if divisor<2:raise ValueError('divisor')
    q=c.bus((divisor-1).bit_length())
    terminal=_match(c,q,divisor-1)
    count=c.nor(reset,c.and_(terminal,run))
    for state,step in _steps(c,q,run):
        c.dff(c.and_(count,step),clk,state)
    return q,c.dff(c.and_(run,terminal,c.inv(reset)),clk)


def timer(c,clk,preset,load,run,periodic,reset):
    if not preset:raise ValueError('width')
    q=c.bus(len(preset))
    active=c.inv(reset)
    counting=c.and_(run,_any(c,q))
    hit=c.and_(run,_match(c,q,1))
    reload_=c.or_(load,c.and_(hit,periodic))
    _capture(c,q,preset,clk,active,reload_,_steps(c,q,counting,c.inv))
    return q,c.dff(c.and_(active,hit,c.inv(load)),clk)


def cases(factory=Circuit):
    c=factory('instruction_decode')
    op=instruction_register(c,*_pins(c,'d:4 clk load rst'))
    c.output('ir',op)
    c.output('select',instruction_decoder(c,op,c.input('en')))
    _rise(c,dict(rst=1,en=1,load=1,d=15),(0,1))
    for value in range(16):
        _rise(c,dict(rst=0,d=value),(value,1<<value))
    _rise(c,dict(d=3,load=0),(15,32768))
    c.test(dict(en=0),dict(ir=15,select=0))
    yield c

    c=factory('microprogram')
    pc=microprogram_counter(c,*_pins(c,'target:3 clk run jump rst'))
    words=[1,2,4,8,18,36,24,49]
    word=microcode_rom(c,pc,words,6)
    _outputs(c,'pc word control',(pc,word,control_gates(c,word,*_pins(c,'phase en inhibit'))))
    _rise(c,dict(rst=1,run=1,phase=1,en=1),(0,1,1))
    for i in range(1,9):
        v=words[i%8]
        _rise(c,dict(rst=0),(i%8,v,v))
    _rise(c,dict(jump=1,target=5),(5,36,36))
    _rise(c,dict(jump=0,run=0,target=1),(5,36,36))
    for phase,en,stop in [(1,1,1),(0,1,0),(1,0,0),(1,1,0)]:
        c.test(dict(phase=phase,en=en,inhibit=stop),dict(pc=5,word=36,control=36 if phase and en and not stop else 0))
    yield c

    c=_bench(factory,'timing_sequencer','clk run rst',timing_sequencer,'step')
    _rise(c,dict(rst=1),(1,))
    q=1
    for run in [1,1,1,0,1,1,0,1]:
        if run:q=((q<<1)|(q>>3))&15
        _rise(c,dict(run=run,rst=0),(q,))
    yield c

    c=factory('phase_splitter')
    low,high=phase_generator(c,c.input('clk'))
    _outputs(c,'p0 p1',(low,high))
    c.exclusive.append(('p0','p1'))
    c.output('low',clock_distribution(c,low))
    c.output('high',clock_distribution(c,high))
    yield _vectors(c,((i&1,) for i in range(7)),lambda k:(1-k,k,15*(1-k),15*k),2800)

    c=factory('interrupt_controller')
    mask=interrupt_enables(c,*_pins(c,'mask:4 write rst'))
    irq=interrupt_controller(c,c.input('request',4),mask,c.input('en'))
    _outputs(c,'saved irq vector grants',(mask,*irq))
    def expect(mask,pending=0):
        v=max(0,pending.bit_length()-1)
        return dict(saved=mask,irq=int(bool(pending)),vector=v,grants=1<<v if pending else 0)
    c.test(dict(rst=1,en=1),expect(0))
    for m in (15,6):
        c.test(dict(rst=0,write=1,mask=m,request=0),expect(m),4000)
        c.test(dict(write=0),expect(m),4000)
        for r in range(16):c.test(dict(request=r,mask=m^15),expect(m,m&r))
    c.test(dict(en=0),expect(6))
    yield c

    c=_bench(factory,'reset_synchronizer','async clk',reset_synchronizer,'rst')
    c.test({'async':1},dict(rst=1))
    for _ in range(2):
        for rst in (1,0,0):_rise(c,(0,),(rst,))
        c.test({'async':1},dict(rst=1))
        c.test({'async':0},dict(rst=1))
    yield c

    c=_bench(factory,'ripple_counter','clk rst',lambda c,*x:getattr(c,'_ripple',ripple_counter)(c,*x),'count')
    c.test(dict(rst=1),dict(count=0))
    for i in range(1,20):
        _rise(c,(0,),(i%16,),7500)
    c.test(dict(rst=1),dict(count=0))
    yield c

    c=_bench(factory,'prescaler','clk run rst',prescaler,'count tick',5)
    _rise(c,dict(rst=1),(0,0))
    q=0
    for run in (1,1,0,1,1,1,1,1,1,1,1,1):
        t=int(run and q==4)
        q=(q+run)%5
        _rise(c,(run,0),(q,t))
    yield c

    c=_bench(factory,'timer','preset:4 clk load run periodic rst',lambda c,d,k,*x:timer(c,k,d,*x),'count tick')
    _rise(c,dict(rst=1),(0,0))
    q=0
    for n,load,run,repeat in [(3,1,1,0),(3,0,1,0),(3,0,0,0),(3,0,1,0),(3,0,1,0),(3,0,1,0),
                              (2,1,1,1),(2,0,1,1),(2,0,1,1),(2,0,1,1),(2,0,1,1),(4,1,1,0),(3,0,1,0),(0,1,0,0)]:
        t=int(q==1 and run and not load)
        q=n if load or (t and repeat) else max(q-run,0)
        _rise(c,(n,load,run,repeat,0),(q,t))
    yield c
