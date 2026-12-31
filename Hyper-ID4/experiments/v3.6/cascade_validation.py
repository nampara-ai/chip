import ast
from collections import Counter
from functools import cache
from hashlib import sha256
import json
from math import gcd
import os
from pathlib import Path
import random
from struct import Struct
import subprocess
import sys
from tempfile import TemporaryDirectory

from freeze import BASE, HERE, sha, verify


sys.path.insert(0, str(BASE/'reference/ID4-3G'))
from verify.id4 import CPU


LIMIT = (1<<64)-1
WITNESS = '91ac17b013c0e2fcb113c1e2fbb213c2e2fbb3515213c3fa'
KNOWN = {'timer':('reload',6), 'mix32':('history',2), 'counter12':('registers',3),
         'c12_down':('borrow',3), 'witness':('witness',3)}
JIN = Struct('=5Q')
JOUT = Struct('=6Q')
CIN = Struct('=7Q')
COUT = Struct('=13Q')
SAN = ['-O1','-g','-fsanitize=address,undefined','-fno-omit-frame-pointer',
       '-fno-sanitize-recover=all','-fno-pie','-no-pie']
ENV = dict(os.environ, ASAN_OPTIONS='detect_leaks=0:halt_on_error=1',
           UBSAN_OPTIONS='halt_on_error=1:print_stacktrace=1', OMP_NUM_THREADS='1')


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def get(x, i):
    return (x >> (4*i)) & 15


def put(x, i, digit):
    check(0<=digit<16, 'digit')
    return x ^ ((get(x,i)^digit)<<(4*i))


def scalar(code, start, clocks):
    ram, regs, pc, flags = start
    cpu = CPU()
    cpu.ram = [get(ram,i) for i in range(16)]
    cpu.r = [get(regs,i) for i in range(4)]
    cpu.pc, cpu.flags = pc, flags
    for _ in range(clocks):
        cpu.step(code[cpu.pc])
    pc, regs, flags, ram = cpu.state()
    return ram,regs,pc,flags


@cache
def power(step, mask, x, bit):
    if not bit:
        y = ((x^mask)+step)%16
        return y,int(y==0)
    y,a = power(step,mask,x,bit-1)
    z,b = power(step,mask,y,bit-1)
    return z,a+b


def change(x,n,step,branch,mask):
    if mask:
        sent = 0
        while n:
            bit = n & -n
            x,amount = power(step,mask,x,bit.bit_length()-1)
            sent += amount
            n -= bit
        return x,sent
    laps,y = divmod(x+step*n,16)
    if branch==14:
        return y,laps if step>0 else n+laps
    if branch==0:
        return y,-laps
    g = gcd(16,step)
    if x%g:
        return y,0
    m = 16//g
    first = ((-x//g)*pow(step//g,-1,m)-1)%m+1
    return y,(n+m-first)//m


class Model:
    def __init__(self,name,family,code,head):
        self.name,self.family,self.code,self.head = name,family,code,head
        self.initial = scalar(code,(0,0,0,0),head)
        self.memory = family not in ('registers','borrow')
        self.field = 0 if self.memory else 1
        self.history = 4 if family=='history' else 1
        self.slots,self.stages = [],[]
        self.guards = set()
        regs = self.initial[1]
        check(self.initial[2]==head, name)
        if family in ('registers','borrow'):
            stride = 3 if family=='registers' else 2
            for i in range(head,len(code),stride):
                op = code[i]
                self.slots.append((op>>2)&3)
                self.guards.add(op&3)
                delta = get(regs,op&3)*(1 if op>>4==1 else -1)
                branch = 0 if family=='borrow' else code[i+1]>>4
                self.stages.append((delta,branch,0))
        elif family=='witness':
            self.slots = [0,1,2,3]
            self.guards = {1,2,3}
            check(regs==0x1011, 'witness seed')
        elif family=='reload':
            self.guards = {1,2,3}
            self.step = get(regs,1)
            for i in range(head,len(code),8):
                self.slots.append(code[i]&15)
                self.stages.append(get(regs,code[i+3]&3))
        elif family=='permuted':
            self.guards = {1,2}
            for i in range(head,len(code),6):
                self.slots.append(code[i]&15)
                xor = code[i+1]==0x52
                delta = get(regs,1)*(1 if code[i+1+xor]==17 else -1)
                self.stages.append((delta,13,get(regs,2) if xor else 0))
        elif family=='history':
            self.guards = {code[head+9]&3}
            self.slots = [code[i]&15 for i in range(head+8,len(code),5)]
            self.tap = self.slots.index(code[head+3]&15)
            self.aux = code[head]&15
            self.shift = code[head+2]
            self.logic = code[head+4]>>4
            check(self.aux not in self.slots and self.logic in (3,4,5) and self.shift in (120,136), name)
        else:
            raise ValueError(family)
        check(len(set(self.slots))==len(self.slots)>=2,name)

    def summary(self,word,n):
        count,price = n,0
        last = len(self.slots)-1
        if self.family=='history':
            price = 8*n
        if self.family=='registers':
            price = n
        for i,slot in enumerate(self.slots):
            if not count:
                break
            x = get(word,slot)
            if self.family=='history':
                price += count*(5-(i==last))
                count,y = divmod(x+count,16)
            elif self.family=='witness':
                price += count*(5+(i==last))
                if i==last:
                    y = x if x&1 else (x+2*count)%16
                else:
                    count,y = divmod(x+count,16)
            elif self.family=='reload':
                reset = self.stages[i]
                step = self.step
                first = x//step+1
                price += 5*count
                if count<first:
                    y,count = x-step*count,0
                else:
                    laps,within = divmod(count-first,reset//step+1)
                    y,count = reset-step*within,1+laps
                price += (1 if i==last else 2)*count
            else:
                cost = 6 if self.family=='permuted' else 2
                price += count*(cost-(i==last and self.family!='borrow'))
                y,count = change(x,count,*self.stages[i])
            word = put(word,slot,y)
        return word,price

    def memo(self,ram,n):
        packed = sum(get(ram,j)<<(4*i) for i,j in enumerate(self.slots))
        val = get(ram,self.aux)
        for j in range(max(0,n-4),n):
            prev = (2*val)%16 if self.shift==120 else val//2
            tap = get(packed+j,self.tap)
            val = (tap&prev,tap|prev,tap^prev)[self.logic-3]
        return val

    def endpoint(self,start,budget):
        word = start[self.field]
        n = 0
        for bit in reversed(range(budget.bit_length())):
            m = n+(1<<bit)
            if self.summary(word,m)[1]<=budget:
                n = m
        check(self.summary(word,n)[1]<=budget<self.summary(word,n+1)[1],self.name)
        before = max(0,n-1)
        driver,spent = self.summary(word,before)
        tmp = list(start)
        tmp[self.field] = driver
        if self.family=='history':
            tmp[0] = put(tmp[0],self.aux,self.memo(word,before))
        check(0<=budget-spent<=512, (self.name,budget,spent))
        state = scalar(self.code,tmp,budget-spent)
        rounds = max(0,n-self.history)
        debit = self.summary(word,rounds)[1]
        check(budget-debit<=8192, (self.name,budget,debit))
        return state+(rounds,debit,budget-debit)

    def starts(self,rng):
        yield self.initial
        for v in range(16):
            ram = rng.getrandbits(64)
            regs = self.initial[1]
            for i in set(range(4))-self.guards:
                regs = put(regs,i,rng.randrange(16))
            s = [ram,regs,self.head,v]
            for i in self.slots:
                s[self.field] = put(s[self.field],i,v)
            yield tuple(s)
        for v in range(8):
            regs = self.initial[1]
            for i in set(range(4))-self.guards:
                regs = put(regs,i,rng.randrange(16))
            yield rng.getrandbits(64),regs,self.head,rng.randrange(16)


def models():
    challenge = json.loads((HERE/'challenge.json').read_text())
    check(challenge==json.loads(subprocess.check_output([sys.executable,'-B',HERE/'challenge.py'])),
          'replay of challenge generation')
    families = ('permuted','history','reload','registers')
    cases = [Model(r['name'],r['family'],bytes.fromhex(r['hex']),r['head'])
             for r in challenge if r['family'] in families]
    check(Counter(m.family for m in cases)==dict(zip(families,(8,8,6,6))),'challenge coverage')
    archived = json.loads((HERE.parent/'v3.5/roms.json').read_text())|{'witness':WITNESS}
    for name,(family,head) in KNOWN.items():
        cases.append(Model(name,family,bytes.fromhex(archived[name]),head))
    return cases


def build(binary,artifact=None,sanitize=False):
    flags = SAN if sanitize else ['-O3','-march=native']
    if artifact:
        flags = [*flags,f'-DCASCADE_ARTIFACT="{artifact}"']
    subprocess.run(['gcc','-std=c17','-Wall','-Wextra','-Wpedantic','-Werror','-I.',
                    *flags,HERE/'cascade_validation.c','-ldl','-o',binary],cwd=BASE,check=True)


def execute(binary,model,mode,data=b''):
    cmd = [binary,model.code.hex(),str(model.head),mode]
    return subprocess.run(cmd,input=data,capture_output=True,env=ENV,timeout=90,check=True).stdout


def cases(model):
    rng = random.Random(model.code)
    starts = list(model.starts(rng))
    check(len(starts)==len(set(starts))==25,model.name)
    return starts


def full_jit(exe,models):
    digest = sha256()
    nfull,total,scalar_checks = 0,0,0
    for model in models:
        requests,answers = bytearray(),bytearray()
        stats = Counter()
        def add(start,clocks,header,setup,kind):
            y = model.endpoint(header,clocks-setup)[:6]
            check(0<y[5]<=clocks-setup and 0<y[4]<y[5], (model.name,start,clocks,y))
            requests.extend(JIN.pack(*start,clocks))
            answers.extend(JOUT.pack(*y))
            stats[kind] += 1
            stats['maximum'] += clocks==LIMIT
        rng = random.Random(model.code)
        for i,start in enumerate(cases(model)):
            for t in (0,37,197,273+13*i):
                predicted = model.endpoint(start,t)[:4]
                check(predicted==scalar(model.code,start,t),(model.name,start,t,predicted))
                scalar_checks += 1
            edge = model.summary(start[model.field],(1<<55)+i)[1]
            for t in (10**6+3,edge-1,edge,edge+1,rng.randrange(1<<62,1<<63),1<<63,LIMIT-1,LIMIT):
                add(start,t,start,0,'header')
            skip = 1+i%3
            past = scalar(model.code,start,skip)
            if past[2]!=model.head:
                resume = past
                delta = 0
                while resume[2]!=model.head:
                    resume = scalar(model.code,resume,1)
                    delta += 1
                    check(delta<256,'no return')
                add(past,LIMIT,resume,delta,'interior')
        for t in (10**9,10**12,LIMIT):
            add((0,0,0,0),t,model.initial,model.head,'reset')
        if model.family=='witness':
            for t in (21848,21849,21850,349539):
                check(model.endpoint(model.initial,t-model.head)[:4]==scalar(model.code,(0,0,0,0),t),
                      'witness reference')
                add((0,0,0,0),t,model.initial,model.head,'reset')
                scalar_checks += 1
        actual = execute(exe,model,'jit',requests)
        check(len(actual)==len(answers),model.name)
        for q,a,b in zip(JIN.iter_unpack(requests),JOUT.iter_unpack(answers),JOUT.iter_unpack(actual),strict=True):
            check(a==b, (model.name,q,'expected',a,'got',b))
        digest.update(requests+actual)
        nfull += stats['maximum']
        total += len(answers)//JOUT.size
        print(model.name,'exact JIT',len(answers)//JOUT.size,'max',stats['maximum'],
              'interior',stats['interior'],'headers',stats['header'],'reset',stats['reset'])
    print('scalar calibrations',scalar_checks,'JIT comparisons',total,'UINT64_MAX budgets',nfull)
    print('JIT corpus SHA-256',digest.hexdigest())


def stage_observations(model):
    first = model.head+(8 if model.family=='history' else 0)
    stride = dict(history=5,witness=5,permuted=6,reload=8,registers=3,borrow=2)[model.family]
    pcs = [first+stride*i for i in range(len(model.slots))]
    samples = cases(model)[1:17]
    stops = set(pcs)|{model.head}
    for i,slot in enumerate(model.slots):
        rows = []
        for x in range(16):
            actual = set()
            for start in samples:
                s = list(start)
                s[2] = pcs[i]
                field = model.field
                s[field] = put(s[field],slot,x)
                original = s[field]
                for cost in range(1,256):
                    s = scalar(model.code,s,1)
                    if s[2] in stops:
                        break
                event = s[2]!=model.head
                if event:
                    check(i+1<len(pcs) and pcs[i+1]==s[2], (model.name,i,s))
                y = get(s[field],slot)
                check(s[field]==put(original,slot,y), (model.name,'nonlocal store'))
                actual.add((y,cost,int(event)))
            check(len(actual)==1,(model.name,slot,x,actual))
            rows.append(actual.pop())
        yield rows


def verify_record(record,start,reference):
    a,p,w,h,cost,events,vals = record
    check(0<=a<a+p<=16 and len(vals)==len(cost)==len(events)==a+p,'record size')
    check(vals[0]==start and cost[0]==events[0]==0,'record origin')
    check(len(set(vals))==a+p and all(0<=v<16 for v in vals),'record states')
    turns = vals[1:]+[vals[a]]
    charges = cost[1:]+[cost[a]+w]
    outputs = events[1:]+[events[a]+h]
    for j,v in enumerate(vals):
        actual = turns[j],charges[j]-cost[j],outputs[j]-events[j]
        check(reference[v]==actual,('transition disagreement',j,v,actual,reference[v]))


def tables(emitted):
    nrecords = ntail = nrows = stages = 0
    for model,body in emitted:
        text,offsets = body.split('][16]={\n',1)[1].split('  };\n  static const uint8_t offset[]={',1)
        indexes = [int(s) for s in offsets.split('};',1)[0].split(',') if s]
        check(indexes==[4*i for i in model.slots],(model.name,'storage order'))
        groups = ast.literal_eval('['+text.replace('{','[').replace('}',']')+']')
        for digits,ref in zip(groups,stage_observations(model),strict=True):
            check(len(digits)==16,'missing digit records')
            stages += 1
            for start,record in enumerate(digits):
                verify_record(record,start,ref)
                nrecords += 1
                ntail += record[0]>0
                nrows += len(record[-1])
    check(ntail>0 and ntail<nrecords,'transient coverage')
    print('stages',stages,'scalar stage traces',stages*16*16,'orbit records',nrecords,
          'with transients',ntail,'stored transitions',nrows)


def artifact(path,entries):
    declarations,pointers = [],[]
    for i,(model,body) in enumerate(entries):
        for symbol in ('region','cascade'):
            body = body.replace(f'{symbol}_{model.head}(',f'{symbol}_test{i}(')
        declarations.append(body)
        raw = ','.join(map(str,model.code))
        pointers.append(f'{{cascade_test{i},region_test{i},{int(model.memory)},{{{raw}}}}}')
    path.write_text(''.join(declarations)+'static const Test tests[]={\n'+',\n'.join(pointers)+'\n};\n')


def vectors(model,index,thorough=True):
    powers = sorted(set(range(34))|{(1<<i)+a for i in range(5,64) for a in (-1,0,1)}|{LIMIT-1,LIMIT})
    for start in cases(model):
        word = start[model.field]
        for n in powers if thorough else [0,1,2,15,16,17,33,LIMIT]:
            driver,cost = model.summary(word,n)
            wide = (cost&LIMIT,cost>>64)
            request = CIN.pack(index,*start,n,0)
            yield request,COUT.pack(word,*wide,driver,*wide,*start,0,0,0)
        for n in (1,2,3,4,5,6,15,16,17,255,256,257,4095,4096,4097,1<<55):
            driver,cost = model.summary(word,n)
            for t in (cost-1,cost,cost+1):
                check(0<=t<=LIMIT,(model.name,n,t))
                request = CIN.pack(index,*start,n,t)
                yield request,COUT.pack(word,cost,0,driver,cost,0,*model.endpoint(start,t))
        for t in (LIMIT-1,LIMIT):
            driver,cost = model.summary(word,t)
            wide = (cost&LIMIT,cost>>64)
            request = CIN.pack(index,*start,t,t)
            yield request,COUT.pack(word,*wide,driver,*wide,*model.endpoint(start,t))


def compiled(exe,requests):
    return subprocess.run([exe],input=requests,stdout=subprocess.PIPE,env=ENV,
                          check=True,timeout=120).stdout


def validate_helpers(tmp,emitted):
    path,exe = tmp/'functions.h',tmp/'helpers'
    artifact(path,emitted)
    print('generated source SHA-256',sha(path))
    requests,answers = bytearray(),bytearray()
    for index,(model,_) in enumerate(emitted):
        for request,answer in vectors(model,index):
            requests.extend(request)
            answers.extend(answer)
    count = len(answers)//COUT.size
    regions = sum(q[-1]>0 for q in CIN.iter_unpack(requests))
    high = sum(a[2]>0 for a in COUT.iter_unpack(answers))
    check(high>0 and regions>0 and count>regions, 'missing coverage')
    for san in (False,True):
        build(exe,path,san)
        computed = compiled(exe,requests)
        check(len(computed)==len(answers),'wrong result length')
        if computed!=answers:
            for q,a,b in zip(CIN.iter_unpack(requests),COUT.iter_unpack(answers),
                              COUT.iter_unpack(computed),strict=True):
                check(a==b,(emitted[q[0]][0].name,q,'expected',a,'got',b))
        print('ASan+UBSan' if san else 'release','helper pairs',count,'wide prices',high,
              'positive region queries',regions)
    print('helper corpus SHA-256',sha256(requests+answers).hexdigest())


def mutate_body(body,before,after):
    check(body.count(before)==1, ('unexpected injection point',before))
    return body.replace(before,after)


def mutations(tmp,emitted):
    lookup = {m.name:(m,s) for m,s in emitted}
    specs = [
        ('prefix-events','timer','q*r->sent+r->event[j]','q*r->sent','word'),
        ('lap-events','probe18','q*r->sent+r->event[j]','r->event[j]','word'),
        ('preperiod','timer','n<r->pre?0:(n-r->pre)/r->period','n/r->period','word'),
        ('residue','probe20','unsigned j=n-q*r->period;','unsigned j=(n-q*r->period+1)&15;','word'),
        ('lap-price','probe20','q*r->weight','q*(r->weight+1)','cost'),
        ('prefix-price','witness','r->cost[j]','r->cost[(j+1)&15]','cost'),
        ('prelude-clocks','probe10','total=(__uint128_t)n*7;','total=(__uint128_t)n*6;','cost'),
        ('lap-overflow','timer','(__uint128_t)q*r->weight','(uint64_t)q*r->weight','wide'),
        ('total-overflow','probe08','__uint128_t total=','uint64_t total=','wide'),
        ('inverse-overflow','timer','if(cascade_6(&word,n,0)','if((uint64_t)cascade_6(&word,n,0)','ledger'),
        ('table-order','probe03','&table[i]','&table[i<2?1-i:i]','word'),
        ('field-order','probe00','b=offset[i]','b=offset[i<2?1-i:i]','word'),
        ('stored-digit','witness','{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,}},',
         '{0,2,2,3,4,5,6,7,8,9,10,11,12,13,14,15,}},','word'),
        ('value-index','probe10','r->value[j]','r->value[(j+1)&15]','word'),
        ('preserve-bit','probe25','~(15ULL<<b)','~(7ULL<<b)','word'),
        ('probe-writes','probe01','if(apply)','if(apply || n)','read'),
        ('short-history','probe10','lo-=4;','lo-=3;','state'),
        ('no-replay','witness','lo-=1;','lo-=0;','state'),
        ('clock-report','timer','cycles+=debit;','cycles+=debit+1;','ledger'),
        ('round-report','probe24','rounds+=lo;','rounds+=lo+1;','ledger'),
    ]
    entries = []
    for name,key,old,new,_ in specs:
        m,s = lookup[key]
        if name=='stored-digit':
            at = s.index(old)
            s = s[:at]+new+s[at+len(old):]
        else:
            s = mutate_body(s,old,new)
        entries.append((m,s))
    path,exe = tmp/'mutations.h',tmp/'mutations'
    artifact(path,entries)
    build(exe,path)
    for i,((name,key,_,_,expected),(model,_)) in enumerate(zip(specs,entries,strict=True)):
        requests,answers = bytearray(),bytearray()
        for request,answer in vectors(model,i,False):
            requests.extend(request)
            answers.extend(answer)
        actual = compiled(exe,requests)
        check(len(actual)==len(answers),'wrong mutation output length')
        counts = Counter()
        for a,b in zip(COUT.iter_unpack(answers),COUT.iter_unpack(actual),strict=True):
            counts['read'] += a[0]!=b[0]
            counts['word'] += a[3]!=b[3]
            counts['cost'] += a[1:3]!=b[1:3] or a[4:6]!=b[4:6]
            counts['wide'] += a[2]!=b[2] or a[5]!=b[5]
            counts['state'] += a[6:10]!=b[6:10] and b[12]<=8192
            counts['ledger'] += a[10:12]!=b[10:12]
            counts['long'] += b[12]>8192
        check(counts[expected]>0,(name,counts))
        if name.endswith('report'):
            check(sum(counts.values())==counts['ledger'],(name,counts))
        print('rejected',name,key,' '.join(f'{k}={v}' for k,v in counts.items() if v))


def main():
    print('compiler',verify()['commit'])
    for file in ('cascade_validation.py','cascade_validation.c','challenge.json'):
        print(file,sha(HERE/file))
    print('reference',sha(BASE/'reference/ID4-3G/verify/id4.py'))
    print(subprocess.check_output(['gcc','--version'],text=True).splitlines()[0])
    print('Python',sys.version.split()[0])
    print('ASan and UBSan on generated helpers, LeakSanitizer disabled')
    suite = models()
    with TemporaryDirectory() as root:
        tmp = Path(root)
        exe = tmp/'driver'
        build(exe)
        full_jit(exe,suite)
        emitted = [(m,execute(exe,m,'emit').decode()) for m in suite]
        build(exe,sanitize=True)
        for model,body in emitted:
            check(execute(exe,model,'emit').decode()==body,('emitter mismatch',model.name))
        print('release and sanitized emitters agree on',len(suite),'sources')
        tables(emitted)
        validate_helpers(tmp,emitted)
        mutations(tmp,emitted)
    print('verified',verify()['commit'])


if __name__=='__main__':
    main()
