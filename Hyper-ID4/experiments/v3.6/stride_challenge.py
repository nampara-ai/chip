import ctypes as c
from functools import cache
import json
import random
import subprocess
import sys
from tempfile import TemporaryDirectory

from stride_generate import corpus, write_or_check, HERE

BASE = HERE.parents[1]
sys.path.insert(0,str(BASE/"reference/ID4-3G/verify"))
from id4 import CPU, pack

U = c.c_uint64
MAX = (1<<64)-1


def check(truth, info):
    if not truth:
        raise ValueError(info)


def library():
    with TemporaryDirectory() as tmp:
        lib = tmp+"/challenges.so"
        subprocess.run(["gcc","-O3","-std=c17","-march=native","-Wall","-Wextra","-Wpedantic",
                        "-Werror","-fPIC","-shared",str(HERE/"stride_challenge.c"),
                        "layer4/jit_compiler.c","-ldl","-o",lib],check=True,cwd=BASE)
        obj = c.CDLL(lib)
    obj.load_image.argtypes = c.c_char_p,c.c_uint,c.c_uint
    obj.load_image.restype = c.c_char_p
    obj.query.argtypes = c.POINTER(U),U
    obj.query.restype = obj.intervals.restype = obj.unload_image.restype = None
    obj.intervals.argtypes = U,U,U,U,c.c_uint,c.POINTER(U),c.POINTER(c.c_uint32),c.POINTER(U)
    obj.check_interval_math.restype = U
    tests=obj.check_interval_math()
    check(tests>0,"recursive floor totals")
    print("floor totals",tests,flush=True)
    return obj


def unpack(x,n):
    return [(x>>(4*i))&15 for i in range(n)]


def copy(start):
    cpu=CPU()
    cpu.pc= start[0]
    cpu.r=unpack(start[1],4)
    cpu.flags=start[2]
    cpu.ram=unpack(start[3],16)
    return cpu


def run(cpu, image, count):
    for _ in range(count):
        cpu.step(image[cpu.pc])
    return cpu.state()


def go(cpu, image, target):
    for t in range(1,257):
        cpu.step(image[cpu.pc])
        if cpu.pc==target:
            return t
    raise ValueError("return time")


def query(lib,start,budget):
    st=(U*8)(*start)
    lib.query(st,budget)
    return tuple(st[:4]),tuple(st[4:])


class Model:
    def __init__(self,lib,image,reset,model):
        self.lib,self.image=lib,image
        self.bins,self.slots=model["bins"],model["slots"]
        self.m=16**len(self.slots)
        self.step=model["step"]
        cpu=copy(reset)
        base=go(cpu,image,model["classifier"])
        check(self.x(cpu.ram)==self.step,"zero input stride")
        self.carry=[]
        for slot in self.slots[:-1]:
            probe=copy(reset)
            probe.ram[slot]=15
            self.carry.append(go(probe,image,model["classifier"])-base)
        inputs=model["inputs"]
        truth={}
        for j in range(16**len(inputs)):
            probe=copy(cpu.state())
            key=tuple(unpack(j,len(inputs)))
            for i,v in zip(inputs,key):
                probe.ram[self.slots[i]]=v
            clocks=base+go(probe,image,reset[0])
            truth[key]=clocks<<8|pack([probe.ram[k] for k in self.bins])
        width=16**min(inputs)
        events,ends=[],[]
        for x in range(0,self.m,width):
            value=truth[tuple((x>>(4*i))&15 for i in inputs)]
            if events and events[-1]==value:
                ends[-1]=x+width
            else:
                ends.append(x+width)
                events.append(value)
        self.ends=(U*len(ends))(*ends)
        self.events=(c.c_uint32*len(events))(*events)
        self.limit=max(events)//256+sum(max(0,k) for k in self.carry)
        self.full=[0,0,0]
        last=0
        for end,event in zip(ends,events):
            self.full[0]+=(end-last)*(event>>8)
            self.full[1]+=(end-last)*(event&15)
            self.full[2]+=(end-last)*((event>>4)&15)
            last=end
        self.period=self.full[0]+self.extra(0,self.m)

    def x(self,ram):
        return pack(ram[j] for j in self.slots)

    def extra(self,x,n):
        time=0
        for i,diff in enumerate(self.carry,1):
            d=16**i
            time+=diff*((x%d+n*(self.step%d))//d)
        return time

    def verify(self,start,budget,result,audit):
        x=self.x(copy(start).ram)

        @cache
        def summary(n):
            k,t=divmod(n,self.m)
            out=(U*3)()
            self.lib.intervals(self.m,self.step,x,t,len(self.ends),self.ends,self.events,out)
            price,a,b=[v+k*f for v,f in zip(out,self.full)]
            return price+self.extra(x,n),a%16,b%16

        scalar=copy(start)
        elapsed=0
        for j in range(1,self.m+1 if self.m<=4096 and budget==MAX else 17):
            elapsed+=go(scalar,self.image,start[0])
            observed=tuple((scalar.ram[i]-(start[3]>>(4*i)))%16 for i in self.bins)
            check(self.x(scalar.ram)==(x+j*self.step)%self.m and
                  (elapsed,*observed)==summary(j),("oracle at round",j))
        k=budget//self.period
        lo,hi=k*self.m,(k+1)*self.m
        while lo+1<hi:
            mid=(lo+hi)//2
            if summary(mid)[0]<=budget:
                lo=mid
            else:
                hi=mid
        check(lo>=1 and summary(lo)[0]<=budget<summary(hi)[0],"inverse")
        price,a,b=summary(lo-1)
        cpu=copy(start)
        for j,v in zip(self.slots,unpack(x+(lo-1)*self.step,len(self.slots))):
            cpu.ram[j]=v
        for j,delta in zip(self.bins,(a,b)):
            cpu.ram[j]=(cpu.ram[j]+delta)%16
        check(0<budget-price<2*self.limit,"suffix")
        predicted=run(cpu,self.image,budget-price)
        check(predicted==result,("state",start,budget,predicted,result))
        n,charge,er,ec=audit
        check(summary(n)[0]==charge<=budget-self.limit<summary(n+1)[0],
              ("debit",budget,audit,self.limit,summary(n+1)))
        check(er<=n and ec<=charge,"edge accounting")
        return dict(initial=start,budget=budget,final=result,complete_rounds=lo,
                    complete_clocks=summary(lo)[0],exact_rounds=n,exact_clocks=charge,
                    edge_rounds=er,edge_clocks=ec)


def main():
    pairs=corpus()
    write_or_check("stride_roms.json",[r for r,_ in pairs])
    lib=library()
    rng=random.Random(int(json.loads((HERE/"seeds.json").read_text())["stride"],16))
    checks=[]
    for row,model in pairs:
        image=bytes.fromhex(row["hex"])
        head=row["head"]
        kind=lib.load_image(image,len(image),head).decode()
        initial=run(CPU(),image,head)
        check(initial[0]==head,"reset head")
        item=dict(name=row["name"],planner=kind,scalar=0,queries=[])
        print(row["name"],kind,flush=True)
        states=[initial]
        for _ in range(4):
            states.append((head,initial[1]^(rng.randrange(16)),rng.randrange(16),rng.getrandbits(64)))
        total=0
        for i in range(8):
            start=states[i%len(states)]
            if i>=5:
                start=(head,start[1]^(1<<(4*(i-4))),start[2],start[3])
            cpu=copy(start)
            last=0
            for n in (0,1,29,33,50,77,103,251,1024,2071):
                expected=run(cpu,image,n-last)
                last=n
                result,audit=query(lib,start,n)
                check(expected==result,(row["name"],start,n,expected,result))
                if kind=="unmarked":
                    check(audit==(0,0,0,0),("unmarked audit",audit))
                if n==2071 and not i:
                    total=audit[1]
                item["scalar"]+=1
        item["probe_exact_clocks"]=total
        if kind=="stride":
            check(total>0,"no exact work at reset")
            oracle=Model(lib,image,initial,model)
            item.update(driver=oracle.slots,step=oracle.step,period=oracle.period,
                        carry_coefficients=oracle.carry,intervals=len(oracle.ends),
                        period_delta=[v%16 for v in oracle.full[1:]])
            for i,n in enumerate((oracle.period-1,oracle.period,oracle.period+1,
                                  2**32+177,2**63-1,MAX-1,MAX)):
                start=states[i%len(states)]
                result,audit=query(lib,start,n)
                item["queries"].append(oracle.verify(start,n,result,audit))
        checks.append(item)
    lib.unload_image()
    write_or_check("stride_results.json",checks)
    print("total",len(checks),"scalar",sum(r["scalar"] for r in checks),
          "large",sum(len(r["queries"]) for r in checks))


if __name__=="__main__":
    main()
