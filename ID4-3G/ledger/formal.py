from functools import reduce
from itertools import chain,product,islice
from operator import and_,or_,xor,add,neg,lshift,rshift
import json
from blocks.core import _pins
from blocks import arithmetic as ar, control as ctl, datapath as dp, logic
from ledger import memory, timing, routing
from ledger.network import Circuit
from ledger.logic import id4_alu, id4_pc, id4_execute
from verify.id4 import CPU
from verify.boolean import Boolean, settle


def _bind(target,pins,values):
    if isinstance(pins,str):
        if not isinstance(values,int) or target.setdefault(pins,values)!=values:
            raise ValueError(('binding',pins,values))
    else:
        if len(pins)!=len(values):raise ValueError('width')
        for pin,value in zip(pins,values):_bind(target,pin,value)


def _signed(n,width):
    sign=1<<(width-1)
    return (n^sign)-sign


def _table(b,width,fn,*columns):
    cols=[(x,) if isinstance(x,int) else x for x in columns]
    bits=list(chain.from_iterable(cols))
    if len(bits)>13:raise ValueError('truth table width')
    ranges=[range(1<<len(x)) for x in reversed(cols)]
    values=[fn(*row[::-1]) for row in product(*ranges)]
    def fold(layer,s):
        return [f if f==t else b.ite(s,t,f) for f,t in zip(layer[::2],layer[1::2],strict=True)]
    return [reduce(fold,bits,[(v>>k)&1 for v in values])[0] for k in range(width)]


def _pick(b,index,words):
    columns=zip(*words,strict=True)
    return [reduce(b.either,(b.both(bit,b.equals(index,i)) for i,bit in enumerate(col)),0) for col in columns]


class _Proof(Circuit):
    def __init__(self,name):
        super().__init__(name)
        self.b=Boolean()
        self.labels={}
        self.driven={self.hi:1,self.lo:0}
        self.old,self.new,self.want={},{},{}
        self.held,self.latches,self.stages={},{},{}
        self.nor_cells=[]
        self.phases_checked=0

    def input(self,name,width=None):
        pins=super().input(name,width)
        for i,p in enumerate(self.ports[name]):
            _bind(self.driven,p,self.b.var())
            self.labels[p]=(name,i)
        return pins

    def __getitem__(self,pins):
        if not isinstance(pins,str):return [self[p] for p in pins]
        return self.old[pins] if pins in self.old else self.driven[pins]

    def table(self,width,fn,*pins):
        if isinstance(width,int):return _table(self.b,width,fn,*self[pins])
        out=iter(_table(self.b,sum(width),fn,*self[pins]))
        return [next(out) if n==1 else list(islice(out,n)) for n in width]

    def latch(self,d,en,out=None):
        start=len(self.fets)
        y=super().latch(d,en,out)
        kind,(a,g,x,_),*_=self.fets[start]
        assert (kind,a,g)==('n',d,en)
        self.latches[y]=x
        return y

    def sr(self,s,r,out=None):
        q,qbar=super().sr(s,r,out)
        self.nor_cells.append((q,qbar))
        return q,qbar

    def dff(self,d,clk,out=None):
        start=len(self.latches)
        q=super().dff(d,clk,out)
        m,slave=list(self.latches)[start:]
        assert slave==q and q not in self.stages
        self.stages[q]=m,clk
        self.old[q]=self.b.var()
        return q

    def update(self,pins,values):
        _bind(self.new,pins,values)

    def load(self,pins,rst,enable,data):
        self.update(pins,self.b.when(self.b.neg(self[rst]),self.b.when(enable,data,self[pins])))

    def check(self,pins,values):
        _bind(self.want,pins,values)

    def level(self,pins,values):
        final={}
        _bind(final,pins,values)
        for y,v in final.items():_bind(self.held,self.latches[y],v)
        self.check(pins,values)

    def pair(self,pins,value,held=None,expect=None):
        (self.held if held is None else held)[pins[0]]=value
        _bind(self.want if expect is None else expect,pins,(value,self.b.neg(value)))

    def prove(self,override=None,held=None,expect=None):
        if self.res or self.diodes:raise ValueError('non-switch element')
        drivers=self.driven | (override or {})
        assert set(drivers)==set(self.inputs)
        try:
            settle(self.b,self,drivers,self.held if held is None else held,
                   self.want if expect is None else expect)
        except ValueError as e:
            raise ValueError((self.name,self.phases_checked,*e.args)) from e
        self.phases_checked+=1

    def finish(self,clk=None):
        if clk is None:
            if self.stages or not self.want:raise ValueError('missing phase')
            self.prove()
        else:
            if not self.stages or self.stages.keys()!=self.new.keys():raise ValueError('incomplete state')
            for high in (0,1):
                expect={} if high else dict(self.want)
                held={}
                for q,(master,clock) in self.stages.items():
                    assert clock==clk
                    _bind(expect,master,self.new[q])
                    _bind(expect,q,self.new[q] if high else self.old[q])
                    closed=master if high else q
                    held[self.latches[closed]]=expect[closed]
                self.prove({clk:high},held,expect)
        return self.result()

    def result(self):
        self.b.ite.cache_clear()
        return dict(name=self.name,mos=len(self.fets),phases=self.phases_checked,
                    variables=self.b.variables,bdd_nodes=len(self.b.nodes))


def _fixture(name,signals):
    c=_Proof(name)
    return c,c.b,*_pins(c,signals)


def _gates():
    c,b,a,y,x,bias=_fixture('gates','a b x bias')
    def truth(i,j,k):
        values=(not i,not(i&j),not(i|j),i&j,i|j,i^j,i==j,not((i&j)|k),not((i|j)&k))
        return sum(int(v)<<idx for idx,v in enumerate(values))
    c.check(logic.gates(c,a,y,x),c.table(9,truth,a,y,x))
    c.check(memory.cmos_pair(c,a),b.neg(c[a]))
    for connect in c.tri,memory.transmission_gate,memory.nmos_pass,memory.pmos_pass:
        wire=connect(a,x) if connect==c.tri else connect(c,a,x)
        enable=c.inv(x) if connect==memory.pmos_pass else x
        c.tri(bias,c.inv(enable),wire)
        sense=b.neg(c[x]) if connect==memory.pmos_pass else c[x]
        c.check(wire,b.ite(sense,c[a],c[bias]))
    yield c.finish()

    c,b,s,r,enable,write,clear,data=_fixture('latches','set reset enable write clear data:5')
    old=b.var()
    q=b.both(b.neg(c[r]),b.either(c[s],old))
    qb=b.both(b.neg(c[s]),b.neg(q))
    pair=c.sr(s,r)
    c.held[pair[0]]=q
    c.check(pair,[q,qb])
    for pins in ar.flag_latches(c,data,enable),dp.io_latches(c,data[:4],enable):
        c.level(pins,[b.ite(c[enable],v,b.var()) for v in c[data][:len(pins)]])
    c.level(ctl.interrupt_enables(c,data,write,clear),
            [b.ite(c[clear],0,b.ite(c[write],v,b.var())) for v in c[data]])
    yield c.finish()

    c,b,clk,j,k,t,rst,d=_fixture('edge_triggered','clk j k t reset data')
    jk=logic.jk(c,j,k,clk,rst)
    toggle=logic.toggle(c,t,clk,rst)
    shift=logic.shift_register(c,t,clk,rst)
    edge=c.dff(d,clk)
    c.update(jk,c.table(1,lambda old,j,k,r:0 if r else (1-k if old else j),jk,j,k,rst)[0])
    c.update(toggle,c.table(1,lambda old,t,r:0 if r else old^t,toggle,t,rst)[0])
    c.update(shift,b.when(b.neg(c[rst]),c[[t,*shift[:-1]]]))
    c.update(edge,c[d])
    c.prove({clk:1,d:b.neg(c[d])},{c.latches[m]:c.new[q] for q,(m,_) in c.stages.items()},c.new)
    yield c.finish(clk)


def _routing():
    c,b,index,enable,data=_fixture('routing','index:3 enable data:8')
    c.check(ar.multiplexer(c,data,index),c.table(1,rshift,data,index)[0])
    c.check(ar.demultiplexer(c,enable,index),c.table(8,lshift,enable,index))
    c.check(ar.decoder(c,index),c.table(8,lambda i:1<<i,index))
    def encoded(v):
        return reduce(or_,(i for i in range(8) if v>>i&1),0)
    valid=b.neg(b.equals(c[data],0))
    c.check(ar.encoder(c,data),[c.table(3,encoded,data),valid])
    c.check(ar.priority_encoder(c,data),[c.table(3,lambda v:max(0,v.bit_length()-1),data),valid])
    c.check(ar.zero(c,data),b.neg(valid))
    c.check(ar.magnitude(c,data[:4],data[4:]),
            c.table(3,lambda x,y:(x<y)+2*(x==y)+4*(x>y),data[:4],data[4:]))
    yield c.finish()

    c,b,cmd=_fixture('interconnect','control:5')
    data=_pins(c,'d0 d1 d2 d3',4)
    addr=_pins(c,'a0 a1',8)
    p,q=routing.control_lines(c,cmd)
    c.check([p,q],[c[cmd],c[cmd]])
    c.check(routing.data_bus(c,data,p[:2],p[2]),b.when(c[cmd[2]],_pick(b,c[cmd[:2]],c[data])))
    c.check(routing.address_bus(c,addr,q[3:4],q[4]),b.when(c[cmd[4]],_pick(b,c[cmd[3:4]],c[addr])))
    yield c.finish()


def _arithmetic():
    c,_,sub,k,x,y=_fixture('arithmetic','sub carry x:4 y:4')
    c.check(ar.half_adder(c,x[0],y[0]),c.table(2,add,x[0],y[0]))
    c.check(ar.full_adder(c,x[0],y[0],k),c.table(2,lambda x,y,k:x+y+k,x[0],y[0],k))
    c.check(ar.carry_terms(c,x,y),[c.table(4,xor,x,y),c.table(4,and_,x,y)])
    for circuit,sign in ((ar.ripple_adder,1),(ar.subtractor,-1)):
        c.check(circuit(c,x,y,k),c.table((4,1),lambda x,y,k:x+sign*(y+k),x,y,k))
    c.check(ar.twos_complement(c,x),c.table(4,neg,x))
    c.check(ar.bitwise(c,x,y),[c.table(4,f,x,y) for f in (and_,or_,xor,lambda x,y:~x)])
    def flags(x,y,sub,cin):
        t=-1 if sub else 1
        v=x+t*(y+cin)
        z=_signed(x,4)+t*(_signed(y,4)+cin)
        f=(v>=0 if sub else v>=16,v%16==0,v&8!=0,not -8<=z<=7,v<0)
        return v%16+sum(int(f0)<<i for i,f0 in enumerate(f,4))
    c.check(ar.arithmetic(c,x,y,sub,k),c.table((4,5),flags,x,y,sub,k))
    yield c.finish()

    c,_,right,sign,link,n,data=_fixture('barrel','right signed link amount:3 data:4')
    def rotate(v,a,r,width):
        k=(-a if r else a)%width
        return (v<<k)|(v>>(width-k))
    c.check(ar.shifter(c,data,n,right,sign),c.table(4,lambda x,k,r,s:(_signed(x,4) if s else x)>>k if r else x<<k,data,n,right,sign))
    c.check(ar.rotator(c,data,n,right),c.table(4,lambda x,k,r:rotate(x,k,r,4),data,n,right))
    out=c.table((4,1),lambda x,k,r:rotate(x,k,r,5),data+[link],n,right)
    c.check(ar.rotate_link(c,data,link,n,right),out)
    yield c.finish()

    c,_,sub,k,digit=_fixture('bcd_adjust','sub carry digit:4')
    def decimal(v,carry,sub=0):
        change=carry or (not sub and v>=10)
        value=v+(-6 if sub else 6)*change
        return value%16+16*change
    for mode in ((sub,),()):
        c.check(ar.bcd_adjust(c,digit,k,*mode),c.table((4,1),decimal,digit,k,*mode))
    yield c.finish()


def _datapath():
    c,b,clk,rst,load,store,wb,bypass,data=_fixture('alu_feedback','clk reset load store writeback bypass data:4')
    q,temp,operand,result,carry=dp.alu_path(c,data,load,store,wb,bypass,clk,rst)
    rhs=b.when(c[bypass],c[data],c[temp])
    total=_table(b,5,add,c[q],rhs)
    c.check([operand,result,carry],[rhs,total[:4],total[4]])
    c.load(q,rst,c[load],b.when(c[wb],total[:4],c[data]))
    c.load(temp,rst,c[store],c[data])
    yield c.finish(clk)

    c,b,clk,rst,write,dest,source,index,data=_fixture('register_file','clk reset write destination:2 source:2 index:2 data:4')
    reads=dp.register_file(c,data,dest,source,index,write,clk,rst)
    words=list(zip(*[iter(c.stages)]*4,strict=True))
    c.check(reads,[_pick(b,c[p],c[words]) for p in (source,index)])
    for i,word in enumerate(words):
        load=b.both(c[write],b.equals(c[dest],i))
        c.load(word,rst,load,c[data])
    yield c.finish(clk)

    c,b,clk,rst,read,write,address,bank,page,data,bus=_fixture('memory_registers','clk reset read write address bank page data:4 bus:4')
    mdr=dp.memory_data_register(c,bus,data,read,write,clk,rst)
    c.update(mdr,b.when(b.neg(c[rst]),b.when(c[read],c[data],b.when(c[write],c[bus],c[mdr]))))
    registers=dp.address_registers(c,bus,address,bank,page,clk,rst)
    for pins,load in zip(registers,(address,bank,page),strict=True):
        c.load(pins,rst,c[load],c[bus][:len(pins)])
    yield c.finish(clk)

    c,b,clk,rst,run,invert,branch,skip,cond,flags=_fixture('program_flow','clk reset run invert branch skip condition:3 flags:5')
    def evaluate(f,i,inv,j,s):
        z,cy,n,v,borrow=(f>>i&1 for i in range(5))
        passed=(z,cy,n,v,borrow,n^v,(n^v)|z,1)[i]^inv
        return passed+2*(passed&j)+4*(passed&s&(1-j))
    args=flags,cond,invert,branch,skip
    prediction=c.table(3,evaluate,*args)
    branch=dp.conditional_branch(c,*args)
    c.check(branch,prediction)
    sel=c.input('select',2)
    seq,imm,ind,top=_pins(c,'sequential immediate indirect stack_top',6)
    target=dp.branch_target(c,seq,imm,ind,top,sel)
    dest=_pick(b,c[sel],[c[imm],c[ind],c[top],c.table(6,add,seq,imm)])
    c.check(target,dest)
    pc,succ,wrap=dp.program_counter(c,target,run,*branch[1:],clk,rst)
    nxt=_table(b,7,lambda v,s:v+1+s,c[pc],prediction[2])
    c.check([succ,wrap],[nxt[:6],nxt[6]])
    c.load(pc,rst,c[run],b.when(prediction[1],dest,nxt[:6]))
    yield c.finish(clk)

    c,b,clk,rst,push,pop,address=_fixture('call_stack','clk reset push pop address:6')
    pointer,top,empty,full,read=dp.call_stack(c,address,push,pop,clk,rst)
    words=list(zip(*[islice(c.stages,2,None)]*6,strict=True))
    def stack(p,a,z,r):
        up=a and not (r or z or p==3)
        down=z and not (r or a or p==0)
        return (0 if r else p+up-down)+4*down+8*up
    value=c.table(4,stack,pointer,push,pop,rst)
    c.update(pointer,value[:2])
    c.check([empty,full,read],[b.equals(c[pointer],0),b.equals(c[pointer],3),value[2]])
    c.check(top,_pick(b,c[pointer],[[0]*6,*c[words]]))
    for i,word in enumerate(words):
        write=b.both(b.equals(c[pointer],i),value[3])
        c.load(word,rst,write,c[address])
    yield c.finish(clk)


def _control():
    c,_,clk,rst,load,enable,data=_fixture('instruction_decode','clk reset load enable data:8')
    ir=ctl.instruction_register(c,data,clk,load,rst)
    c.load(ir,rst,c[load],c[data])
    c.check(ctl.instruction_decoder(c,ir[4:],enable),c.table(16,lambda v,e:e<<v,ir[4:],enable))
    yield c.finish(clk)

    c,b,clk,rst,run,jump,phase,en,stop,target=_fixture('microprogram','clk reset run jump phase enable inhibit target:3')
    pc=ctl.microprogram_counter(c,target,clk,run,jump,rst)
    c.update(pc,c.table(3,lambda x,t,r,j,s:0 if s else t if j else x+r,pc,target,run,jump,rst))
    words=[1,2,4,8,18,36,24,49]
    word=ctl.microcode_rom(c,pc,words,6)
    value=c.table(6,words.__getitem__,pc)
    c.check(word,value)
    c.check(ctl.control_gates(c,word,phase,en,stop),b.when(b.both(c[phase],b.both(c[en],b.neg(c[stop]))),value))
    seq=ctl.timing_sequencer(c,clk,run,rst)
    c.update(seq,c.table(4,lambda x,r,s:1 if s else (x<<1)|(x>>3) if r else x,seq,run,rst))
    yield c.finish(clk)

    c,b,enable,clk,requests,mask=_fixture('interrupt','enable clk requests:4 enables:4')
    def irq(requests,mask,en):
        active=requests&mask if en else 0
        index=max(0,active.bit_length()-1)
        return (1+index*2+(8<<index)) if active else 0
    c.check(ctl.interrupt_controller(c,requests,mask,enable),c.table((1,2,4),irq,requests,mask,enable))
    for p,x in zip(ctl.phase_generator(c,clk),(b.neg(c[clk]),c[clk]),strict=True):
        c.check(p,x)
        c.check(ctl.clock_distribution(c,p),[x]*4)
    yield c.finish()

    c,_,clk,rst,load,run,periodic,preset=_fixture('timer','clk reset load run periodic preset:4')
    q,tick=ctl.prescaler(c,clk,run,rst,5)
    c.update([q,tick],c.table((3,1),lambda q,r,s:0 if s else 8 if q==4 and r else (q+r)%8,q,run,rst))
    q,tick=ctl.timer(c,clk,preset,load,run,periodic,rst)
    def countdown(q,n,l,r,p,s):
        if s:return 0
        hit=q==1 and r and not l
        value=n if l or hit and p else max(0,q-r)
        return 16*hit+value
    c.update([q,tick],c.table((4,1),countdown,q,preset,load,run,periodic,rst))
    yield c.finish(clk)


def _asynchronous():
    c,b,clk,rst=_fixture('reset_synchronizer','clk reset')
    synced=ctl.reset_synchronizer(c,rst,clk)
    old=b.when(b.neg(c[rst]),[b.var(),b.var()])
    new=b.when(b.neg(c[rst]),[1,old[0]])
    for high in (0,1):
        state=new if high else old
        expect={synced:b.neg(state[-1])}
        held={}
        for pair,value in zip(c.nor_cells,(new[0],state[0],new[1],state[1]),strict=True):
            c.pair(pair,value,held,expect)
        c.prove({clk:high},held,expect)
    yield c.result()

    c,b,clk,rst=_fixture('ripple_counter','clk reset')
    count=ctl.ripple_counter(c,clk,rst)
    old=[b.var() for _ in count]
    value=_table(b,len(count),lambda x,k,r:0 if r else x+k,old,c[clk],c[rst])
    c.check(count,value)
    edge=c[clk]
    cells=iter(c.nor_cells)
    for master,slave,v in zip(cells,cells,value,strict=True):
        c.pair(master,b.both(b.neg(c[rst]),b.ite(edge,v,b.neg(v))))
        c.pair(slave,v)
        edge=b.neg(v)
    yield c.finish()

    c,b,clk,rst=_fixture('falling_toggle','clk reset')
    count=timing.ripple_counter(c,clk,rst)
    old=[b.var() for _ in count]
    for high in (0,1):
        value=_table(b,len(count),lambda x,r:0 if r else x+high,old,c[rst])
        expect,held={},{}
        edge=1-high
        for i,(q,v) in enumerate(zip(count,value,strict=True)):
            stage=c.fets[4+20*i:4+20*(i+1)]
            assert stage[4][1][0]==q
            held[stage[0][1][1]],held[stage[4][1][1]]=b.diff(v,edge),b.neg(v)
            edge=expect[q]=v
        c.prove({clk:high},held,expect)
    yield c.result()


def _memory():
    c,b,address,pre,wr,data=_fixture('scratchpad','address:4 precharge write data:4')
    select=c.inv(pre)
    write=c.and_(select,wr)
    sense=c.nor(pre,wr)
    q,cells,words,columns=memory.scratchpad(c,address,data,select,pre,write,sense)
    en=b.neg(c[pre])
    read=b.both(en,b.neg(c[wr]))
    rows=[]
    for i,row in enumerate(cells):
        active=b.both(en,b.equals(c[address],i))
        c.check(words[i],active)
        post=b.when(b.both(active,c[wr]),c[data],[b.var() for _ in row])
        rows.append(post)
        for pair,v in zip(row,post,strict=True):c.pair(pair,v)
    selected=_pick(b,c[address],rows)
    c.check(q,b.when(read,selected))
    for (pos,neg),value,out in zip(columns,selected,q,strict=True):
        c.check([pos,neg],[b.either(c[pre],value),b.either(c[pre],b.neg(value))])
        node,=(g for k,(d,g,s,_),*r in c.fets if k=='n' and d==out and s==c.lo)
        c.held[node]=b.neg(b.both(value,read))
    yield c.finish()


def _alu_oracle(b,op,x,y,imm,mem,status):
    def instruction(a,z,flags):
        cpu=CPU()
        cpu.r[:2]=a,z
        cpu.flags=flags
        cpu.step((opcode<<4)|1)
        return cpu.r[0]|(cpu.flags<<4)
    idle=[0]*4+status
    table=[idle]
    for opcode in range(1,9):
        table.append(_table(b,8,instruction,x,y,status))
    loaded=[b.equals(mem,0),status[1],mem[3],status[3]]
    table.extend([imm+status,y+status,mem+loaded,*([idle]*4)])
    output=_pick(b,op,table)
    return output[:4],output[4:],_table(b,1,lambda o:1<=o<=11,op)[0]


def _pc_oracle(b,pc,op,imm,status):
    def delta(byte,flags):
        cpu=CPU()
        cpu.flags=flags
        cpu.step(byte)
        code=byte>>4
        taken=code==15 or code==13 and flags&1 or code==14 and flags&2
        return cpu.pc%32+32*int(bool(taken))
    off=_table(b,6,delta,imm+op,status)
    return _table(b,8,lambda x,k:x+_signed(k,5),pc,off[:5]),off[5]


def _v7():
    c,b,op,x,y,imm,mem,status,pc=_fixture('id4_alu_pc','opcode:4 a:4 b:4 imm:4 mem:4 flags:4 pc:8')
    c.check(id4_alu(c,op,x,y,imm,mem,status),_alu_oracle(b,*c[[op,x,y,imm,mem,status]]))
    c.check(id4_pc(c,pc,op,imm,status),_pc_oracle(b,*c[[pc,op,imm,status]]))
    yield c.finish()

    c,b,instruction,flags,pc,memory_read=_fixture('id4_execute','instruction:8 flags:4 pc:8 memory_read:4')
    regs=_pins(c,'r0 r1 r2 r3',4)
    outputs=id4_execute(c,instruction,regs,memory_read,flags,pc)
    imm,op=c[instruction[:4]],c[instruction[4:]]
    x,y=(_pick(b,index,c[regs]) for index in (imm[2:],imm[:2]))
    result,status,write=_alu_oracle(b,op,x,y,imm,c[memory_read],c[flags])
    next_pc,taken=_pc_oracle(b,c[pc],op,imm,c[flags])
    target=c.table(2,lambda i:0 if i>>4 in (9,11) else (i>>2)&3,instruction)
    new=[b.when(b.both(write,b.equals(target,i)),result,old) for i,old in enumerate(c[regs])]
    c.check(outputs,[new,status,next_pc,taken,imm,c[regs[0]],b.equals(op,12)])
    yield c.finish()


def verify():
    if not __debug__:raise RuntimeError('assertions disabled')
    groups=(_gates,_routing,_arithmetic,_datapath,_control,_asynchronous,_memory,_v7)
    checks=[result for group in groups for result in group()]
    if len({r['name'] for r in checks})!=len(checks):raise ValueError('duplicate proof')
    return dict(networks=len(checks),phases=sum(r['phases'] for r in checks),checks=checks)


if __name__=='__main__':print(json.dumps(verify()))
