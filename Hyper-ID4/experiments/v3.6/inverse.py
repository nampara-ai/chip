import hashlib
import os
from pathlib import Path
import random
import re
from struct import Struct
import subprocess
from tempfile import TemporaryDirectory

from inverse_proof import proof, require


QUERY = Struct('=QQQ')
ANSWER = Struct('=QQ')
U = proof.U64
CHARGE = proof.cost_oracle
FLAGS = ['-std=c17', '-Wall', '-Wextra', '-Wpedantic', '-Werror']
FAST = ['-O3', '-march=native']
SAN = ['-O1', '-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all',
       '-fno-omit-frame-pointer', '-fno-pie', '-no-pie']
ENV = dict(os.environ, ASAN_OPTIONS='detect_leaks=0:halt_on_error=1',
           UBSAN_OPTIONS='halt_on_error=1:print_stacktrace=1')

EMITTER = r'''
#include "layer4/jit_compiler.c"

int main(void) {
    unsigned j = 0, n, sub;
    while (scanf("%u%u",&n,&sub) == 2) {
        if (n < 4 || n > 16 || sub > 1) return 1;
        Carry p = {0};
        p.size = n;
        p.sub = sub;
        p.least = 256;
        printf("static Answer f%u(uint64_t x,uint64_t cycles) {\n",j++);
        printf("  const uint64_t stop=1ULL<<%u; (void)x; (void)stop;\n",4*(n-1));
        fputs("  static const uint8_t cost[]={",stdout);
        for (unsigned d=0; d<n; ++d) {
            unsigned t;
            if (scanf("%u",&t)!=1 || !t || t>255) return 2;
            p.cost[d] = (uint8_t)t;
            if (t<p.least) p.least = t;
            printf("%s%u",d?",":"",t);
        }
        puts("};");
        emit_carry_inverse(stdout,&p);
        puts("  return (Answer){lo,debit};\n}");
    }
    return !feof(stdin) || ferror(stdin) || ferror(stdout);
}
'''

PRE = r'''
#include <stdint.h>
#include <stdio.h>

typedef struct { uint64_t lo, debit; } Answer;
_Static_assert(sizeof(Answer)==16,"answer layout");
'''

POST = r'''
int main(void) {
    uint64_t a[3];
    size_t n;
    while ((n=fread(a,1,sizeof a,stdin))) {
        if (n!=sizeof a || a[0]>=sizeof cases/sizeof cases[0]) return 3;
        Answer out = cases[a[0]](a[1],a[2]);
        if (fwrite(&out,sizeof out,1,stdout)!=1) return 4;
    }
    return !feof(stdin) || ferror(stdin) || fflush(stdout)!=0;
}
'''


def executable(tmp, name, flags, text, data):
    binary = tmp / name
    subprocess.run(['gcc', *FLAGS, *flags, '-I', str(proof.ROOT),
                    '-x', 'c', '-', '-ldl', '-o', binary], input=text.encode(), check=True)
    return subprocess.run([binary], input=data, stdout=subprocess.PIPE, check=True, env=ENV).stdout


def tables():
    for n in proof.WIDTHS:
        for sub in (False, True):
            t = 5 + sub
            yield sub, tuple(t*j - (j == n) for j in range(1,n+1))
            yield sub, (1,)*(n-1)+(2,)
            yield sub, (1,)*(n-1)+(16,)
            yield sub, tuple(([1,255] if sub else [255,1])[i%2] for i in range(n))
            yield sub, (2,)*(n-1)+(33,)
    for n in (4, 16):
        for sub in (False, True):
            for price in (1, 255):
                yield sub, (price,)*n
            yield sub, (254,)*(n-1)+(255,)
            yield sub, (1,)+(16,)*(n-1)
            yield sub, (16,)+(255,)*(n-1)
            yield sub, (3,4,7,5)+(20,)*(n-4)


def multiplier(table):
    m = 16**(len(table)-1)
    period = CHARGE(0, True, table, m)
    return ((m << 64)+period-1)//period


def emit(tmp, cases, flags):
    rows = [' '.join(map(str,(len(table), int(sub), *table))) for sub,table in cases]
    raw = executable(tmp,'producer',flags,EMITTER, ('\n'.join(rows)+'\n').encode()).decode()
    functions = raw.split('static Answer ')[1:]
    require(len(functions)==len(cases), 'missing output')
    stats = [0,0,0]
    for i,((_,table),func) in enumerate(zip(cases,functions)):
        require(func.startswith(f'f{i}('), 'permuted output')
        constant = min(table)==max(table)
        simple = tuple(sorted(table))==table and max(table)<=16*table[0]
        stats[0 if constant else 1 if simple else 2] += 1
        require(('while (' in func)==(not simple), 'wrong inversion strategy')
        found = re.findall(r'cycles\*(0x[0-9a-f]+)ULL',func)
        expected = [multiplier(table)] if simple and not constant else []
        require([int(v,16) for v in found]==expected, 'wrong reciprocal')
    print(stats[0], 'uniform,', stats[1], 'direct,', stats[2], 'fallback tables')
    return ['static Answer '+fn for fn in functions]


def source(functions):
    pointers = ','.join(f'f{i}' for i in range(len(functions)))
    return PRE+''.join(functions)+'static Answer (*const cases[])(uint64_t,uint64_t)={' + pointers + '};\n'+POST


def queries(sub, table, rng):
    mask = 16**len(table)-1
    for x in (0,1,15,16,mask//2,mask-1,mask):
        for b in (*range(40), *range(U-64,U+1), *(1<<i for i in range(8,64))):
            yield x,b
    for d in range(1,len(table)+1):
        for k in (1,2,15,16,17,255,256,257,1<<30,U//max(table)):
            phase = (16**d-k)&mask
            x = mask-phase if sub else phase
            cost = CHARGE(x, not sub, table, k)
            for b in range(cost-1,min(U,cost+1)+1):
                yield x,b
    for _ in range(512):
        x = rng.randint(0,mask)
        yield x,rng.getrandbits(64)
        yield x,U-rng.randint(0,255)
    if len(table)==4 and table[-1] in (19,23):
        for x in range(16**3):
            for b in range(128):
                yield x,b


def validate(row, result, cases):
    i,x,b = row
    k,spent = result
    sub,table = cases[i]
    return (spent<=b and CHARGE(x,not sub,table,k)==spent and CHARGE(x,not sub,table,k+1)>b)


def check(data, answers, cases):
    require(len(data)//QUERY.size*ANSWER.size==len(answers), 'wrong result length')
    seen = set()
    excess = 0
    direct = {i:multiplier(t) for i,(_,t) in enumerate(cases)
              if t==tuple(sorted(t)) and t[0]!=t[-1] and t[-1]<=16*t[0]}
    for row,result in zip(QUERY.iter_unpack(data),ANSWER.iter_unpack(answers)):
        require(validate(row,result,cases), (row,result))
        i,x,b = row
        if i not in direct:
            continue
        sub,table = cases[i]
        k = b*direct[i] >> 64
        estimate = CHARGE(x,not sub,table,k)
        excess += int(estimate>U)
        require(abs(estimate-b)<max(table), 'residual bound')
        diff = result[0]-k
        require(-16<=diff<=15, 'adjustment out of range')
        phase = (~x if sub else x)+k
        hit = ((phase+diff)//16 != phase//16)
        seen.add((sub,diff<0,hit))
    require(excess>0 and len(seen)==8, (excess,seen))
    row = (0,15,U)
    k = U//max(cases[0][1])
    debit = CHARGE(15,True,cases[0][1],k)
    require(not validate(row,(k,debit),cases), 'non-maximal answer accepted')
    require(not validate((0,15,debit),(k,debit-1),cases), 'wrong debit accepted')
    print(len(answers)//ANSWER.size, 'maximality and debit checks,', excess,
          'trial debits above UINT64_MAX,',len(seen),'direction and edge combinations')


def control_oracle(cases):
    checked = 0
    for sub,table in cases:
        mask = 16**len(table)-1
        for start in (0,1,31,mask//2,mask-63,mask):
            value = start
            cost = 0
            for k in range(1,65):
                after = (value+(-1 if sub else 1))&mask
                cost += table[((after^value).bit_length()-1)//4]
                value = after
                require(CHARGE(start,not sub,table,k)==cost,'bad frequency oracle')
                checked += 1
    print(checked, 'frequency oracle comparisons with stepwise digit transitions')


def mutations(tmp, cases, functions, data, answers):
    selected = [i for i,(_,t) in enumerate(cases) if len(t)==16 and t[0]<=6 and max(t)<=95]
    subset = bytearray()
    out = bytearray()
    for (i,x,b),result in zip(QUERY.iter_unpack(data),ANSWER.iter_unpack(answers)):
        if i in selected:
            subset.extend(QUERY.pack(i,x,b))
            out.extend(ANSWER.pack(*result))
    body = PRE+''.join(functions[i] for i in selected)
    ptr = ','.join(f'[{i}]=f{i}' for i in selected)
    body += 'static Answer (*const cases[])(uint64_t,uint64_t)={'+ptr+'};\n'+POST
    changes = {
        'quotient': ('(__uint128_t)k+', '(uint64_t)k+'),
        'trial': ('back=sum>cycles', 'back=(uint64_t)sum>cycles'),
        'reverse': ('sum-cycles-1', 'sum-cycles'),
        'exception': ('r<lead*cost[0]+cost[d]', 'r<=lead*cost[0]+cost[d]'),
        'phase': ('bias=~x', 'bias=x'),
        'distance': ('(back ? phase : ~phase)&15U', '(back ? phase : ~phase)&7U'),
        'price': ('extra=back*delta', 'extra=0'),
        'scale': ('cycles*0x', '(cycles>>1)*0x'),
        'fallback': ('if (sum<=cycles)', 'if (sum<cycles)'),
    }
    for name,(before,after) in changes.items():
        require(before in body, 'missing mutation '+name)
        bad = executable(tmp,name,FAST,body.replace(before,after),subset)
        require(len(bad)==len(out), 'wrong mutant output length')
        count = 0
        for row,actual,expected in zip(QUERY.iter_unpack(subset), ANSWER.iter_unpack(bad),
                                       ANSWER.iter_unpack(out)):
            if actual != expected:
                require(not validate(row,actual,cases), 'mutant also validated')
                count += 1
        require(count>0,'surviving mutant '+name)
        print(name, count, 'mutant discrepancies')


def main():
    cases = list(tables())
    require(len(cases)==len(set(cases)), 'duplicate kernels')
    control_oracle(cases)
    with TemporaryDirectory() as work:
        tmp = Path(work)
        functions = emit(tmp, cases, FAST)
        text = source(functions)
        rng = random.Random(0)
        data = bytearray()
        for j,case in enumerate(cases):
            for x,b in queries(*case,rng):
                data.extend(QUERY.pack(j,x,b))
        answers = executable(tmp,'release',FAST,text,data)
        check(data,answers,cases)
        require(emit(tmp,cases,SAN)==functions,'sanitized emitter mismatch')
        require(executable(tmp,'checked',SAN,text,data)==answers,'sanitized inverse mismatch')
        print('ASan and UBSan emitter and generated C matched release (LeakSanitizer disabled)')
        print('query SHA-256', hashlib.sha256(data).hexdigest())
        print('answer SHA-256', hashlib.sha256(answers).hexdigest())
        mutations(tmp,cases,functions,data,answers)


if __name__=='__main__':
    main()
