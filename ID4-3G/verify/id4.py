from itertools import product


def pack(words):
    return sum(int(x)<<(4*i) for i,x in enumerate(words))


class CPU:
    def __init__(self):
        self.pc=0
        self.r=[0]*4
        self.flags=0
        self.ram=[0]*16

    def state(self):
        return self.pc,pack(self.r),self.flags,pack(self.ram)

    def step(self,instr):
        if type(instr) is not int or not 0<=instr<=255:raise ValueError(instr)
        op,x=divmod(instr,16)
        d,s=divmod(x,4)
        a,b=self.r[d],self.r[s]
        delta=1
        f=self.flags
        if op in (1,2):
            rhs=b if op==1 else b^15
            result=a+rhs+(op==2)
            ov=(~(a^rhs)&(a^result))&8
            f=(2 if result>=16 else 0)|ov
        elif op==3:result=a&b
        elif op==4:result=a|b
        elif op==5:result=a^b
        elif op==6:result=15^a
        elif op==7:
            result=a<<1
            f=(f&8)|((a&8)>>2)
        elif op==8:
            result=a>>1
            f=(f&8)|((a&1)<<1)
        elif op==9:self.r[0]=x
        elif op==10:self.r[d]=b
        elif op==11:
            d=0
            result=self.ram[x]
        elif op==12:self.ram[x]=self.r[0]
        elif op==15 or op==13 and f&1 or op==14 and f&2:
            delta=x if x<8 else x-16
        if 1<=op<=8 or op==11:
            v=result&15
            self.r[d]=v
            self.flags=(f&10)|int(v==0)|((v&8)>>1)
        self.pc=(self.pc+delta)&255
        return self.state()


def execute(image,cycles):
    rom=bytes(image)
    if not 1<=len(rom)<=256 or type(cycles) is not int or cycles<0:raise ValueError((len(rom),cycles))
    rom=rom.ljust(256,b'\0')
    cpu=CPU()
    for _ in range(cycles):
        yield cpu.step(rom[cpu.pc])


def cases():
    yield 'alu',bytes.fromhex('97 A4 91 11 A8 2A 31 41 51 60 70 80 A6 15 27 32 43 51 64 74 9F AC 97 A8 20 A4 98 10 F0'),28
    yield 'flow',bytes.fromhex('90 D2 10 D2 00 9F 10 E2 00 91 A4 25 D2 00 E2 00 D2 F2 00 00 F0'),21
    wrap=bytearray(256)
    wrap[:4]=bytes.fromhex('F9 E2 00 F0')
    wrap[-7:]=bytes.fromhex('9E C0 9F A4 90 20 F2')
    yield 'wrap',bytes(wrap),14
    yield 'ram',bytes.fromhex('95 C0 9F C7 99 C8 90 B0 A4 B7 11 21 B8 9A A4 B7 11 F0'),19
    yield 'fibonacci',bytes.fromhex('91 A8 90 A6 A8 11 C0 FC'),38
    program=bytearray()
    for addr in range(16):
        program.extend([0x90|(15-addr),0xc0|addr])
    for addr in range(16):
        program.extend([0x90,0xb0|addr])
    yield 'bank',bytes(program)+b'\xf0',65


def reference(a,b,op,flags):
    value=(a+b,a-b,a&b,a|b,a^b,~a,a*2,a//2)[op-1]&15
    sign=lambda x:x-16 if x>=8 else x
    if op<=2:
        carry=(a+b>15) if op==1 else (a>=b)
        signed=sign(a)+sign(b)*(1 if op==1 else -1)
        overflow=not -8<=signed<=7
    else:
        carry=a>>3 if op==7 else a&1 if op==8 else flags>>1&1
        overflow=flags>>3
    return value,int(value==0)+2*carry+4*(value>>3)+8*overflow


def exhaustive():
    total=0
    cpu=CPU()
    for op,rd,rs,a,b,flags in product(range(1,9),range(4),range(4),range(16),range(16),range(16)):
        cpu.r=[1,4,7,12]
        cpu.r[rs]=b
        cpu.r[rd]=a
        cpu.flags=flags
        want=cpu.r.copy()
        want[rd],status=reference(a,cpu.r[rs],op,flags)
        pc=cpu.pc
        cpu.step(16*op+4*rd+rs)
        assert cpu.r==want and cpu.flags==status and cpu.pc==(pc+1)%256
        total+=1
    for op,imm,flags,pc in product(range(12,16),range(16),range(16),[0,255]):
        cpu.pc=pc
        cpu.flags=flags
        before=cpu.r[:]
        memory=cpu.ram[:]
        cpu.step(op*16+imm)
        branch={12:False,13:flags%2,14:flags//2%2,15:True}
        step=((imm+8)%16-8) if branch[op] else 1
        if op==12:memory[imm]=before[0]
        assert cpu.pc==(pc+step)%256 and cpu.flags==flags and cpu.r==before and cpu.ram==memory
        total+=1
    return total


if __name__=='__main__':
    if not __debug__:raise RuntimeError()
    print({name:list(execute(image,n))[-1] for name,image,n in cases()})
    print(exhaustive())
