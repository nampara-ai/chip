import json
import random
from pathlib import Path
from freeze import HERE, PIN, sha, verify

verify()
seeds=json.loads((HERE/"seeds.json").read_text())
if seeds["manifest"]!=sha(PIN):
    raise ValueError("incorrect seed file")
rng=random.Random(int(seeds["challenge"],16))
cases=[]


def emit(family, desc, code, head):
    if not 1 <= len(code) <= 256 or not 0 <= head < len(code):
        raise ValueError(family)
    cases.append(dict(name=f"probe{len(cases):02d}",family=family,hex=bytes(code).hex(),description=desc,head=head))


def back(pc,target):
    if not -8 <= target-pc < 0:
        raise ValueError("rail")
    return 240+((target-pc)&15)


def digits(preamble, slots, operations, returns):
    rail=returns
    code=list(preamble)
    for i,(slot,ops) in enumerate(zip(slots,operations,strict=True)):
        code += [176+slot,*ops,192+slot]
        if i+1<len(slots):
            code += [210]
        code.append(back(len(code),rail))
        rail=len(code)-1
    return code


for i in range(8):
    slots=rng.sample(range(16),rng.randint(5,13))
    bias=rng.choice(range(1,16,2))
    op=[[rng.choice([17,33]),rng.choice([0,1,2])] for _ in slots]
    j=rng.randrange(1,len(slots))
    op[j]=[82,rng.choice([17,33])]
    init=[144+bias,164,144+rng.randrange(2,15),168]
    emit("permuted","Disjoint shuffled digits with an interior XOR transformation",digits(init,slots,op,4),4)

for i in range(8):
    h=rng.randrange(16)
    slots=rng.sample([x for x in range(16) if x!=h],rng.randint(5,12))
    shift=rng.choice([120,136])
    read=rng.choice(slots)
    pre=[145,172,176+h,168,shift,176+read,rng.choice([50,66,82]),192+h,242,249]
    emit("history","Bounded history with a shuffled driver, tap and shift direction",
         digits(pre,slots,[[19]]*len(slots),9),2)

for i in range(6):
    step=rng.randrange(1,16)
    a,b=rng.sample(range(2,16),2)
    slots=rng.sample(range(16),rng.randint(5,13))
    code=[144+step,164,144+a,168,144+b,172]
    rail=6
    for j,slot in enumerate(slots):
        reset=rng.choice([162,163])
        code += [176+slot,33]
        if j==len(slots)-1:
            code += [226,reset,192+slot]
        else:
            code += [228,reset,192+slot,243,192+slot]
        code.append(back(len(code),rail))
        rail=len(code)-1
    emit("reload","Locally reloaded subtraction with a nonunit step and permuted storage",code,6)

for i in range(6):
    a,b,c,d=rng.sample(range(4),4)
    op=rng.choice([16,32])
    code=[144+rng.randrange(1,16),160+4*d,144+abs(i-3)]
    if d==0:
        code.pop()
    head=len(code)
    for j,cell in enumerate([a,b,c]):
        code.append(op+4*cell+d)
        if j<2:
            code.append(rng.choice([210,226]))
        code.append(back(len(code),head))
    emit("registers","Permuted register arithmetic with variable early exits",code,head)

for i in range(8):
    slots=rng.sample(range(16),9)
    h=slots.pop()
    op=[[17]]*8
    init=[145,164,176+h,168,120,176+slots[0],82,192+h,242,249]
    if i==0:
        init[4]=104
    elif i==1:
        init[7]=192+slots[2]
    elif i==2:
        init[3]=164
    elif i==3:
        op[0]=[226,17]
    elif i==4:
        slots[4]=slots[1]
    elif i==5:
        op[6]=[176+h,17]
    elif i==6:
        op[4]=[18,17]
    else:
        op[6]=[165,17]
    emit("dependencies",["Indefinite auxiliary history","Auxiliary store aliases driver","Prelude changes unit",
         "Stage consults prior carry","Aliased digits","Hidden auxiliary load","Scratch feedthrough",
         "Possible arithmetic guard modification"][i],digits(init,slots,op,9),2)

for i in range(4):
    code=[144+rng.randint(1,15),172,19,176+rng.randrange(16),210,253,23,210,250,27,249]
    emit("dependencies","Embedded RAM load replaces a register digit and conditions a branch",code,2)

for i in range(4):
    slot=rng.randrange(16)
    code=[144+rng.randrange(1,16),172,176+slot,19,rng.choice([96,112,128]),192+slot,210,251,23,249]
    emit("controller","Mixed RAM and register state with a conditional auxiliary update",code,2)

if len({row["hex"] for row in cases})!=len(cases):
    raise ValueError("duplicate")
print(json.dumps(cases,indent=2))
