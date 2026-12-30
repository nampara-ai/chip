from fractions import Fraction
from functools import cache
from itertools import product
from blocks.storage import FuseImage,IdealCapacitor,IdealMemory as Storage
from ledger.network import Circuit,TICK
from ledger.physics import FF,STORAGE,VDD,VM,positive,rational,v7

SRAM_PULL_DOWN=4
SRAM_PULL_UP=1
SRAM_ACCESS=2
SRAM_WRITE=5
DRAM_ACCESS=2

class IdealMemory(Storage):
    def __init__(self,rows,width,capacitance=30):
        super().__init__(rows,width,capacitance,rail=VDD)

def bootstrap_voltage(initial,clock_step,capacitance=10,load=2,matched=True):
    v,dv=map(rational,(initial,clock_step))
    n,p=v7(1,matched=matched),v7(-1,matched=matched)
    coupling=positive(capacitance)*FF
    base=coupling+positive(load)*FF+STORAGE
    low,high=n.threshold,VDD-p.threshold
    def charge(x):
        return base*x+n.cg*max(0,x-low)+p.cg*min(0,x-high)
    target=charge(v)+coupling*dv
    if v< -n.threshold or target<charge(-n.threshold):raise ValueError((v,dv))
    if target<charge(low):return (target+p.cg*high)/(base+p.cg)
    if target>charge(high):return (target+n.cg*low)/(base+n.cg)
    return (target+n.cg*low+p.cg*high)/(base+n.cg+p.cg)

def dram_share(stored,precharged=VM,capacitance=30,bitline=24,matched=True,drive=DRAM_ACCESS):
    cell,bit=map(rational,(stored,precharged))
    gate=v7(1,drive,matched)
    limit=VDD-gate.threshold
    if not 0<=cell<=limit or not 0<=bit<=limit:raise ValueError((cell,bit))
    cs=positive(capacitance)*FF+drive*STORAGE
    cb=positive(bitline)*FF+drive*STORAGE
    return (cs*cell+cb*bit+gate.cg*limit)/(cs+cb+gate.cg)

def nmos_pass(c,source,gate,out=None,drive=1):
    return c.nmos(out or c.node(),gate,source,drive)

def pmos_pass(c,source,gate_bar,out=None,drive=1):
    return c.pmos(out or c.node(),gate_bar,source,drive)

def pull_up(c,out,gate_bar,drive=1):
    return pmos_pass(c,c.hi,gate_bar,out,drive)

def pull_down(c,out,gate,drive=1):
    return nmos_pass(c,c.lo,gate,out,drive)

def cmos_pair(c,gate,out=None,wn=1,wp=1):
    q=out or c.node()
    pull_up(c,q,gate,wp)
    pull_down(c,q,gate,wn)
    return q

def transmission_gate(c,source,enable,out=None,enable_bar=None,drive=1):
    q=out or c.node()
    nmos_pass(c,source,enable,q,drive)
    pmos_pass(c,source,enable_bar or c.inv(enable),q,drive)
    return q

def storage_gate(c,node,drive=1):
    c.mos(1,c.lo,node,c.lo,drive)
    c.mos(-1,c.hi,node,c.hi,drive)
    return node

def bootstrap(c,sample,clock,capacitance=10,load=2):
    gate=storage_gate(c,nmos_pass(c,c.hi,sample))
    c.cap(gate,clock,capacitance)
    c.cap(gate,c.lo,load)
    return gate

def word_lines(c,address,enable,drive=3):
    if not address:raise ValueError(address)
    pairs=[(c.inv(a),a) for a in address]
    @cache
    def match(x,y):
        return c.and_(x,y)
    rows=[]
    for index in range(1<<len(address)):
        terms=[p[index>>j&1] for j,p in enumerate(pairs)]
        while len(terms)>2:
            terms=[match(*terms[i:i+2]) if i+1<len(terms) else terms[i] for i in range(0,len(terms),2)]
        rows.append(cmos_pair(c,c.nand(enable,*terms),wn=drive,wp=drive))
    return rows

def precharge(c,bit,precharge_bar,complement=None,drive=2):
    pull_up(c,bit,precharge_bar,drive)
    if complement is not None:
        pull_up(c,complement,precharge_bar,drive)
        pmos_pass(c,bit,precharge_bar,complement)
    return bit

def write_driver(c,data,write,bit,complement=None,drive=4):
    inv=c.inv(data)
    drive_high=c.nand(data,write)
    drive_low=c.nand(inv,write)
    pull_up(c,bit,drive_high,drive)
    pull_down(c,bit,c.inv(drive_low),drive)
    if complement is not None:
        pull_up(c,complement,drive_low,drive)
        pull_down(c,complement,c.inv(drive_high),drive)
    return bit

def sense_amplifier(c,bit,complement,sense):
    tail=pull_down(c,c.node(),sense,4)
    a,b=c.bus(2)
    for pin,y,other in ((bit,a,b),(complement,b,a)):
        inner=nmos_pass(c,tail,pin,drive=2)
        nmos_pass(c,inner,other,y)
        pull_up(c,y,other)
        pull_up(c,y,sense)
        pull_up(c,inner,sense)
    return c.inv(a),c.inv(b)

def sram_cell(c,word,bit,complement,initial=0):
    if initial not in (0,1):raise ValueError(initial)
    q,qb=c.bus(2)
    for x,y,line in ((q,qb,bit),(qb,q,complement)):
        cmos_pair(c,y,x,wn=SRAM_PULL_DOWN,wp=SRAM_PULL_UP)
        nmos_pass(c,line,word,x,SRAM_ACCESS)
    c.seed(q,initial)
    c.seed(qb,1-initial)
    return q,qb

def scratchpad(c,address,data,select,pre,write,sense,initial=None):
    n=1<<len(address)
    if initial is None:initial=[0]*n
    if not data or len(initial)!=n or any(not 0<=x<1<<len(data) for x in initial):raise ValueError((data,initial))
    words=word_lines(c,address,select)
    pre_bar=c.inv(pre)
    columns=[]
    q=[]
    for d in data:
        a,b=c.bus(2)
        c.cap(a,c.lo,12)
        c.cap(b,c.lo,12)
        precharge(c,a,pre_bar,b,3)
        write_driver(c,d,write,a,b,SRAM_WRITE)
        q.append(sense_amplifier(c,a,b,sense)[0])
        columns.append((a,b))
    cells=[[sram_cell(c,w,a,b,(initial[i]>>j)&1) for j,(a,b) in enumerate(columns)] for i,w in enumerate(words)]
    return q,cells,words,columns

def dynamic_cell(c,write_data,write,read_bit,read,capacitance=12):
    node=nmos_pass(c,write_data,write)
    c.cap(node,c.lo,capacitance)
    discharge=pull_down(c,c.node(),node,2)
    nmos_pass(c,discharge,read,read_bit,2)
    return node

def dynamic_register(c,data,write,pre,read):
    outputs=[]
    gates=[]
    pre_bar=c.inv(pre)
    for d in data:
        line=precharge(c,c.node(),pre_bar)
        c.cap(line,c.lo,10)
        gates.append(dynamic_cell(c,d,write,line,read))
        outputs.append(c.inv(line))
    return outputs,gates

def dram_cell(c,word,bit,capacitance=30,drive=DRAM_ACCESS):
    q=nmos_pass(c,bit,word,drive=drive)
    c.cap(q,c.lo,capacitance)
    return q

def restoring_sense(c,bit,complement,sense):
    high=pull_up(c,c.node(),c.inv(sense),4)
    low=pull_down(c,c.node(),sense,4)
    for x,y in ((bit,complement),(complement,bit)):
        pmos_pass(c,high,y,x,2)
        nmos_pass(c,low,y,x,2)
    return bit,complement

def half_precharge(c,bit,complement,pre):
    pre_bar=c.inv(pre)
    ref=c.node()
    c.resistor(pull_up(c,c.node(),pre_bar,2),ref,300)
    c.resistor(pull_down(c,c.node(),c.inv(pre_bar),2),ref,300)
    for x in (bit,complement):
        transmission_gate(c,ref,pre,x,pre_bar)
    transmission_gate(c,bit,pre,complement,pre_bar)
    return ref

def dram_column(c,address,data,select,pre,write,sense):
    words=word_lines(c,address,select,2)
    bit,complement=c.bus(2)
    for x in (bit,complement):
        c.cap(x,c.lo,24)
    half_precharge(c,bit,complement,pre)
    write_driver(c,data,write,bit,complement)
    restoring_sense(c,bit,complement,sense)
    cells=[dram_cell(c,w,bit) for w in words]
    return bit,complement,cells

def instruction_rom(c,address,select,pre,words,width=8,fuses=False):
    if width<1 or len(words)!=1<<len(address) or any(not 0<=v<1<<width for v in words):raise ValueError((words,width))
    rows=word_lines(c,address,select)
    pre_bar=c.inv(pre)
    q=[]
    for i in range(width):
        line=precharge(c,c.node(),pre_bar)
        c.cap(line,c.lo,12)
        for row,value in zip(rows,words):
            if fuses:
                link=c.node()
                nmos_pass(c,link,row,line)
                if not (value>>i)&1:c.resistor(link,c.lo,60)
            elif not (value>>i)&1:pull_down(c,line,row)
        q.append(c.buf(line))
    return q

def prom(c,address,select,pre,image):
    if not isinstance(image,FuseImage):raise TypeError(image)
    return instruction_rom(c,address,select,pre,image.image(),image.width,True)

def switching_case():
    c=Circuit('pass_and_cmos')
    d,en=c.input('d'),c.input('enable')
    enb=c.inv(en)
    c.output('inv',cmos_pair(c,d),load=2)
    c.output('n',nmos_pass(c,d,en),load=3)
    c.output('p',pmos_pass(c,d,enb),load=3)
    c.output('tg',transmission_gate(c,d,en,enable_bar=enb),load=3)
    for v in (1,0,1,0):
        c.test(dict(d=v,enable=1),dict(inv=1-v,n=(.60,.68) if v else 0,p=1 if v else (.32,.40),tg=v),180)
    return c

def load_case():
    c=Circuit('active_loads')
    a,b=c.input('pull_up'),c.input('pull_down')
    out=pull_up(c,c.node(),c.inv(a))
    pull_down(c,out,b)
    c.output('line',out,load=12)
    for v in (1,0,1,0):
        c.test(dict(pull_up=v,pull_down=1-v),dict(line=v),120)
        c.test(dict(pull_up=0,pull_down=0),dict(line=v),300)
    return c

def bilateral_case():
    c=Circuit('transmission_gate')
    a,b=c.bus(2)
    transmission_gate(c,a,c.input('link'),b)
    for node,label in ((a,'a'),(b,'b')):
        c.output(label,node,load=12)
        transmission_gate(c,c.input(label+'_data'),c.input(label+'_enable'),node)
    for side,d in product((0,1),repeat=2):
        c.test(dict(a_enable=1,b_enable=1,a_data=d,b_data=1-d,link=0),dict(a=d,b=1-d),120)
        c.test(dict(a_enable=1-side,b_enable=side),dict(a=d,b=1-d),120)
        c.test(dict(link=1),dict(a=d^side,b=d^side),180)
        c.test(dict(link=0),dict(a=d^side,b=d^side),120)
    return c

def charge_case():
    c=Circuit('gate_charge')
    d,en=c.input('d'),c.input('sample')
    q=storage_gate(c,transmission_gate(c,d,en),4)
    c.output('q',q)
    c.output('bar',c.inv(q))
    for data in (1,0):
        held=dict(q=data,bar=1-data)
        c.test(dict(d=data,sample=1),held,220)
        c.test(dict(sample=0),held,120)
        c.test(dict(d=1-data),held,3000)
    return c

def divider_case():
    c=Circuit('capacitive_coupling')
    a,b=c.bus(2)
    c.cap(a,c.input('l'),7)
    c.cap(a,b,3)
    c.cap(b,c.input('r'),40)
    c.cap(a,c.lo,11)
    c.cap(b,c.lo,30)
    c.output('a',a)
    c.output('b',b)
    for l,r in ((0,0),(1,0),(1,1),(0,1),(0,0),(1,1)):
        x=Fraction(7*73*l+3*40*r,21*73-9)
        y=Fraction(40*21*r+3*7*l,21*73-9)
        c.test(dict(l=l,r=r),dict(a=(float(x)-1e-9,float(x)+1e-9),b=(float(y)-1e-9,float(y)+1e-9)),100)
    return c

def bootstrap_case():
    c=Circuit('bootstrap')
    c.output('gate',bootstrap(c,c.input('sample'),c.input('clock')))
    for _ in range(4):
        c.test({'sample':1},{'gate':(.59,.66)},260)
        c.test({'sample':0},{'gate':(.57,.67)},100)
        c.test({'clock':1},{'gate':(1.20,1.47)},180)
        c.test({'clock':0},{'gate':(.57,.67)},100)
    return c

def sense_case():
    c=Circuit('sense_amplifier')
    pair=c.bus(2)
    for pin,bit in zip(('d','db'),pair):
        c.resistor(bit,c.hi,600)
        c.resistor(bit,c.lo,1200)
        c.resistor(bit,c.input(pin),7200)
        c.cap(bit,c.lo,12)
    a,b=sense_amplifier(c,*pair,c.input('sense'))
    c.output('y',a)
    c.output('yb',b)
    c.output('bl',pair[0])
    c.output('blb',pair[1])
    for value in (0,1,0,1):
        levels=((.630,.633),(.683,.686))
        c.test(dict(d=value,db=1-value,sense=0),dict(y=0,yb=0,bl=levels[value],blb=levels[1-value]),150)
        c.test(dict(sense=1),dict(y=value,yb=1-value),160)
    return c

def dynamic_case():
    c=Circuit('dynamic_register_3t')
    q,gates=dynamic_register(c,c.input('d',4),c.input('write'),c.input('pre'),c.input('read'))
    c.output('q',q,load=1)
    for j,node in enumerate(gates):c.output('storage'+str(j),node)
    for data in (0,15,5,10,3,12):
        held={'storage'+str(i):(.52,.74) if data>>i&1 else (-.13,.10) for i in range(4)}
        c.test(dict(d=data,pre=1,write=1,read=0),dict(q=0),750*TICK)
        c.test(dict(write=0),held,250*TICK)
        c.test(dict(d=15-data),held,3000*TICK)
        for _ in range(2):
            c.test(dict(pre=0),dict(q=0),135*TICK)
            c.test(dict(read=1),dict(q=data,**held),615*TICK)
            c.test(dict(read=0,pre=1),dict(q=0),250*TICK)
    return c

def sram_case():
    c=Circuit('sram_scratchpad_16x4')
    address=c.input('addr',4)
    d=c.input('d',4)
    select,pre,write,sense=[c.input(k) for k in ('select','pre','write','sense')]
    q,cells,lines,bl=scratchpad(c,address,d,select,pre,write,sense)
    c.output('q',q,load=1)
    c.output('wl',lines)
    c.output('bl',[b for b,_ in bl])
    c.output('blb',[b for _,b in bl])
    c.output('storage',[a for row in cells for a,_ in row])
    state=[0]*16
    def expect(**extra):
        return dict(extra,storage=sum(word<<(4*i) for i,word in enumerate(state)))
    def prepare(i,v):
        c.test(dict(addr=i,d=v,pre=1,write=0,select=0,sense=0),expect(wl=0,bl=15,blb=15,q=0),180*TICK)
        c.test(dict(pre=0),expect(wl=0),90*TICK)
    def put(i,v):
        prepare(i,v)
        c.test(dict(write=1),expect(wl=0,bl=v,blb=v^15),135*TICK)
        state[i]=v
        c.test(dict(select=1),expect(wl=1<<i,bl=v,blb=v^15),300*TICK)
        c.test(dict(select=0),expect(wl=0),165*TICK)
        c.test(dict(write=0),expect(wl=0),130*TICK)
    def get(i):
        v=state[i]
        prepare(i,15-v)
        c.test(dict(select=1),expect(wl=1<<i,bl=v,blb=v^15),330*TICK)
        c.test(dict(sense=1),expect(wl=1<<i,q=v),190*TICK)
        c.test(dict(select=0),expect(wl=0,q=v),210*TICK)
    for i in range(16):put(i,(i*7+5)%16)
    for i in reversed(range(16)):get(i)
    for i in (0,5,10,15):
        put(i,state[i]^15)
        get(i)
    return c

def dram_case():
    c=Circuit('dram_1t1c')
    addr=c.input('addr',2)
    d=c.input('d')
    select,pre,write,sense=[c.input(k) for k in ('select','pre','write','sense')]
    bit,bar,cells=dram_column(c,addr,d,select,pre,write,sense)
    c.output('bit',bit)
    c.output('bar',bar)
    for i,node in enumerate(cells):c.output('cell'+str(i),node)
    state=[0]*len(cells)
    def stored():
        return {'cell'+str(i):(.53,.70) if v else (-.1,.12) for i,v in enumerate(state)}
    def prepare(addr,data):
        c.test(dict(addr=addr,d=data,pre=1,select=0,write=0,sense=0),dict(bit=(.46,.54),bar=(.46,.54),**stored()),345*TICK)
        c.test(dict(pre=0),dict(bit=(.46,.54),bar=(.46,.54),**stored()),80*TICK)
    for addr,v in ((0,1),(1,0),(2,1),(3,1),(0,0),(1,1)):
        prepare(addr,v)
        c.test(dict(write=1),dict(bit=v,bar=1-v,**stored()),135*TICK)
        state[addr]=v
        c.test(dict(select=1),dict(bit=v,bar=1-v,**stored()),250*TICK)
        c.test(dict(select=0),dict(bit=v,bar=1-v,**stored()),110*TICK)
        c.test(dict(write=0),dict(bit=v,bar=1-v,**stored()),80*TICK)
        prepare(addr,1-v)
        partial=stored()
        shared=(.53,.64) if v else (.18,.34)
        partial['cell'+str(addr)]=shared
        c.test(dict(select=1),dict(bit=shared,bar=(.46,.54),**partial),180*TICK)
        c.test(dict(sense=1),dict(bit=v,bar=1-v,**stored()),205*TICK)
        c.test(dict(select=0),dict(bit=v,bar=1-v,**stored()),110*TICK)
        c.test(dict(sense=0),dict(bit=v,bar=1-v,**stored()),80*TICK)
    return c

def rom_case(fuses=False):
    c=Circuit('prom_fuse_8x8' if fuses else 'mask_rom_8x8')
    addr=c.input('addr',3)
    select,pre=c.input('select'),c.input('pre')
    data=(0x90,0xa4,0x91,0xa8,0x16,0xa9,0xff,0xf0)
    if fuses:
        image=FuseImage(8,8)
        for i,v in enumerate(data):image.pulse(i,v)
        q=prom(c,addr,select,pre,image)
    else:q=instruction_rom(c,addr,select,pre,data)
    c.output('q',q,load=1)
    for i in (0,1,2,3,4,5,6,7,4,1,0,7):
        c.test(dict(addr=i,pre=1,select=0),dict(q=255),300*TICK)
        c.test(dict(pre=0),dict(q=255),120*TICK)
        c.test(dict(select=1),dict(q=data[i]),435*TICK)
        c.test(dict(select=0),dict(q=data[i]),145*TICK)
    return c

def cases():
    yield switching_case()
    yield bilateral_case()
    yield load_case()
    yield divider_case()
    yield charge_case()
    yield bootstrap_case()
    yield sense_case()
    yield dynamic_case()
    yield dram_case()
    yield sram_case()
    yield rom_case()
    yield rom_case(True)
