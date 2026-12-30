from itertools import product
from blocks.core import Circuit
from blocks.arithmetic import decoder,multiplexer,ripple_adder,BitParallel,_compare
from blocks.logic import cycle

def _same(*buses):
    n=len(buses[0])
    if not n or any(len(bus)!=n for bus in buses):raise ValueError("width")
    return n

def choose(c,sel,a,b):
    _same(a,b)
    return [c.mux(sel,x,y) for x,y in zip(a,b)]

def select_word(c,words,address):
    _same(*words)
    return [multiplexer(c,column,address) for column in zip(*words)]

def register(c,data,load,clk,reset=None,out=None):
    q=c.bus(len(data)) if out is None else out
    _same(data,q)
    enable=c.inv(reset) if reset is not None else None
    for old,new in zip(q,data):
        d=c.mux(load,old,new)
        c.dff(d if enable is None else c.and_(d,enable),clk,old)
    return q

def accumulator(c,data,feedback,writeback,load,clk,reset,out=None):
    if len(data)!=4:raise ValueError("accumulator width")
    return register(c,choose(c,writeback,data,feedback),load,clk,reset,out)

def alu_bypass(c,temporary,data,bypass):
    return choose(c,bypass,temporary,data)

def alu_path(c,data,load,store,writeback,bypass,clk,reset):
    q=c.bus(4)
    temporary=register(c,data,store,clk,reset)
    operand=alu_bypass(c,temporary,data,bypass)
    result,carry=ripple_adder(c,q,operand)
    accumulator(c,data,result,writeback,load,clk,reset,q)
    return q,temporary,operand,result,carry

def register_file(c,data,destination,source,index,write,clk,reset):
    _same(destination,source,index)
    strobes=decoder(c,destination,write)
    words=[register(c,data,strobe,clk,reset) for strobe in strobes]
    return select_word(c,words,source),select_word(c,words,index)

def memory_data_register(c,bus,memory,read,write,clk,reset):
    return register(c,choose(c,read,bus,memory),c.or_(read,write),clk,reset)

def address_registers(c,bus,address_write,bank_write,page_write,clk,reset,upper_width=2):
    if not 0<upper_width<=len(bus):raise ValueError("selector width")
    pointer=register(c,bus,address_write,clk,reset)
    bank=register(c,bus[:upper_width],bank_write,clk,reset)
    page=register(c,bus[:upper_width],page_write,clk,reset)
    return pointer,bank,page

def io_latches(c,data,write):
    if not data:raise ValueError("IO width")
    return [c.latch(bit,write) for bit in data]

def incrementer(c,pc,skip=None):
    if not pc:raise ValueError("PC width")
    bit=pc[0]
    bits=[c.inv(bit) if skip is None else c.xnor(bit,skip)]
    carry=bit if skip is None else c.or_(bit,skip)
    for bit in pc[1:]:
        bits.append(c.xor(bit,carry))
        carry=c.and_(bit,carry)
    return bits,carry

def conditional_branch(c,flags,condition,invert,branch,skip):
    if len(flags)!=5 or len(condition)!=3:raise ValueError("condition width")
    less=c.xor(flags[2],flags[3])
    selected=multiplexer(c,[*flags,less,c.or_(less,flags[0]),c.hi],condition)
    passed=c.xor(selected,invert)
    taken=c.and_(branch,passed)
    omitted=c.and_(skip,passed,c.inv(branch))
    return passed,taken,omitted

def branch_target(c,sequential,immediate,indirect,stack_top,select):
    if len(select)!=2:raise ValueError("target selection")
    relative,_=ripple_adder(c,sequential,immediate)
    return select_word(c,[immediate,indirect,stack_top,relative],select)


def next_pc(c,pc,target,run,jump,skip,reset):
    successor,wrap=incrementer(c,pc,skip)
    d=choose(c,run,pc,choose(c,jump,successor,target))
    enabled=c.inv(reset)
    return [c.and_(x,enabled) for x in d],successor,wrap

def program_counter(c,target,run,jump,skip,clk,reset):
    pc=c.bus(len(target))
    value,successor,wrap=next_pc(c,pc,target,run,jump,skip,reset)
    for d,q in zip(value,pc):c.dff(d,clk,q)
    return pc,successor,wrap

def stack_transition(c,pointer,push,pop,reset,depth):
    if depth<1 or depth.bit_length()!=len(pointer):raise ValueError("stack depth")
    positions=decoder(c,pointer)
    empty,full=positions[0],positions[depth]
    unlocked=c.nor(reset,c.and_(push,pop))
    up=c.and_(unlocked,push,c.inv(full))
    down=c.and_(unlocked,pop,c.inv(empty))
    strobes=[c.and_(up,s) for s in positions[:depth]]
    toggle=c.or_(up,down)
    active=c.inv(reset)
    result=[]
    for i,q in enumerate(pointer):
        result.append(c.and_(active,c.xor(q,toggle)))
        if i+1<len(pointer):toggle=c.and_(toggle,c.xor(q,down))
    return result,strobes,down,empty,full

def stack_pointer(c,push,pop,clk,reset,depth):
    if depth<1:raise ValueError("stack depth")
    pointer=c.bus(depth.bit_length())
    next_value,strobes,down,empty,full=stack_transition(c,pointer,push,pop,reset,depth)
    for d,q in zip(next_value,pointer):c.dff(d,clk,q)
    return pointer,strobes,down,empty,full

def call_stack(c,address,push,pop,clk,reset,depth=3):
    pointer,writes,read,empty,full=stack_pointer(c,push,pop,clk,reset,depth)
    words=[register(c,address,w,clk,reset) for w in writes]
    blank=[c.lo]*len(address)
    inputs=[blank]+words+[blank]*((1<<len(pointer))-depth-1)
    top=select_word(c,inputs,pointer)
    return pointer,top,empty,full,read

def control_lines(c,drivers,fanout=2,resistance=60.,load=2.):
    if not drivers or fanout<1:raise ValueError("control lines")
    roots=[c.buf(bit) for bit in drivers]
    taps=[]
    for _ in range(fanout):
        branch=c.bus(len(roots))
        for source,sink in zip(roots,branch):
            c.resistor(source,sink,resistance)
            c.cap(sink,c.lo,load)
        taps.append(branch)
    return taps

def shared_bus(c,words,select,enable,bias=80000.):
    if len(words)!=1<<len(select):raise ValueError("bus sources")
    wires=c.bus(_same(*words))
    for line in wires:
        c.resistor(line,c.lo,bias)
        c.cap(line,c.lo,3.)
    for word,active in zip(words,decoder(c,select,enable)):
        for source,line in zip(word,wires):c.tri(source,active,line)
    return wires

def _cycle(c,drive,expected,ps=5000,before=None):
    c.test(dict(drive,clk=0),before or {},ps)
    c.test(dict(clk=1),expected,ps)

def _feedback(factory=Circuit):
    c=factory('accumulator_feedback')
    data=c.input('data',4)
    controls=[c.input(k) for k in ('load','store','writeback','bypass','clk','rst')]
    for name,pins in zip(('acc','temporary','operand','sum','carry'),alu_path(c,data,*controls)):c.output(name,pins)
    a=b=0
    for x,load,store,wb,bypass,rst in [(0,0,0,0,0,1),(12,1,0,0,0,0),(5,0,1,0,0,0),
        (9,1,0,1,0,0),(2,1,0,1,1,0),(15,1,1,0,0,0),(1,1,0,1,1,0),(7,1,1,1,0,0),(8,0,0,1,1,0)]:
        def state():
            operand=x if bypass else b
            return dict(acc=a,temporary=b,operand=operand,sum=(a+operand)&15,carry=(a+operand)>>4)
        prior=state()
        if rst:a=b=0
        else:
            if load:a=prior['sum'] if wb else x
            if store:b=x
        pins=dict(data=x,load=load,store=store,writeback=wb,bypass=bypass,rst=rst)
        _cycle(c,pins,state(),7000,None if rst else prior)
    return c

def _file(factory=Circuit):
    c=factory('general_index_file')
    d=c.input('data',4)
    dst,src,index=(c.input(k,2) for k in ('destination','source','index'))
    word,offset=register_file(c,d,dst,src,index,c.input('write'),c.input('clk'),c.input('rst'))
    c.output('word',word)
    c.output('offset',offset)
    _cycle(c,dict(write=1,rst=1,data=15),dict(word=0,offset=0),5000)
    reg=[0]*4
    for i in range(9):
        a,b,j=i%4,(i+3)%4,(i+2)%4
        v=(7*i+3)&15
        enabled=int(i!=5)
        reg[a]=v if enabled else reg[a]
        _cycle(c,dict(rst=0,write=enabled,destination=a,source=b,index=j,data=v),dict(word=reg[b],offset=reg[j]),5500)
    c.test(dict(source=0,index=3),dict(word=reg[0],offset=reg[3]))
    return c

def _memory_data(factory=Circuit):
    c=factory('memory_data_io')
    d,m=c.input('bus',4),c.input('memory',4)
    q=memory_data_register(c,d,m,c.input('read'),c.input('write'),c.input('clk'),c.input('rst'))
    y=io_latches(c,d,c.input('strobe'))
    c.output('mdr',q)
    c.output('io',y)
    _cycle(c,dict(rst=1,strobe=1),dict(mdr=0,io=0),4500)
    r=o=0
    for x,y,rd,wr,s in ((3,14,0,1,1),(7,9,1,0,0),(0,15,0,0,1),(6,0,1,1,0),(5,8,1,0,1),(12,13,0,1,0)):
        if rd or wr:r=y if rd else x
        if s:o=x
        _cycle(c,dict(rst=0,read=rd,write=wr,strobe=s,bus=x,memory=y),dict(mdr=r,io=o))
    return c

def _address(factory=Circuit):
    c=factory('address_pointer_bank_page')
    d=c.input('data',4)
    aw,bw,pw,clk,rst=[c.input(k) for k in ('address','bank','page','clk','rst')]
    addr,bank,page=address_registers(c,d,aw,bw,pw,clk,rst)
    for key,bus in [('pointer',addr),('bank_select',bank),('page_select',page),
                    ('data_address',addr+bank),('code_address',addr+page)]:c.output(key,bus)
    pointer=high=upper=0
    for v,a,b,p,r in [(0,0,0,0,1),(11,1,0,0,0),(1,0,1,0,0),(3,0,0,1,0),(8,1,0,0,0),(6,1,1,1,0),(4,0,0,0,0)]:
        if r:pointer=high=upper=0
        if a:pointer=v
        if b:high=v&3
        if p:upper=v&3
        cycle(c,dict(data=v,address=a,bank=b,page=p,rst=r),
              dict(pointer=pointer,bank_select=high,page_select=upper,data_address=pointer+16*high,code_address=pointer+16*upper))
    return c

def _bus(factory=Circuit):
    c=factory('internal_interconnect')
    words=[c.input(k,4) for k in ('acc','mdr','index','alu')]
    addresses=[c.input(k,6) for k in ('fetch','pointer')]
    control=c.input('control',5)
    data,address=control_lines(c,control)
    c.output('data_control',data)
    c.output('address_control',address)
    c.output('data',shared_bus(c,words,data[:2],data[2]))
    c.output('address',shared_bus(c,addresses,address[3:4],address[4]))
    for i,s in enumerate((0,20,21,22,23,28,29,30,31,3,5,18,24,4,0,31,0)):
        values=[(v+3*i)&15 for v in (0,6,10,15)]
        targets=[(63-i)&63,(23+3*i)&63]
        pins=dict(zip(('acc','mdr','index','alu'),values))
        pins.update(fetch=targets[0],pointer=targets[1],control=s)
        c.test(pins,dict(data_control=s,address_control=s,data=values[s&3] if s&4 else 0,
                         address=targets[(s>>3)&1] if s&16 else 0),ps=9500)
    return c

def _evaluate(flags,condition,invert,branch,skip):
    less=(flags>>2^flags>>3)&1
    predicates=[(flags>>k)&1 for k in range(5)]+[less,less|(flags&1),1]
    passed=predicates[condition]^invert
    return passed,passed&branch,passed&(1-branch)&skip

def _program(factory=Circuit):
    c=factory('program_flow')
    flags,cond=c.input('flags',5),c.input('condition',3)
    passed,taken,omitted=conditional_branch(c,flags,cond,c.input('invert'),c.input('branch'),c.input('skip'))
    pc,succ,wrap=program_counter(c,c.input('target',6),c.input('run'),taken,omitted,c.input('clk'),c.input('rst'))
    for k,v in zip(('passed','taken','omitted','pc','successor','wrap'),(passed,taken,omitted,pc,succ,wrap)):c.output(k,v)
    value=0
    for i,(f,j,inv,br,skip,t,run) in enumerate(((0,0,0,0,0,0,1),(1,0,0,0,0,0,1),
        (2,1,0,0,1,0,1),(4,2,0,1,1,62,1),(0,3,1,0,1,0,1),(16,4,0,1,0,63,1),
        (4,5,0,0,0,0,1),(8,6,0,1,0,30,0),(0,7,0,1,0,14,1),
        (0,5,0,1,0,8,1),(0,5,1,1,0,20,1),(31,7,0,0,1,0,1),(0,0,1,0,0,0,0))):
        ok,take,omit=_evaluate(f,j,inv,br,skip)
        def state():
            nxt=value+1+omit
            return dict(passed=ok,taken=take,omitted=omit,pc=value,successor=nxt&63,wrap=nxt>>6)
        prior=state()
        if i==0:value=0
        elif run:value=t if take else prior['successor']
        pins=dict(flags=f,condition=j,invert=inv,branch=br,skip=skip,target=t,run=run,rst=int(i==0))
        after=state()
        if i==0:after={k:after[k] for k in ('pc','successor','wrap')}
        _cycle(c,pins,after,8000,prior if i else None)
    return c

def _target(factory=Circuit):
    c=factory('jump_target')
    names=('successor','immediate','indirect','stack_top')
    inputs=[c.input(k,6) for k in names]
    bits=c.input('select',2)
    c.output('target',branch_target(c,*inputs,bits))
    for sources in ((61,5,37,22),(0,63,44,7),(22,55,3,62)):
        values=(*sources[1:],(sources[0]+sources[1])&63)
        for k,t in enumerate(values):
            c.test(dict(zip(names,sources),select=k),dict(target=t),ps=8500)
    return c

def _stack(factory=Circuit):
    c=factory('hardware_call_stack')
    address=c.input('address',6)
    push,pop,clk,rst=[c.input(k) for k in ('push','pop','clk','rst')]
    fields=('pointer','top','empty','full','return_valid')
    for name,bits in zip(fields,call_stack(c,address,push,pop,clk,rst)):c.output(name,bits)
    _cycle(c,dict(rst=1,push=1,address=63),dict(pointer=0,top=0,empty=1,full=0,return_valid=0),8000)
    stack=[]
    vectors=[(0,1,0),(1,0,19),(1,0,41),(1,1,22),(1,0,63),(1,0,8),(0,1,0),
             (1,0,37),(0,1,0),(0,1,0),(0,1,0),(0,1,0),(1,0,4)]
    for push,pop,x in vectors:
        def state():
            return dict(pointer=len(stack),top=stack[-1] if stack else 0,empty=int(not stack),
                        full=int(len(stack)==3),return_valid=int(bool(stack) and pop and not push))
        before=state()
        if push and not pop and len(stack)<3:stack.append(x)
        if pop and not push and stack:stack.pop()
        _cycle(c,dict(push=push,pop=pop,address=x,rst=0),state(),8000,before)
    _cycle(c,dict(rst=1,push=0,pop=1),dict(pointer=0,top=0,empty=1,full=0,return_valid=0),8000)
    return c

def cases(factory=Circuit):
    yield _feedback(factory)
    yield _file(factory)
    yield _memory_data(factory)
    yield _address(factory)
    yield _bus(factory)
    yield _program(factory)
    yield _target(factory)
    yield _stack(factory)

def _pointer_reference(depth,sp,push,pop,reset):
    up=push and not (reset or pop or sp==depth)
    down=pop and not (reset or push or sp==0)
    value=0 if reset else sp+int(up)-int(down)
    return value,(1<<sp if up else 0),int(down),int(sp==0),int(sp==depth)

def exhaustive():
    tests={}
    for depth in (1,2,3,4,7,8):
        rows=list(product(range(depth+1),range(2),range(2),range(2)))
        c=BitParallel(len(rows))
        sp,pu,po,r=[c.input(v,w) if i else c.pack(v,w) for i,(v,w) in enumerate(zip(zip(*rows),(depth.bit_length(),1,1,1)))]
        tests['stack'+str(depth)]=_compare(c,'stack',stack_transition(c,sp,pu,po,r,depth),
            [_pointer_reference(depth,*x) for x in rows])
    rows=list(product(range(64),range(64),range(2),range(2),range(2),range(2)))
    c=BitParallel(len(rows))
    pins=[c.input(col,w) for col,w in zip(zip(*rows),(6,6,1,1,1,1))]
    expected=[(0 if r else x if not run else target if jump else (x+1+skip)&63,(x+1+skip)&63,(x+1+skip)>>6)
              for x,target,run,jump,skip,r in rows]
    tests['pc']=_compare(c,'pc',next_pc(c,*pins),expected)
    return tests

if __name__=='__main__':print(exhaustive())
