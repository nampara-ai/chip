from itertools import product
from functools import reduce
from operator import and_,or_,xor
from blocks.core import Circuit

class BitParallel:
    def __init__(self,size):
        if size<1:raise ValueError(size)
        self.size=size
        self.lo=0
        self.hi=(1<<size)-1
    def pack(self,values,width):
        if width<1 or len(values)!=self.size:raise ValueError("shape")
        if any(not 0<=x<1<<width for x in values):raise ValueError("range")
        return [sum(((v>>k)&1)<<i for i,v in enumerate(values)) for k in range(width)]
    def unpack(self,bits):
        if isinstance(bits,int):bits=[bits]
        return [sum(((v>>i)&1)<<k for k,v in enumerate(bits)) for i in range(self.size)]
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


def _width(a,b):
    if not a or len(a)!=len(b):raise ValueError("arithmetic width")
    return len(a)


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

def twos_complement(c,a):
    if not a:raise ValueError("empty word")
    result=[]
    carry=c.hi
    for bit in a:
        v,carry=half_adder(c,c.inv(bit),carry)
        result.append(v)
    return result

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
    sv=_signed(a,w)-_signed(b,w)-cin if sub else _signed(a,w)+_signed(b,w)+cin
    m=1<<w
    y=v%m
    return y,(int(v>=0 if sub else v>=m),int(y==0),y>>(w-1),int(not -m//2<=sv<m//2),int(v<0))

def _shape(x,w,n,r):
    n=(-n if r else n)%w
    return ((x<<n)|(x>>(w-n)))&((1<<w)-1)

def _ports(c,fields):
    for name,bits in fields.items():c.output(name,bits)
    return c

def _tests(c,ports,targets,rows,ps=8000):
    for input_,output in rows:
        c.test(dict(zip(ports,input_,strict=True)),dict(zip(targets,output,strict=True)),ps)
    return c

def _ordinary(word):
    return reduce(or_,(i for i in range(word.bit_length()) if word>>i&1),0)

def _table(**ports):
    rows=list(product(*(range(1<<w) for w in ports.values())))
    c=BitParallel(len(rows))
    return c,rows,[c.input(column,w) for column,w in zip(zip(*rows),ports.values())]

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

def exhaustive():
    checks={}
    for width in (2,3,4):
        c,rows,inputs=_table(a=width,b=width,sub=1,t=1)
        checks[f'binary{width}']=_compare(c,'binary',_binary_outputs(c,*inputs),[_binary_reference(*row,width) for row in rows])
        c,rows,(a,n,r,m,l)=_table(a=width,n=3,r=1,m=1,l=1)
        z,j=rotate_link(c,a,l,n,r)
        checks[f'barrel{width}']=_compare(c,'barrel',[shifter(c,a,n,r,m),rotator(c,a,n,r),z+[j]],[_barrel_reference(*row,width) for row in rows])
    c,rows,(x,)=_table(word=8)
    checks['encoders']=_compare(c,'encoder',[*encoder(c,x),*priority_encoder(c,x)],[
        (_ordinary(a),int(bool(a)),max(0,a.bit_length()-1),int(bool(a))) for a, in rows])
    rows=list(product(range(10),range(10),range(2),range(2)))
    c=BitParallel(len(rows))
    a,b,sub,t=[c.input(col,w) for col,w in zip(zip(*rows),(4,4,1,1))]
    z,flags=arithmetic(c,a,b,sub,t)
    carry=c.mux(sub,flags[0],flags[4])
    checks['decimal']=_compare(c,'decimal',bcd_adjust(c,z,carry,sub),[_decimal_reference(*row) for row in rows])
    return checks

def cases(factory=Circuit):
    c=factory("mux_demux")
    data=c.input("data",8)
    select=c.input("select",3)
    drive=c.input("drive")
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
    index,valid=encoder(c,request)
    priority,any_request=priority_encoder(c,request)
    _ports(c,dict(index=index,valid=valid,priority=priority,any_request=any_request))
    for n in [0,1,2,4,8,16,32,64,128,3,10,37,90,255]:
        c.test(dict(request=n),dict(index=_ordinary(n),valid=int(bool(n)),priority=max(0,n.bit_length()-1),any_request=int(bool(n))))
    yield c

    c=factory("magnitude_zero")
    a,b=c.input("a",4),c.input("b",4)
    lt,eq,gt=magnitude(c,a,b)
    _ports(c,dict(lt=lt,eq=eq,gt=gt,zero=zero(c,a)))
    for x,y in ((0,0),(0,1),(1,0),(15,15),(7,8),(8,7),(3,5),(9,9),(14,4),(4,14),(15,0)):
        c.test(dict(a=x,b=y),dict(lt=int(x<y),eq=int(x==y),gt=int(x>y),zero=int(x==0)))
    yield c

    c=factory("half_full_adders")
    a,b,ci=c.input("a"),c.input("b"),c.input("cin")
    h,hc=half_adder(c,a,b)
    s,co=full_adder(c,a,b,ci)
    _ports(c,dict(half=[h,hc],full=[s,co]))
    yield _tests(c,("a","b","cin"),("half","full"),(((x,y,t),(x+y,x+y+t)) for x,y,t in product(range(2),repeat=3)),4500)

    pairs=[(0,0,0),(0,0,1),(1,2,1),(3,1,0),(5,6,1),(7,1,0),(8,8,1),(15,0,1),(15,1,0),(15,15,1),(9,7,1),(0,15,1)]
    c=factory("ripple_generate_propagate")
    a,b,ci=c.input("a",4),c.input("b",4),c.input("cin")
    p,g=carry_terms(c,a,b)
    s,co=_chain(c,p,g,ci)
    _ports(c,dict(propagate=p,generate=g,total=s+[co]))
    yield _tests(c,("a","b","cin"),("propagate","generate","total"),(((x,y,t),(x^y,x&y,x+y+t)) for x,y,t in pairs),10000)

    c=factory("twos_complement_subtractor")
    a,b,borrow=c.input("a",4),c.input("b",4),c.input("borrow_in")
    d,bout=subtractor(c,a,b,borrow)
    _ports(c,dict(negated=twos_complement(c,a),difference=d,borrow=bout))
    vectors=pairs+[(2,9,1),(6,6,0),(4,15,0),(10,11,1),(13,14,0),(12,3,1),(5,12,0),(15,15,0)]
    yield _tests(c,("a","b","borrow_in"),("negated","difference","borrow"),
                 (((x,y,t),((-x)&15,(x-y-t)&15,int(x<y+t))) for x,y,t in vectors),10000)

    c=factory("bitwise_array")
    a,b=c.input("a",4),c.input("b",4)
    _ports(c,dict(zip(("and","or","xor","not"),bitwise(c,a,b))))
    yield _tests(c,("a","b"),("and","or","xor","not"),
        (((x,y),(x&y,x|y,x^y,15^x)) for x,y in ((0,0),(0,15),(15,0),(15,15),(5,10),(9,7),(3,6))),4000)

    c=factory("barrel_shift_rotate")
    data=c.input("word",4)
    count=c.input("amount",2)
    right=c.input("right")
    signed=c.input("arithmetic")
    link=c.input("link")
    c.output("shifted",shifter(c,data,count,right,signed))
    c.output("rotated",rotator(c,data,count,right))
    word,carry=rotate_link(c,data,link,count,right)
    c.output("through_link",word+[carry])
    for r,k,m in product(range(2),range(4),range(2)):
        x=(9 if m else 6)^k
        j=(r+m+k)&1
        shift=(_signed(x,4) if m else x)>>k if r else x<<k
        c.test(dict(word=x,amount=k,right=r,arithmetic=m,link=j),
               dict(shifted=shift&15,rotated=_shape(x,4,k,r),through_link=_shape(x+(j<<4),5,k,r)))
    yield c

    c=factory("bcd_adjust")
    digit=c.input("digit",4)
    carry=c.input("carry_or_borrow")
    sub=c.input("subtract")
    adjusted,carry_out=bcd_adjust(c,digit,carry,sub)
    _ports(c,dict(adjusted=adjusted,decimal_flag=carry_out))
    for x in range(-10,20):
        negative=int(x<0)
        c.test(dict(digit=x&15,carry_or_borrow=int(x<0 or x>=16),subtract=negative),
               dict(adjusted=x%10,decimal_flag=int(x<0 or x>=10)),ps=10000)
    yield c

    c=factory("alu_flag_latches")
    a,b=c.input("a",4),c.input("b",4)
    sub,ci,en=c.input("subtract"),c.input("carry_in"),c.input("enable")
    result,flags=arithmetic(c,a,b,sub,ci)
    stored=flag_latches(c,flags,en)
    names=("carry_link","zero","sign","overflow","borrow")
    _ports(c,dict(result=result,live=flags))
    for k,v in zip(names,stored):c.output(k,v)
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
