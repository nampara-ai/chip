from functools import reduce
from operator import or_
import json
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


def _word(n,width):
    return [(n>>i)&1 for i in range(width)]


def _signed(n,width):
    sign=1<<(width-1)
    return (n^sign)-sign


def _table(b,width,fn,*columns):
    bits=[]
    mask=[]
    for col in columns:
        col=[col] if isinstance(col,int) else col
        mask.append((len(bits),(1<<len(col))-1))
        bits.extend(col)
    if len(bits)>13:raise ValueError('truth table width')
    values=[fn(*((i>>k)&m for k,m in mask)) for i in range(1<<len(bits))]
    out=[]
    for k in range(width):
        layer=[(v>>k)&1 for v in values]
        for s in bits:
            layer=[b.ite(s,t,f) for f,t in zip(layer[::2],layer[1::2])]
        out.append(layer[0])
    return out


def _pick(b,index,words):
    return [reduce(b.either,(b.both(bit,b.equals(index,i)) for i,bit in enumerate(column)),0)
            for column in zip(*words,strict=True)]


def _when(b,condition,yes,no=None):
    return [b.ite(condition,y,n) for y,n in zip(yes,no if no is not None else [0]*len(yes),strict=True)]


class _Proof(Circuit):
    def __init__(self,name):
        super().__init__(name)
        self.b=Boolean()
        self.labels={}
        self.driven={self.hi:1,self.lo:0}
        self.held={}
        self.old={}
        self.new={}
        self.want={}
        self.latches={}
        self.nor_cells=[]
        self.stages={}
        self.phases_checked=0

    def input(self,name,width=None):
        pins=super().input(name,width)
        _bind(self.driven,pins,self.b.var() if width is None else [self.b.var() for _ in pins])
        for i,p in enumerate(self.ports[name]):self.labels[p]=(name,i)
        return pins

    def inputs_named(self,names):
        return [self.input(k) for k in names.split()]

    def __getitem__(self,pins):
        if isinstance(pins,str):
            return self.old[pins] if pins in self.old else self.driven[pins]
        return [self[p] for p in pins]

    def table(self,width,fn,*pins):
        return _table(self.b,width,fn,*self[pins])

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

    def check(self,pins,values):
        _bind(self.want,pins,values)

    def level(self,pins,values):
        final={}
        _bind(final,pins,values)
        for y,v in final.items():_bind(self.held,self.latches[y],v)
        self.check(pins,values)

    def prove(self,override=None,held=None,expect=None):
        if self.res or self.diodes:raise ValueError('non-switch element')
        for kind,(_,_,_,body),*rest in self.fets:
            if kind not in ('p','n') or body!=(self.hi if kind=='p' else self.lo):
                raise ValueError(('switch',kind,body))
        drivers=dict(self.driven)
        drivers.update(override or {})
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


def _gates():
    c=_Proof('gates')
    b=c.b
    a,y,x,bias=c.inputs_named('a b x bias')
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

    c=_Proof('latches')
    b=c.b
    s,r,enable,write,clear=c.inputs_named('set reset enable write clear')
    data=c.input('data',5)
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

    c=_Proof('edge_triggered')
    b=c.b
    clk,j,k,t,rst,d=c.inputs_named('clk j k t reset data')
    jk=logic.jk(c,j,k,clk,rst)
    toggle=logic.toggle(c,t,clk,rst)
    shift=logic.shift_register(c,t,clk,rst)
    edge=c.dff(d,clk)
    c.update(jk,c.table(1,lambda old,j,k,r:0 if r else (1-k if old else j),jk,j,k,rst)[0])
    c.update(toggle,c.table(1,lambda old,t,r:0 if r else old^t,toggle,t,rst)[0])
    c.update(shift,_when(b,b.neg(c[rst]),c[[t,*shift[:-1]]]))
    c.update(edge,c[d])
    c.prove({clk:1,d:b.neg(c[d])},{c.latches[m]:c.new[q] for q,(m,_) in c.stages.items()},c.new)
    yield c.finish(clk)


def _routing():
    c=_Proof('routing')
    b=c.b
    index=c.input('index',3)
    enable=c.input('enable')
    data=c.input('data',8)
    c.check(ar.multiplexer(c,data,index),c.table(1,lambda v,i:v>>i,data,index)[0])
    c.check(ar.demultiplexer(c,enable,index),c.table(8,lambda v,i:v<<i,enable,index))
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

    c=_Proof('interconnect')
    b=c.b
    cmd=c.input('control',5)
    data=[c.input('d'+str(i),4) for i in range(4)]
    addr=[c.input('a'+str(i),8) for i in range(2)]
    p,q=routing.control_lines(c,cmd)
    c.check([p,q],[c[cmd],c[cmd]])
    c.check(routing.data_bus(c,data,p[:2],p[2]),_when(b,c[cmd[2]],_pick(b,c[cmd[:2]],c[data])))
    c.check(routing.address_bus(c,addr,q[3:4],q[4]),_when(b,c[cmd[4]],_pick(b,c[cmd[3:4]],c[addr])))
    yield c.finish()


def _arithmetic():
    c=_Proof('arithmetic')
    sub,k=c.inputs_named('sub carry')
    x,y=c.input('x',4),c.input('y',4)
    c.check(ar.half_adder(c,x[0],y[0]),c.table(2,lambda x,y:x+y,x[0],y[0]))
    c.check(ar.full_adder(c,x[0],y[0],k),c.table(2,lambda x,y,k:x+y+k,x[0],y[0],k))
    c.check(ar.carry_terms(c,x,y),[c.table(4,lambda x,y:x^y,x,y),c.table(4,lambda x,y:x&y,x,y)])
    summed=c.table(5,lambda x,y,k:x+y+k,x,y,k)
    c.check(ar.ripple_adder(c,x,y,k),[summed[:4],summed[4]])
    difference=c.table(5,lambda x,y,k:x-y-k,x,y,k)
    c.check(ar.subtractor(c,x,y,k),[difference[:4],difference[4]])
    c.check(ar.twos_complement(c,x),c.table(4,lambda x:-x,x))
    c.check(ar.bitwise(c,x,y),[c.table(4,f,x,y) for f in (lambda x,y:x&y,lambda x,y:x|y,lambda x,y:x^y,lambda x,y:~x)])
    def flags(x,y,sub,cin):
        t=-1 if sub else 1
        v=x+t*(y+cin)
        z=_signed(x,4)+t*(_signed(y,4)+cin)
        f=(v>=0 if sub else v>=16,v%16==0,v&8!=0,not -8<=z<=7,v<0)
        return v%16+sum(int(f0)<<i for i,f0 in enumerate(f,4))
    value=c.table(9,flags,x,y,sub,k)
    c.check(ar.arithmetic(c,x,y,sub,k),[value[:4],value[4:]])
    yield c.finish()

    c=_Proof('barrel')
    right,sign,link=c.inputs_named('right signed link')
    n=c.input('amount',3)
    data=c.input('data',4)
    def rotate(v,a,r,width):
        k=(-a if r else a)%width
        return (v<<k)|(v>>(width-k))
    c.check(ar.shifter(c,data,n,right,sign),c.table(4,lambda x,k,r,s:(_signed(x,4) if s else x)>>k if r else x<<k,data,n,right,sign))
    c.check(ar.rotator(c,data,n,right),c.table(4,lambda x,k,r:rotate(x,k,r,4),data,n,right))
    out=c.table(5,lambda x,k,r:rotate(x,k,r,5),data+[link],n,right)
    c.check(ar.rotate_link(c,data,link,n,right),[out[:4],out[4]])
    yield c.finish()

    c=_Proof('bcd_adjust')
    sub,k=c.inputs_named('sub carry')
    digit=c.input('digit',4)
    def decimal(v,carry,sub):
        change=carry or (not sub and v>=10)
        value=v+(-6 if sub else 6)*change
        return value%16+16*change
    value=c.table(5,decimal,digit,k,sub)
    c.check(ar.bcd_adjust(c,digit,k,sub),[value[:4],value[4]])
    value=c.table(5,lambda x,p:decimal(x,p,0),digit,k)
    c.check(ar.bcd_adjust(c,digit,k),[value[:4],value[4]])
    yield c.finish()


def _datapath():
    c=_Proof('alu_feedback')
    b=c.b
    clk,rst,load,store,wb,bypass=c.inputs_named('clk reset load store writeback bypass')
    data=c.input('data',4)
    q,temp,operand,result,carry=dp.alu_path(c,data,load,store,wb,bypass,clk,rst)
    rhs=_when(b,c[bypass],c[data],c[temp])
    total=_table(b,5,lambda x,y:x+y,c[q],rhs)
    c.check([operand,result,carry],[rhs,total[:4],total[4]])
    c.update(q,_when(b,b.neg(c[rst]),_when(b,c[load],_when(b,c[wb],total[:4],c[data]),c[q])))
    c.update(temp,_when(b,b.neg(c[rst]),_when(b,c[store],c[data],c[temp])))
    yield c.finish(clk)

    c=_Proof('register_file')
    b=c.b
    clk,rst,write=c.inputs_named('clk reset write')
    dest,source,index=[c.input(k,2) for k in ('destination','source','index')]
    data=c.input('data',4)
    reads=dp.register_file(c,data,dest,source,index,write,clk,rst)
    words=[list(c.stages)[i:i+4] for i in range(0,16,4)]
    c.check(reads,[_pick(b,c[p],c[words]) for p in (source,index)])
    for i,word in enumerate(words):
        load=b.both(c[write],b.equals(c[dest],i))
        c.update(word,_when(b,b.neg(c[rst]),_when(b,load,c[data],c[word])))
    yield c.finish(clk)

    c=_Proof('memory_registers')
    b=c.b
    clk,rst,read,write,address,bank,page=c.inputs_named('clk reset read write address bank page')
    data,bus=c.input('data',4),c.input('bus',4)
    mdr=dp.memory_data_register(c,bus,data,read,write,clk,rst)
    c.update(mdr,_when(b,b.neg(c[rst]),_when(b,c[read],c[data],_when(b,c[write],c[bus],c[mdr]))))
    registers=dp.address_registers(c,bus,address,bank,page,clk,rst)
    for pins,load in zip(registers,(address,bank,page),strict=True):
        c.update(pins,_when(b,b.neg(c[rst]),_when(b,c[load],c[bus][:len(pins)],c[pins])))
    yield c.finish(clk)

    c=_Proof('program_flow')
    b=c.b
    clk,rst,run,invert,branch,skip=c.inputs_named('clk reset run invert branch skip')
    cond,flags=c.input('condition',3),c.input('flags',5)
    def evaluate(f,i,inv,j,s):
        z,cy,n,v,borrow=_word(f,5)
        passed=(z,cy,n,v,borrow,n^v,(n^v)|z,1)[i]^inv
        return passed+2*(passed&j)+4*(passed&s&(1-j))
    pass_,take,omit=c.table(3,evaluate,flags,cond,invert,branch,skip)
    test,taken,omitted=dp.conditional_branch(c,flags,cond,invert,branch,skip)
    c.check([test,taken,omitted],[pass_,take,omit])
    sel=c.input('select',2)
    seq,imm,ind,top=[c.input(k,6) for k in ('sequential','immediate','indirect','stack_top')]
    target=dp.branch_target(c,seq,imm,ind,top,sel)
    dest=_pick(b,c[sel],[c[imm],c[ind],c[top],c.table(6,lambda x,y:x+y,seq,imm)])
    c.check(target,dest)
    pc,succ,wrap=dp.program_counter(c,target,run,taken,omitted,clk,rst)
    nxt=_table(b,7,lambda v,s:v+1+s,c[pc],omit)
    c.check([succ,wrap],[nxt[:6],nxt[6]])
    c.update(pc,_when(b,b.neg(c[rst]),_when(b,c[run],_when(b,take,dest,nxt[:6]),c[pc])))
    yield c.finish(clk)

    c=_Proof('call_stack')
    b=c.b
    clk,rst,push,pop=c.inputs_named('clk reset push pop')
    address=c.input('address',6)
    pointer,top,empty,full,read=dp.call_stack(c,address,push,pop,clk,rst)
    words=[list(c.stages)[i:i+6] for i in range(2,20,6)]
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
        c.update(word,_when(b,b.neg(c[rst]),_when(b,write,c[address],c[word])))
    yield c.finish(clk)


def _control():
    c=_Proof('instruction_decode')
    clk,rst,load,enable=c.inputs_named('clk reset load enable')
    data=c.input('data',8)
    ir=ctl.instruction_register(c,data,clk,load,rst)
    c.update(ir,_when(c.b,c.b.neg(c[rst]),_when(c.b,c[load],c[data],c[ir])))
    c.check(ctl.instruction_decoder(c,ir[4:],enable),c.table(16,lambda v,e:e<<v,ir[4:],enable))
    yield c.finish(clk)

    c=_Proof('microprogram')
    b=c.b
    clk,rst,run,jump,phase,en,stop=c.inputs_named('clk reset run jump phase enable inhibit')
    target=c.input('target',3)
    pc=ctl.microprogram_counter(c,target,clk,run,jump,rst)
    c.update(pc,c.table(3,lambda x,t,r,j,s:0 if s else t if j else x+r,pc,target,run,jump,rst))
    words=[1,2,4,8,18,36,24,49]
    word=ctl.microcode_rom(c,pc,words,6)
    value=c.table(6,lambda k:words[k],pc)
    c.check(word,value)
    c.check(ctl.control_gates(c,word,phase,en,stop),_when(b,b.both(c[phase],b.both(c[en],b.neg(c[stop]))),value))
    seq=ctl.timing_sequencer(c,clk,run,rst)
    c.update(seq,c.table(4,lambda x,r,s:1 if s else (x<<1)|(x>>3) if r else x,seq,run,rst))
    yield c.finish(clk)

    c=_Proof('interrupt')
    b=c.b
    enable,clk=c.inputs_named('enable clk')
    requests,mask=c.input('requests',4),c.input('enables',4)
    def irq(requests,mask,en):
        active=requests&mask if en else 0
        index=max(0,active.bit_length()-1)
        return (1+index*2+(8<<index)) if active else 0
    v=c.table(7,irq,requests,mask,enable)
    c.check(ctl.interrupt_controller(c,requests,mask,enable),[v[0],v[1:3],v[3:]])
    low,high=ctl.phase_generator(c,clk)
    c.check((low,high),[b.neg(c[clk]),c[clk]])
    for p,x in ((low,b.neg(c[clk])),(high,c[clk])):
        c.check(ctl.clock_distribution(c,p),[x]*4)
    yield c.finish()

    c=_Proof('timer')
    clk,rst,load,run,periodic=c.inputs_named('clk reset load run periodic')
    preset=c.input('preset',4)
    q,tick=ctl.prescaler(c,clk,run,rst,5)
    def divide(q,r,s):
        return 0 if s else 8 if q==4 and r else (q+r)%8
    v=c.table(4,divide,q,run,rst)
    c.update([q,tick],[v[:3],v[3]])
    q,tick=ctl.timer(c,clk,preset,load,run,periodic,rst)
    def countdown(q,n,l,r,p,s):
        if s:return 0
        hit=q==1 and r and not l
        value=n if l or hit and p else max(0,q-r)
        return 16*hit+value
    v=c.table(5,countdown,q,preset,load,run,periodic,rst)
    c.update([q,tick],[v[:4],v[4]])
    yield c.finish(clk)


def _asynchronous():
    c=_Proof('reset_synchronizer')
    b=c.b
    clk,rst=c.inputs_named('clk reset')
    synced=ctl.reset_synchronizer(c,rst,clk)
    old=_when(b,b.neg(c[rst]),[b.var(),b.var()])
    new=_when(b,b.neg(c[rst]),[1,old[0]])
    for high in (0,1):
        state=new if high else old
        expect={synced:b.neg(state[-1])}
        held={}
        for (q,qb),value in zip(c.nor_cells,(new[0],state[0],new[1],state[1]),strict=True):
            _bind(expect,(q,qb),(value,b.neg(value)))
            held[q]=value
        c.prove({clk:high},held,expect)
    yield c.result()

    c=_Proof('ripple_counter')
    b=c.b
    clk,rst=c.inputs_named('clk reset')
    count=ctl.ripple_counter(c,clk,rst)
    old=[b.var() for _ in count]
    value=_table(b,len(count),lambda x,k,r:0 if r else x+k,old,c[clk],c[rst])
    c.check(count,value)
    edge=c[clk]
    for i,v in enumerate(value):
        m=b.both(b.neg(c[rst]),b.ite(edge,v,b.neg(v)))
        for (q,qbar),d in zip(c.nor_cells[2*i:2*i+2],(m,v),strict=True):
            c.held[q]=d
            c.check((q,qbar),(d,b.neg(d)))
        edge=b.neg(v)
    yield c.finish()

    c=_Proof('falling_toggle')
    b=c.b
    clk,rst=c.inputs_named('clk reset')
    count=timing.ripple_counter(c,clk,rst)
    old=[b.var() for _ in count]
    for high in (0,1):
        value=_table(b,len(count),lambda x,r:0 if r else x+high,old,c[rst])
        expect={}
        held={}
        edge=1-high
        for i,(q,v) in enumerate(zip(count,value,strict=True)):
            stage=c.fets[4+20*i:4+20*(i+1)]
            x=stage[0][1][1]
            y=stage[4][1][1]
            assert stage[4][1][0]==q
            held[x]=b.diff(v,edge)
            held[y]=b.neg(v)
            expect[q]=v
            edge=v
        c.prove({clk:high},held,expect)
    yield c.result()


def _memory():
    c=_Proof('scratchpad')
    b=c.b
    address=c.input('address',4)
    pre,wr=c.inputs_named('precharge write')
    data=c.input('data',4)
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
        post=_when(b,b.both(active,c[wr]),c[data],[b.var() for _ in row])
        rows.append(post)
        for (bit,bar),v in zip(row,post,strict=True):
            c.held[bit]=v
            c.check([bit,bar],[v,b.neg(v)])
    selected=_pick(b,c[address],rows)
    c.check(q,_when(b,read,selected))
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
    c=_Proof('id4_alu_pc')
    op,x,y,imm,mem,status=[c.input(k,4) for k in ('opcode','a','b','imm','mem','flags')]
    pc=c.input('pc',8)
    c.check(id4_alu(c,op,x,y,imm,mem,status),_alu_oracle(c.b,*c[[op,x,y,imm,mem,status]]))
    c.check(id4_pc(c,pc,op,imm,status),_pc_oracle(c.b,*c[[pc,op,imm,status]]))
    yield c.finish()

    c=_Proof('id4_execute')
    b=c.b
    instruction=c.input('instruction',8)
    flags,pc,memory_read=c.input('flags',4),c.input('pc',8),c.input('memory_read',4)
    regs=[c.input('r'+str(i),4) for i in range(4)]
    outputs=id4_execute(c,instruction,regs,memory_read,flags,pc)
    imm,op=c[instruction][:4],c[instruction][4:]
    x=_pick(b,imm[2:],c[regs])
    y=_pick(b,imm[:2],c[regs])
    result,status,write=_alu_oracle(b,op,x,y,imm,c[memory_read],c[flags])
    next_pc,taken=_pc_oracle(b,c[pc],op,imm,c[flags])
    target=c.table(2,lambda i:0 if i>>4 in (9,11) else (i>>2)&3,instruction)
    new=[_when(b,b.both(write,b.equals(target,i)),result,old) for i,old in enumerate(c[regs])]
    c.check(outputs,[new,status,next_pc,taken,imm,c[regs[0]],b.equals(op,12)])
    yield c.finish()


def verify():
    if not __debug__:raise RuntimeError('assertions disabled')
    groups=(_gates,_routing,_arithmetic,_datapath,_control,_asynchronous,_memory,_v7)
    checks=[result for group in groups for result in group()]
    if len({r['name'] for r in checks})!=len(checks):raise ValueError('duplicate proof')
    return dict(networks=len(checks),phases=sum(r['phases'] for r in checks),checks=checks)


if __name__=='__main__':print(json.dumps(verify()))
