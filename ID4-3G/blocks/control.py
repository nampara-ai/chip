from blocks.core import Circuit
from blocks.arithmetic import decoder,priority_encoder


def _tree(c,terms,op,identity):
    row=list(terms)
    if not row:return identity
    while len(row)>1:
        row=[op(a,b) for a,b in zip(row[::2],row[1::2])]+(row[-1:] if len(row)&1 else [])
    return row[0]


def _all(c,terms):
    return _tree(c,terms,c.and_,c.hi)


def _any(c,terms):
    return _tree(c,terms,c.or_,c.lo)


def _match(c,bits,number):
    if number<0 or number>=1<<len(bits):raise ValueError(number)
    return _all(c,(q if number>>i&1 else c.inv(q) for i,q in enumerate(bits)))


def instruction_register(c,data,clk,load,reset):
    if not data:raise ValueError('width')
    q=c.bus(len(data))
    run=c.inv(reset)
    for state,d in zip(q,data):
        c.dff(c.and_(run,c.mux(load,state,d)),clk,state)
    return q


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
    carry=run
    active=c.inv(reset)
    for i,(state,t) in enumerate(zip(q,target)):
        step=c.xor(state,carry)
        c.dff(c.and_(active,c.mux(jump,step,t)),clk,state)
        if i<len(q)-1:carry=c.and_(carry,state)
    return q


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
    grants=decoder(c,vector,valid)[:len(requests)]
    return valid,vector,grants


def _clear_latch(c,d,en,clear,out=None):
    s=c.and_(d,en,c.inv(clear))
    r=c.or_(clear,c.and_(c.inv(d),en))
    return c.sr(s,r,out)[0]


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
    carry=run
    count=c.nor(reset,c.and_(terminal,run))
    for i,state in enumerate(q):
        c.dff(c.and_(count,c.xor(state,carry)),clk,state)
        if i<len(q)-1:carry=c.and_(carry,state)
    tick=c.dff(c.and_(run,terminal,c.inv(reset)),clk)
    return q,tick


def timer(c,clk,preset,load,run,periodic,reset):
    if not preset:raise ValueError('width')
    q=c.bus(len(preset))
    active=c.inv(reset)
    counting=c.and_(run,_any(c,q))
    hit=c.and_(run,_match(c,q,1))
    reload_=c.or_(load,c.and_(hit,periodic))
    borrow=counting
    for i,state in enumerate(q):
        step=c.xor(state,borrow)
        c.dff(c.and_(active,c.mux(reload_,step,preset[i])),clk,state)
        if i+1<len(q):borrow=c.and_(borrow,c.inv(state))
    tick=c.dff(c.and_(active,hit,c.inv(load)),clk)
    return q,tick


def _cycle(c,drive,expected,ps=4500):
    c.test(dict(drive,clk=0),{},ps)
    c.test(dict(clk=1),expected,ps)


def _instruction(factory=Circuit):
    c=factory('instruction_decode')
    op=instruction_register(c,c.input('d',4),c.input('clk'),c.input('load'),c.input('rst'))
    c.output('ir',op)
    c.output('select',instruction_decoder(c,op,c.input('en')))
    _cycle(c,dict(rst=1,en=1,load=1,d=15),dict(ir=0,select=1))
    for value in range(16):
        _cycle(c,dict(rst=0,d=value),dict(ir=value,select=1<<value))
    _cycle(c,dict(d=3,load=0),dict(ir=15,select=32768))
    c.test(dict(en=0),dict(ir=15,select=0))
    return c


def _microcode(factory=Circuit):
    c=factory('microprogram')
    pc=microprogram_counter(c,c.input('target',3),c.input('clk'),c.input('run'),c.input('jump'),c.input('rst'))
    words=[1,2,4,8,18,36,24,49]
    word=microcode_rom(c,pc,words,6)
    control=control_gates(c,word,c.input('phase'),c.input('en'),c.input('inhibit'))
    c.output('pc',pc)
    c.output('word',word)
    c.output('control',control)
    _cycle(c,dict(rst=1,run=1,phase=1,en=1),dict(pc=0,word=1,control=1))
    for i in range(1,9):
        addr=i%8
        _cycle(c,dict(rst=0),dict(pc=addr,word=words[addr],control=words[addr]))
    _cycle(c,dict(jump=1,target=5),dict(pc=5,word=36,control=36))
    _cycle(c,dict(jump=0,run=0,target=1),dict(pc=5,word=36,control=36))
    for phase,en,stop in [(1,1,1),(0,1,0),(1,0,0),(1,1,0)]:
        c.test(dict(phase=phase,en=en,inhibit=stop),dict(pc=5,word=36,control=36 if phase and en and not stop else 0))
    return c


def _sequencer(factory=Circuit):
    c=factory('timing_sequencer')
    step=timing_sequencer(c,c.input('clk'),c.input('run'),c.input('rst'))
    c.output('step',step)
    _cycle(c,dict(rst=1),dict(step=1))
    q=1
    for run in [1,1,1,0,1,1,0,1]:
        if run:q=((q<<1)|(q>>3))&15
        _cycle(c,dict(run=run,rst=0),dict(step=q))
    return c


def _clock(factory=Circuit):
    c=factory('phase_splitter')
    low,high=phase_generator(c,c.input('clk'))
    c.output('p0',low)
    c.output('p1',high)
    c.exclusive.append(('p0','p1'))
    c.output('low',clock_distribution(c,low))
    c.output('high',clock_distribution(c,high))
    for clk in [0,1,0,1,0,1,0]:
        c.test(dict(clk=clk),dict(p0=1-clk,p1=clk,low=15*(1-clk),high=15*clk),2800)
    return c


def _interrupt(factory=Circuit):
    c=factory('interrupt_controller')
    mask=interrupt_enables(c,c.input('mask',4),c.input('write'),c.input('rst'))
    req=c.input('request',4)
    irq,vector,grants=interrupt_controller(c,req,mask,c.input('en'))
    c.output('saved',mask)
    c.output('irq',irq)
    c.output('vector',vector)
    c.output('grants',grants)
    c.test(dict(rst=1,en=1),dict(saved=0,irq=0,vector=0,grants=0))
    for m in (15,6):
        c.test(dict(rst=0,write=1,mask=m,request=0),dict(saved=m,irq=0,vector=0,grants=0),4000)
        c.test(dict(write=0),dict(saved=m,irq=0,vector=0,grants=0),4000)
        for r in range(16):
            pending=m&r
            v=max(0,pending.bit_length()-1)
            c.test(dict(request=r,mask=m^15),dict(saved=m,irq=int(bool(pending)),vector=v,grants=(1<<v if pending else 0)))
    c.test(dict(en=0),dict(saved=6,irq=0,vector=0,grants=0))
    return c


def _reset(factory=Circuit):
    c=factory('reset_synchronizer')
    c.output('rst',reset_synchronizer(c,c.input('async'),c.input('clk')))
    c.test({'async':1},dict(rst=1))
    for _ in range(2):
        _cycle(c,{'async':0},dict(rst=1))
        _cycle(c,{},dict(rst=0))
        _cycle(c,{},dict(rst=0))
        c.test({'async':1},dict(rst=1))
        c.test({'async':0},dict(rst=1))
    return c


def _ripple(factory=Circuit):
    c=factory('ripple_counter')
    c.output('count',ripple_counter(c,c.input('clk'),c.input('rst')))
    c.test(dict(rst=1),dict(count=0))
    for i in range(1,20):
        _cycle(c,dict(rst=0),dict(count=i%16),7500)
    c.test(dict(rst=1),dict(count=0))
    return c


def _prescaler(factory=Circuit):
    c=factory('prescaler')
    count,tick=prescaler(c,c.input('clk'),c.input('run'),c.input('rst'),5)
    c.output('count',count)
    c.output('tick',tick)
    _cycle(c,dict(rst=1),dict(count=0,tick=0))
    q=0
    for run in (1,1,0,1,1,1,1,1,1,1,1,1):
        t=int(run and q==4)
        q=(q+run)%5
        _cycle(c,dict(rst=0,run=run),dict(count=q,tick=t))
    return c


def _timer(factory=Circuit):
    c=factory('timer')
    preset=c.input('preset',4)
    count,tick=timer(c,c.input('clk'),preset,c.input('load'),c.input('run'),c.input('periodic'),c.input('rst'))
    c.output('count',count)
    c.output('tick',tick)
    _cycle(c,dict(rst=1),dict(count=0,tick=0))
    q=0
    for n,load,run,repeat in [(3,1,1,0),(3,0,1,0),(3,0,0,0),(3,0,1,0),(3,0,1,0),(3,0,1,0),
                              (2,1,1,1),(2,0,1,1),(2,0,1,1),(2,0,1,1),(2,0,1,1),(4,1,1,0),(3,0,1,0),(0,1,0,0)]:
        t=int(q==1 and run and not load)
        q=n if load or (t and repeat) else max(q-run,0)
        _cycle(c,dict(preset=n,load=load,run=run,periodic=repeat,rst=0),dict(count=q,tick=t))
    return c


def cases(factory=Circuit):
    for build in (_instruction,_microcode,_sequencer,_clock,_interrupt,_reset,_ripple,_prescaler,_timer):
        yield build(factory)
