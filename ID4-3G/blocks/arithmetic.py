from itertools import product
from functools import reduce
from operator import and_,or_,xor
from blocks.core import Circuit,_pins,_outputs

def _transpose(rows,width):
    return [sum(((v>>k)&1)<<i for i,v in enumerate(rows)) for k in range(width)]

class BitParallel:
    def __init__(self,size):
        if size<1:raise ValueError(size)
        self.size=size
        self.lo=0
        self.hi=(1<<size)-1
    def pack(self,values,width):
        if width<1 or len(values)!=self.size:raise ValueError("shape")
        if any(not 0<=x<1<<width for x in values):raise ValueError("range")
        return _transpose(values,width)
    def unpack(self,bits):
        return _transpose([bits] if isinstance(bits,int) else tuple(bits),self.size)
    def inv(self,a):
        return self.hi^a
    def buf(self,a):
        return a
    def and_(self,*args):
        return reduce(and_,args)
    def or_(self,*args):
        return reduce(or_,args)
    def nand(self,*args):
        return self.inv(self.and_(*args))
    def nor(self,*args):
        return self.inv(self.or_(*args))
    def xor(self,a,b):
        return xor(a,b)
    def xnor(self,a,b):
        return self.inv(a^b)
    def mux(self,sel,a,b):
        return (a&self.inv(sel))|(b&sel)
    def aoi(self,a,b,c):
        return self.inv((a&b)|c)
    def oai(self,a,b,c):
        return self.inv((a|b)&c)
    def word(self,values,width):
        return self.pack(values,width)
    def input(self,values,width=1):
        result=self.pack(values,width)
        return result[0] if width==1 else result


def _width(*buses):
    if not buses or not buses[0] or any(len(x)!=len(buses[0]) for x in buses):
        raise ValueError("width")
    return len(buses[0])

def _tree(op,bits,limit=1):
    while len(bits)>limit:
        bits=[op(bits[i],bits[i+1]) if i+1<len(bits) else bits[i] for i in range(0,len(bits),2)]
    return bits

def _reduce(op,bits):
    if not bits:raise ValueError("empty bus")
    return _tree(op,bits)[0]

def multiplexer(c,inputs,select):
    if len(inputs)!=1<<len(select):raise ValueError("multiplexer width")
    for s in select:
        inputs=[c.mux(s,x,y) for x,y in zip(inputs[::2],inputs[1::2])]
    return inputs[0]

def decoder(c,select,enable=None):
    if not select:return [c.hi if enable is None else enable]
    lines=[enable]
    for s in select:
        low=c.inv(s)
        lines=[t if d is None else c.and_(t,d) for t in (low,s) for d in lines]
    return lines

def demultiplexer(c,value,select):
    return decoder(c,select,value)

def encoder(c,bits):
    if len(bits)<2:raise ValueError("encoder width")
    index=[_reduce(c.or_,[b for i,b in enumerate(bits) if i&(1<<k)]) for k in range((len(bits)-1).bit_length())]
    return index,_reduce(c.or_,bits)

def priority_encoder(c,bits):
    if len(bits)<2:raise ValueError("priority width")
    width=(len(bits)-1).bit_length()
    level=[([],b) for b in list(bits)+[c.lo]*((1<<width)-len(bits))]
    while len(level)>1:
        pairs=zip(level[::2],level[1::2])
        level=[([c.mux(vh,a,b) for a,b in zip(lo,hi)]+[vh],c.or_(vl,vh)) for (lo,vl),(hi,vh) in pairs]
    return level[0]

def zero(c,bits):
    return c.inv(_reduce(c.or_,bits))

def magnitude(c,a,b):
    _width(a,b)
    changes=[c.xor(x,y) for x,y in zip(a,b)]
    lt=c.lo
    for different,y in zip(changes,b):
        lt=c.mux(different,lt,y)
    eq=zero(c,changes)
    return lt,eq,c.nor(lt,eq)

def half_adder(c,a,b):
    return c.xor(a,b),c.and_(a,b)

def full_adder(c,a,b,cin):
    p,g=half_adder(c,a,b)
    s,h=half_adder(c,p,cin)
    return s,c.or_(g,h)

def carry_terms(c,a,b):
    _width(a,b)
    return [c.xor(x,y) for x,y in zip(a,b)],[c.and_(x,y) for x,y in zip(a,b)]

def _chain(c,propagate,generate,carry):
    _width(propagate,generate)
    result=[]
    for p,g in zip(propagate,generate):
        result.append(c.xor(p,carry))
        carry=c.or_(g,c.and_(p,carry))
    return result,carry

def ripple_adder(c,a,b,carry=None):
    return _chain(c,*carry_terms(c,a,b),c.lo if carry is None else carry)

def _increment(c,bits,carry):
    result=[]
    for bit in bits:
        value,carry=half_adder(c,bit,carry)
        result.append(value)
    return result,carry

def _steps(c,bits,carry,propagate=lambda x:x):
    for i,bit in enumerate(bits):
        yield bit,c.xor(bit,carry)
        if i+1<len(bits):carry=c.and_(carry,propagate(bit))

def twos_complement(c,a):
    if not a:raise ValueError("empty word")
    return _increment(c,map(c.inv,a),c.hi)[0]

def subtractor(c,a,b,borrow=None):
    diff,carry=ripple_adder(c,a,[c.inv(x) for x in b],c.hi if borrow is None else c.inv(borrow))
    return diff,c.inv(carry)

def bitwise(c,a,b):
    _width(a,b)
    return ([c.and_(x,y) for x,y in zip(a,b)],
            [c.or_(x,y) for x,y in zip(a,b)],
            [c.xor(x,y) for x,y in zip(a,b)],
            [c.inv(x) for x in a])

def _barrel(c,bits,amount,right,wrap,fill):
    n=len(bits)
    if not n:raise ValueError("empty barrel")
    for j,active in enumerate(amount):
        k=1<<j
        def source(i):
            if wrap:return bits[i%n]
            return bits[i] if 0<=i<n else fill
        bits=[c.mux(active,bit,c.mux(right,source(i-k),source(i+k))) for i,bit in enumerate(bits)]
    return bits

def shifter(c,bits,amount,right,arithmetic=None):
    if not bits:raise ValueError("empty barrel")
    fill=c.lo if arithmetic is None else c.and_(right,c.and_(arithmetic,bits[-1]))
    return _barrel(c,bits,amount,right,False,fill)

def rotator(c,bits,amount,right):
    return _barrel(c,bits,amount,right,True,None)

def rotate_link(c,bits,link,amount,right):
    if not bits:raise ValueError("empty barrel")
    rotated=rotator(c,list(bits)+[link],amount,right)
    return rotated[:-1],rotated[-1]

def bcd_adjust(c,digit,carry,subtract=None):
    if len(digit)!=4:raise ValueError("BCD width")
    high=c.and_(digit[3],c.or_(digit[2],digit[1]))
    if subtract is not None:
        add=c.inv(subtract)
        high=c.and_(high,add)
    change=c.or_(carry,high)
    plus=change if subtract is None else c.and_(change,add)
    minus=c.lo if subtract is None else c.and_(change,subtract)
    corrected,_=ripple_adder(c,digit,[c.lo,change,plus,minus])
    return corrected,change

def arithmetic(c,a,b,subtract,carry_in):
    operand=[c.xor(bit,subtract) for bit in b]
    result,carry=ripple_adder(c,a,operand,c.xor(carry_in,subtract))
    sign=result[-1]
    overflow=c.and_(c.xnor(a[-1],operand[-1]),c.xor(a[-1],sign))
    borrow=c.and_(subtract,c.inv(carry))
    return result,(carry,zero(c,result),sign,overflow,borrow)

def flag_latches(c,flags,enable):
    if len(flags)!=5:raise ValueError("flags")
    return tuple(c.latch(value,enable) for value in flags)

def _pack(bits):
    return sum(x<<i for i,x in enumerate(bits))

def _signed(x,w):
    return x-(1<<w) if x>>(w-1)&1 else x

def _reference(a,b,sub,cin,w):
    v=a-b-cin if sub else a+b+cin
    sv=_signed(a,w)+(-1 if sub else 1)*(_signed(b,w)+cin)
    m=1<<w
    y=v%m
    return y,(int(v>=0 if sub else v>=m),int(y==0),y>>(w-1),int(not -m//2<=sv<m//2),int(v<0))

def _shape(x,w,n,r):
    n=(-n if r else n)%w
    return ((x<<n)|(x>>(w-n)))&((1<<w)-1)

def _ports(c,fields):
    for name,bits in fields.items():c.output(name,bits)
    return c

def _vectors(c,rows,reference,*duration):
    for row in rows:
        drive=dict(zip(c.ports,row,strict=True))
        c.test(drive,dict(zip(c.pads,reference(*row),strict=True)),*duration)
    return c

def _ordinary(word):
    return reduce(or_,(i for i in range(word.bit_length()) if word>>i&1),0)

def _table(*widths,limits=None):
    domains=limits or [1<<(width or 1) for width in widths]
    rows=list(product(*map(range,domains)))
    c=BitParallel(len(rows))
    columns=zip(zip(*rows),widths,strict=True)
    return c,rows,[c.pack(values,w) if w else c.input(values) for values,w in columns]

def _compare(c,name,outputs,reference):
    columns=list(zip(*reference,strict=True))
    if len(columns)!=len(outputs):raise AssertionError(name)
    for j,(word,want) in enumerate(zip(outputs,columns)):
        values=c.unpack(word)
        if tuple(values)!=want:
            i=next(k for k,v in enumerate(want) if v!=values[k])
            raise AssertionError((name,j,i,values[i],want[i]))
    return c.size

def _binary_outputs(c,a,b,sub,t):
    y,flags=arithmetic(c,a,b,sub,t)
    total,cy=ripple_adder(c,a,b,t)
    diff,borrow=subtractor(c,a,b,t)
    return [y,*flags,total,cy,diff,borrow,twos_complement(c,a),*magnitude(c,a,b),*bitwise(c,a,b)]

def _binary_reference(a,b,sub,t,width):
    y,flags=_reference(a,b,sub,t,width)
    m=1<<width
    return (y,*flags,(a+b+t)%m,(a+b+t)//m,(a-b-t)%m,int(a-b<t),(-a)%m,int(a<b),int(a==b),int(a>b),a&b,a|b,a^b,(m-1)^a)

def _barrel_reference(x,n,r,m,link,width):
    z=(_signed(x,width) if m else x)>>n if r else x<<n
    return z%(1<<width),_shape(x,width,n,r),_shape(x+(link<<width),width+1,n,r)

def _decimal_reference(x,y,sub,t):
    z=x-y-t if sub else x+y+t
    return z%10,int(not 0<=z<10)

def _encoders(c,x):
    return *encoder(c,x),*priority_encoder(c,x)

def _encoder_reference(a):
    valid=int(bool(a))
    return _ordinary(a),valid,max(0,a.bit_length()-1),valid

def exhaustive():
    checks={}
    for width in (2,3,4):
        c,rows,inputs=_table(width,width,None,None)
        checks[f'binary{width}']=_compare(c,'binary',_binary_outputs(c,*inputs),[_binary_reference(*row,width) for row in rows])
        c,rows,(a,n,r,m,l)=_table(width,3,None,None,None)
        z,j=rotate_link(c,a,l,n,r)
        checks[f'barrel{width}']=_compare(c,'barrel',[shifter(c,a,n,r,m),rotator(c,a,n,r),z+[j]],[_barrel_reference(*row,width) for row in rows])
    c,rows,(x,)=_table(8)
    checks['encoders']=_compare(c,'encoder',_encoders(c,x),[_encoder_reference(a) for a, in rows])
    c,rows,(a,b,sub,t)=_table(4,4,None,None,limits=(10,10,2,2))
    z,flags=arithmetic(c,a,b,sub,t)
    carry=c.mux(sub,flags[0],flags[4])
    checks['decimal']=_compare(c,'decimal',bcd_adjust(c,z,carry,sub),[_decimal_reference(*row) for row in rows])
    return checks

def cases(factory=Circuit):
    c=factory("mux_demux")
    data,select,drive=c.input("data",8),c.input("select",3),c.input("drive")
    c.output("line",multiplexer(c,data,select))
    c.output("lanes",demultiplexer(c,drive,select))
    for k,v in product(range(8),range(2)):
        n=(0x96 if v else 0x69)
        c.test(dict(data=n,select=k,drive=v),dict(line=n>>k&1,lanes=v<<k),ps=5500)
    yield c

    c=factory("binary_decoders")
    enable=c.input("enable")
    widths=dict(row=2,column=2,register=3,opcode=4)
    for name,width in widths.items():
        c.output(name+"_select",decoder(c,c.input(name,width),enable))
    for i in range(18):
        e=int(0<i<=16)
        addresses={name:(3*i+k)%(1<<width) for k,(name,width) in enumerate(widths.items())}
        c.test(dict(addresses,enable=e),{name+"_select":e<<v for name,v in addresses.items()},ps=5500)
    yield c

    c=factory("encoders")
    request=c.input("request",8)
    _outputs(c,"index valid priority any_request",_encoders(c,request))
    yield _vectors(c,[(n,) for n in (0,1,2,4,8,16,32,64,128,3,10,37,90,255)],_encoder_reference)

    c=factory("magnitude_zero")
    a,b=_pins(c,"a b",4)
    _outputs(c,"lt eq gt zero",(*magnitude(c,a,b),zero(c,a)))
    yield _vectors(c,((0,0),(0,1),(1,0),(15,15),(7,8),(8,7),(3,5),(9,9),(14,4),(4,14),(15,0)),
                   lambda x,y:(int(x<y),int(x==y),int(x>y),int(x==0)))

    c=factory("half_full_adders")
    a,b,ci=_pins(c,"a b cin")
    _outputs(c,"half full",(half_adder(c,a,b),full_adder(c,a,b,ci)))
    yield _vectors(c,product(range(2),repeat=3),lambda x,y,t:(x+y,x+y+t),4500)

    pairs=[(0,0,0),(0,0,1),(1,2,1),(3,1,0),(5,6,1),(7,1,0),(8,8,1),(15,0,1),(15,1,0),(15,15,1),(9,7,1),(0,15,1)]
    c=factory("ripple_generate_propagate")
    a,b,ci=c.input("a",4),c.input("b",4),c.input("cin")
    p,g=carry_terms(c,a,b)
    s,co=_chain(c,p,g,ci)
    _ports(c,dict(propagate=p,generate=g,total=s+[co]))
    yield _vectors(c,pairs,lambda x,y,t:(x^y,x&y,x+y+t),10000)

    c=factory("twos_complement_subtractor")
    a,b,borrow=c.input("a",4),c.input("b",4),c.input("borrow_in")
    d,bout=subtractor(c,a,b,borrow)
    _ports(c,dict(negated=twos_complement(c,a),difference=d,borrow=bout))
    vectors=pairs+[(2,9,1),(6,6,0),(4,15,0),(10,11,1),(13,14,0),(12,3,1),(5,12,0),(15,15,0)]
    yield _vectors(c,vectors,lambda x,y,t:((-x)&15,(x-y-t)&15,int(x<y+t)),10000)

    c=factory("bitwise_array")
    _outputs(c,"and or xor not",bitwise(c,*_pins(c,"a b",4)))
    yield _vectors(c,((0,0),(0,15),(15,0),(15,15),(5,10),(9,7),(3,6)),lambda x,y:(x&y,x|y,x^y,15^x),4000)

    c=factory("barrel_shift_rotate")
    data,count=c.input("word",4),c.input("amount",2)
    right,signed,link=_pins(c,"right arithmetic link")
    c.output("shifted",shifter(c,data,count,right,signed))
    c.output("rotated",rotator(c,data,count,right))
    word,carry=rotate_link(c,data,link,count,right)
    c.output("through_link",word+[carry])
    inputs=(((9 if m else 6)^k,k,r,m,(r+m+k)&1) for r,k,m in product(range(2),range(4),range(2)))
    yield _vectors(c,inputs,lambda *args:_barrel_reference(*args,4))

    c=factory("bcd_adjust")
    _outputs(c,"adjusted decimal_flag",bcd_adjust(c,c.input("digit",4),*_pins(c,"carry_or_borrow subtract")))
    for x in range(-10,20):
        negative=int(x<0)
        c.test(dict(digit=x&15,carry_or_borrow=int(x<0 or x>=16),subtract=negative),
               dict(adjusted=x%10,decimal_flag=int(x<0 or x>=10)),ps=10000)
    yield c

    c=factory("alu_flag_latches")
    a,b=_pins(c,"a b",4)
    sub,ci,en=_pins(c,"subtract carry_in enable")
    result,flags=arithmetic(c,a,b,sub,ci)
    stored=flag_latches(c,flags,en)
    names=("carry_link","zero","sign","overflow","borrow")
    _ports(c,dict(result=result,live=flags,**dict(zip(names,stored,strict=True))))
    state={}
    vectors=[(0,0,0,0),(7,1,0,0),(8,8,0,0),(0,1,1,0),(8,1,1,0),(0,15,1,1),(15,0,0,1),(2,1,1,0),(7,8,1,0),(15,15,1,0)]
    for x,y,s,t in vectors:
        value,expected=_reference(x,y,s,t,4)
        pins=dict(a=x,b=y,subtract=s,carry_in=t)
        live=dict(result=value,live=_pack(expected))
        if state:
            c.test(pins,dict(state,**live),ps=12000)
        state=dict(zip(names,expected))
        c.test(dict(pins,enable=1),dict(state,**live),ps=3500)
        c.test(dict(enable=0),dict(state,**live),ps=2000)
    yield c

if __name__=='__main__':print(exhaustive())
