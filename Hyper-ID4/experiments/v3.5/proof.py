import argparse
import ctypes as c
from ctypes.util import find_library
from hashlib import sha256
from itertools import product
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

WIDTHS = range(4, 17)
U64 = (1 << 64) - 1
ROOT = Path(__file__).resolve().parents[2]


def require(pred, message):
    if not pred:
        raise AssertionError(message)


def check_answer(text, mutant):
    expected = ['sat', 'sat' if mutant else 'unsat']
    require(text.split() == expected, f'Expected {expected}, got {text!r}')


class Queries:
    def __init__(self, out):
        self.lib = c.CDLL(find_library('z3') or 'libz3.so.4')
        self.out = out
        if out:
            out.mkdir(parents=True, exist_ok=False)
        self.ids = set()
        self.results = {}
        self.digest = sha256()
        p = c.c_void_p
        s = c.c_char_p
        self.eval = self.connect('eval_smtlib2_string', s, p, s)
        self.release = self.connect('del_context', None, p)
        cfg = self.connect('mk_config', p)()
        self.ctx = self.connect('mk_context', p, p)(cfg)
        self.connect('del_config', None, p)(cfg)
        print('Z3', self.connect('get_full_version', s)().decode())

    def connect(self, name, ret, *args):
        fn = getattr(self.lib, 'Z3_' + name)
        fn.argtypes = args
        fn.restype = ret
        return fn

    def close(self):
        self.release(self.ctx)

    def run(self, category, key, body, goal, mutant=False, logic='QF_BV'):
        label = f'{category}-{key}' + ('-mutant' if mutant else '')
        require(label not in self.ids, label)
        self.ids.add(label)
        script = (f'(set-logic {logic})\n' + body + '\n(check-sat)\n' +
                  f'(assert (not {goal}))\n(check-sat)\n')
        if self.out:
            (self.out/(label+'.smt2')).write_text(script)
        self.digest.update((label + '\n' + script).encode())
        result = self.eval(self.ctx, b'(reset)\n(set-option :timeout 15000)\n' + script.encode()).decode()
        try:
            check_answer(result, mutant)
        except AssertionError as e:
            raise AssertionError(label) from e
        stats = self.results.setdefault(category, [0, 0])
        stats[int(mutant)] += 1

    def report(self):
        expected = {'flags':[4,4], 'ripple':[26,8], 'count':[30,2], 'quotient':[30,2],
                    'frame':[91,1], 'telescoping':[13,1], 'midpoint':[1,1]}
        require(self.results == expected, 'Incomplete query set')
        for k, (good, bad) in self.results.items():
            print(k, good, 'unsat obligations,', bad, 'sat mutations')
        print('SMT query SHA-256', self.digest.hexdigest())


def bv(i, w):
    return f'(_ bv{i} {w})'


def extract(x, start, width):
    return f'((_ extract {start+width-1} {start}) {x})'


def concat(xs):
    a, *rest = xs
    for b in rest:
        a = f'(concat {a} {b})'
    return a


def scalar_flags(d, inc, invert):
    y = (d + (1 if inc else -1)) % 16
    r = y ^ (15 if invert else 0)
    overflow = d == (7 if inc else 8)
    carry = (d == 15) if inc else (d != 0)
    return y, r, int(r == 0) + 2 * carry + 4 * (r >= 8) + 8 * overflow


def digit(q, inc, invert, mutant=False):
    op = 'bvadd' if inc else 'bvsub'
    rhs = 1 if inc else 14
    post = 15 if invert else 0
    keep = 0 if mutant else 10
    body = f"""
(declare-const d (_ BitVec 4))
(define-fun a () (_ BitVec 8) ((_ zero_extend 4) d))
(define-fun b () (_ BitVec 8) {bv(rhs,8)})
(define-fun wide () (_ BitVec 8) (bvadd a b {bv(int(not inc),8)}))
(define-fun y () (_ BitVec 4) ((_ extract 3 0) wide))
(define-fun co () (_ BitVec 4) (ite (bvuge wide #x10) #x2 #x0))
(define-fun ov () (_ BitVec 4) ((_ extract 3 0)
 (bvand (bvnot (bvxor a b)) (bvxor a wide) #x08)))
(define-fun r () (_ BitVec 4) (bvxor y {bv(post,4)}))
(define-fun f () (_ BitVec 4)
 (bvor (bvand {bv(keep,4)} (bvor co ov)) (ite (= r #x0) #x1 #x0)
       (bvlshr (bvand r #x8) #x1)))
(define-fun t () (_ BitVec 4) ({op} d #x1))
(define-fun expected () (_ BitVec 4) {'(bvnot t)' if invert else 't'})
(define-fun v () Bool (= d {'#x7' if inc else '#x8'}))
(define-fun c () Bool {'(= d #xf)' if inc else '(distinct d #x0)'})
(define-fun n () Bool (bvslt expected #x0))
(define-fun z () Bool (= expected #x0))
"""
    flags = concat([f'(ite {b} #b1 #b0)' for b in ('v','n','c','z')])
    goal = f'(and (= y t) (= r expected) (= f {flags}))'
    q.run('flags', f'{int(inc)}-{int(invert)}', body, goal, mutant)


def ripple(q, lanes, inc, mutation=''):
    bits = 4 * lanes
    chosen = 15 if inc else 0
    op = 'bvadd' if inc else 'bvsub'
    inv = 'bvsub' if inc else 'bvadd'
    lines = [f'(declare-const x (_ BitVec {bits}))']
    act = 'true'
    last = bv(0,7)
    old = '#x0'
    output = []
    for j in range(lanes):
        d = extract('x', 4*j, 4)
        lines.extend([
            f'(define-fun in{j} () Bool {act})',
            f'(define-fun sum{j} () (_ BitVec 5) ({op} ((_ zero_extend 1) {d}) #b00001))'])
        act = f'(and in{j} (= ((_ extract 4 4) sum{j}) #b1))'
        output.append(f'(ite in{j} ((_ extract 3 0) sum{j}) {d})')
        last = f'(ite in{j} {bv(j,7)} {last})'
        old = f'(ite in{j} {d} {old})'
    word = 'x' if chosen == 0 else '(bvnot x)'
    sentinel = 0 if mutation=='sentinel' else 1 << (bits - 4)
    scale = 1 if mutation=='scale' else 2
    badop = inv if mutation=='sign' else op
    old_arg = 'acc' if mutation=='last' else 'prev'
    lines.extend([
        f'(define-fun acc () (_ BitVec {bits}) ({badop} x {bv(1,bits)}))',
        f'(define-fun prev () (_ BitVec {bits}) ({inv} acc {bv(1,bits)}))',
        f'(define-fun z () (_ BitVec {bits}) (bvor {word} {bv(sentinel,bits)}))'])
    ctz = bv(bits,7)
    for i in reversed(range(bits)):
        ctz = f'(ite (= {extract("z",i,1)} #b1) {bv(i,7)} {ctz})'
    lines.extend([
        f'(define-fun depth () (_ BitVec 7) (bvlshr {ctz} {bv(scale,7)}))',
        f'(define-fun pos () (_ BitVec {bits}) (bvshl ((_ zero_extend {bits-7}) depth) {bv(2,bits)}))'])
    got = extract(f'(bvlshr {old_arg} pos)', 0, 4)
    goal = f"""(and (distinct z {bv(0,bits)}) (bvult depth {bv(lanes,7)})
 (= acc {concat(reversed(output))}) (= prev x) (= depth {last}) (= {got} {old}))"""
    q.run('ripple', f'{lanes}-{int(inc)}{mutation}', '\n'.join(lines), goal, bool(mutation))


def frame(q, lanes, first, mutant=False):
    w, lo = 4*lanes, 4*first
    hi = lo+w
    pieces = []
    if hi<64:
        pieces.append(extract('ram',hi,64-hi))
    pieces.append(extract('next',0,w))
    if lo:
        pieces.append(extract('ram',0,lo))
    mask = (1<<w)-1
    placed = mask << lo
    keep = (U64 ^ placed) ^ int(mutant)
    body = f"""
(declare-const ram (_ BitVec 64))
(declare-const next (_ BitVec 64))
(define-fun field () (_ BitVec 64) (bvand (bvlshr ram {bv(lo,64)}) {bv(mask,64)}))
(define-fun out () (_ BitVec 64)
 (bvor (bvand ram {bv(keep,64)}) (bvshl (bvand next {bv(mask,64)}) {bv(lo,64)})))
"""
    goal = f'(and (= field ((_ zero_extend {64-w}) {extract("ram",lo,w)})) (= out {concat(pieces)}))'
    q.run('frame', f'{lanes}-{first}', body, goal, mutant)


def counts(q, i, inc, mutant=False):
    d = 16**i
    residue = '(mod x p)' if inc else '(- (- p 1) (mod x p))'
    point = '(+ x k)' if inc else '(- x k)'
    crossing = f'(= (mod {point} p) {d-1 if inc else 0})'
    body = f"""
(declare-const x Int)
(declare-const k Int)
(assert (and (>= x 0) (>= k 0)))
(define-fun p () Int {d})
(define-fun a () Int (+ {residue} {int(mutant)}))
(define-fun count ((n Int)) Int (div (+ a n) p))
"""
    goal = f'(and (= (count 0) 0) (= (- (count (+ k 1)) (count k)) (ite {crossing} 1 0)))'
    q.run('count', f'{i}-{int(inc)}', body, goal, mutant, 'QF_LIA')


def quotient(q, i, inc, mutant=False):
    bits = 4*i
    mask = bv((1<<bits)-1,64)
    bias = 'x' if inc else '(bvnot x)'
    arg = 'xlo' if inc else f'(bvsub {mask} xlo)'
    z = '(_ zero_extend 64)'
    numerator = f'(bvadd ({z} k) ({z} residue))' if not mutant else f'({z} (bvadd k residue))'
    body = f"""
(declare-const k (_ BitVec 64))
(declare-const x (_ BitVec 64))
(define-fun residue () (_ BitVec 64) (bvand {bias} {mask}))
(define-fun xlo () (_ BitVec 64) (bvand x {mask}))
(define-fun klo () (_ BitVec 64) (bvand k {mask}))
(define-fun crossing () Bool (bvugt (bvadd klo {arg}) {mask}))
(define-fun chunks () (_ BitVec 64) (bvlshr k {bv(bits,64)}))
(define-fun expected () (_ BitVec 64) (bvadd chunks (ite crossing {bv(1,64)} {bv(0,64)})))
(define-fun emitted () (_ BitVec 128) (bvlshr {numerator} {bv(bits,128)}))
"""
    goal = f'(and (= residue {arg}) (= emitted ({z} expected)) (bvule expected k))'
    q.run('quotient',f'{i}-{int(inc)}',body,goal,mutant)


def midpoint(q, mutant=False):
    mid = '(bvadd lo half)' if mutant else f'(bvadd lo half {bv(1,64)})'
    body = f"""
(declare-const lo (_ BitVec 64))
(declare-const hi (_ BitVec 64))
(assert (bvult lo hi))
(define-fun half () (_ BitVec 64) (bvlshr (bvsub hi lo) {bv(1,64)}))
(define-fun k () (_ BitVec 64) {mid})
"""
    goal = f"""(and (bvult lo k) (bvule k hi) (bvule (bvsub hi k) half)
 (bvule (bvsub (bvsub k {bv(1,64)}) lo) half))"""
    q.run('midpoint','64',body,goal,mutant)


def telescoping(q, lanes, mutant=False):
    terms = ['c0']
    want = 'c0'
    lines = ['(declare-const d Int)',f'(assert (and (>= d 0) (< d {lanes})))']
    for i in range(lanes):
        lines += [f'(declare-const c{i} Int)',f'(assert (and (>= c{i} 1) (<= c{i} 255)))']
        if i:
            cond = '>' if mutant else '>='
            terms.append(f'(ite ({cond} d {i}) (- c{i} c{i-1}) 0)')
            want = f'(ite (= d {i}) c{i} {want})'
    lines += [f'(define-fun delta () Int (+ {" ".join(terms)}))']
    goal = f'(and (= delta {want}) (> delta 0) (<= delta 255))'
    q.run('telescoping',str(lanes),'\n'.join(lines),goal,mutant,'QF_LIA')


def reference():
    sys.path.insert(0,str(ROOT/'reference/ID4-3G'))
    from verify.id4 import CPU
    cpu=CPU()
    total = 0
    choices = []
    for inc,inv in product((False,True),repeat=2):
        conditions = []
        for d in range(16):
            val,reg,f = scalar_flags(d,inc,inv)
            conditions.append((f,d==(15 if inc else 0)))
            for src,flags in product((1,2,3),range(16)):
                cpu.r=[15,3,9,10]
                cpu.r[src]=1
                cpu.flags=flags
                cpu.ram=[7]*16
                cpu.ram[11]=d
                code=[0xbb,(0x10 if inc else 0x20)|src,0xcb]+([0x60] if inv else [])
                expect=cpu.r[:]
                expect[0]=reg
                ram=cpu.ram[:]
                ram[11]=val
                cpu.pc=254
                for ins in code:
                    cpu.step(ins)
                require(cpu.r==expect and cpu.ram==ram and cpu.flags==f and cpu.pc==len(code)-2,'ISA')
                total+=1
        for b,pol in product((1,2),(False,True)):
            if all((bool(f & b)==pol)==want for f,want in conditions):
                choices.append((inc,inv,b,pol))
    require(set(choices)=={(True,False,1,True),(True,False,2,True),(True,True,2,True),
                           (False,False,2,False),(False,True,2,False),(False,True,1,True)},'branch')
    print(total,'stage ISA comparisons,',len(choices),'valid branch forms')


WRAPPER = """
#include "layer4/jit_compiler.c"
unsigned expose(const uint8_t *data, unsigned head, unsigned *out) {
    Id4Rom rom;
    Carry p;
    id4_rom_init(&rom,data,256);
    if (!certify_carry(&p,&rom,head)) return 0;
    unsigned *w = out;
    *w++ = p.base;
    *w++ = p.size;
    *w++ = p.src;
    *w++ = p.sub;
    *w++ = p.least;
    *w++ = p.entry.length;
    for (unsigned j=0; j<4; ++j) *w++ = (unsigned)(p.entry.guard[j]+1);
    for (unsigned d=0; d<16; ++d) {
        *w++ = p.cost[d];
        for (unsigned j=0; j<16; ++j) *w++ = p.end[d][j];
    }
    for (unsigned i=0; i<256; ++i) *w++ = p.used[i];
    return (unsigned)(w-out);
}

int produce(char *buf, size_t len, unsigned id, unsigned n, unsigned base,
            unsigned sub, const uint8_t *cost) {
    Carry p = {0};
    p.base = base;
    p.size = n;
    p.sub = sub;
    p.least = 256;
    for (unsigned i=0; i<n; ++i) {
        p.cost[i] = cost[i];
        if (cost[i]<p.least) p.least = cost[i];
        if (cost[i]>p.entry.length) p.entry.length = cost[i];
    }
    FILE *fp = fmemopen(buf,len,"w");
    if (!fp) return 1;
    emit_carry(fp,id,&p,true);
    return fclose(fp);
}
"""


def synthetic(head,base,n,src,inc,inv,branch):
    code = bytearray()
    rail = 0
    for j in range(n):
        slot = base+j
        code.extend([0xb0+slot,(0x10 if inc else 0x20)+src,0xc0+slot])
        if inv:
            code.append(0x60)
        if j<n-1:
            code.append(branch+2)
        require(-8<=rail-len(code)<0,'rail reach')
        rail, jump = len(code), 0xf0+((rail-len(code))%16)
        code.append(jump)
    rom = bytearray(256)
    for i,ins in enumerate(code):
        rom[(head+i)%256]=ins
    costs = [(4+inv)*(j+1) + j+1 - (j==n-1) for j in range(n)]
    meta = [base,n,src,int(not inc),min(costs),max(costs)]
    meta += [2*int(j==src) for j in range(4)]
    for cost in costs:
        meta.append(cost)
        for d in range(16):
            _,r,f = scalar_flags(d,inc,inv)
            meta.append(r+16*f)
    meta += [0]*(17*(16-n))
    meta += [int((i-head)%256<len(code)) for i in range(256)]
    return bytes(rom),meta


def cost_oracle(start,inc,table,k):
    remaining = k
    result = 0
    for i,cost in enumerate(table[:-1],1):
        mod = 16**i
        first = mod - start%mod if inc else 1 + start%mod
        reaches = 0 if k < first else 1 + (k-first)//mod
        result += cost*(remaining-reaches)
        remaining = reaches
    return result + table[-1]*remaining


def emitted(tmp,produce):
    cases = []
    functions = []
    for n,inc in product(WIDTHS,(False,True)):
        for table in ([1,255]*8,[255,1]*8,[1]*(n-1)+[2]):
            table = table[:n]
            start = 16-n if inc else 0
            key = len(cases)
            buf = c.create_string_buffer(65536)
            require(produce(buf,len(buf),key,n,start,int(not inc),bytes(table))==0,
                    'emission failed')
            functions.append(buf.value.decode())
            cases.append((table,start,inc))
    pointers = ','.join(f'region_{j}' for j in range(len(cases)))
    source = """
#include "include/id4_state.h"
static uint64_t id4_exact_rounds, id4_exact_cycles;
""" + '\n'.join(functions) + """
void query(unsigned j, uint64_t x, uint64_t budget, uint64_t *out) {
    static uint64_t (*const cases[])(Id4State*,uint64_t)={""" + pointers + """};
    Id4State s = {x,16,0,0};
    id4_exact_rounds = id4_exact_cycles = 0;
    out[0] = cases[j](&s,budget);
    out[1] = id4_exact_rounds;
    out[2] = id4_exact_cycles;
    out[3] = s.ram;
}
"""
    def run(text,name):
        path = str(Path(tmp)/(name+'.so'))
        subprocess.run(['gcc','-std=c17','-O3','-Wall','-Wextra','-Werror','-fPIC','-shared',
                        '-I',str(ROOT),'-x','c','-','-o',path],input=text,text=True,check=True)
        query = c.CDLL(path).query
        query.restype = None
        query.argtypes = (c.c_uint,c.c_uint64,c.c_uint64,c.POINTER(c.c_uint64))
        out = (c.c_uint64*4)()
        tests = failures = 0
        for i,(table,start,inc) in enumerate(cases):
            mask = 16**len(table)-1
            scale = 16**start
            for x,b in product((0,1,15,16,mask//2,mask-1,mask),
                               (255,256,4095,65537,1<<63,U64-1,U64)):
                external = U64-mask*scale
                query(i,x*scale+external,b,out)
                rest,k,debit,ram = out
                expect = (x+(k if inc else -k))%(mask+1)
                charge = cost_oracle(x,inc,table,k)
                if not (k and rest+debit==b and debit==charge and charge<=b and
                        cost_oracle(x,inc,table,k+1)>b and ram==external+expect*scale):
                    if name=='clean':
                        raise AssertionError((i,table,start,inc,x,b,list(out)))
                    failures += 1
                tests += 1
        return tests,failures
    tests,bad = run(source,'clean')
    require(not bad,'unexpected cost result')
    needle = '(__uint128_t)k+'
    require(needle in source,'no widened numerator')
    _,bad = run(source.replace(needle,'(uint64_t)k+'),'narrow')
    require(bad>0,'undetected quotient fault')
    print(tests,'synthetic exact budgets,',len(cases),'kernels,',bad,'narrow-add mismatches')


def probe(tmp,name,mutation=None):
    lib = str(Path(tmp)/(name+'.so'))
    source = WRAPPER
    if mutation:
        before,after = mutation
        classifier = (ROOT/'layer4/carry.h').read_text()
        compiler = (ROOT/'layer4/jit_compiler.c').read_text()
        require(classifier.count(before)==1, f'cannot inject {name}')
        classifier = classifier.replace(before,after)
        require(compiler.count('#include "carry.h"')==1,'unexpected compiler')
        compiler = compiler.replace('#include "carry.h"',classifier)
        source = source.replace('#include "layer4/jit_compiler.c"',compiler)
    subprocess.run(['gcc','-std=c17','-O2','-Wall','-Wextra','-Werror','-fPIC',
                    '-shared','-I',str(ROOT),'-I',str(ROOT/'layer4'),
                    '-x','c','-','-ldl','-o',lib],text=True,input=source,check=True)
    dll = c.CDLL(lib)
    if mutation is None:
        produce = dll.produce
        produce.restype = c.c_int
        produce.argtypes = (c.POINTER(c.c_char),c.c_size_t,c.c_uint,c.c_uint,c.c_uint,
                            c.c_uint,c.c_char_p)
        emitted(tmp,produce)
    expose = dll.expose
    expose.restype = c.c_uint
    expose.argtypes = (c.c_char_p,c.c_uint,c.POINTER(c.c_uint))
    def get(rom,head):
        require(len(rom)==256,'bad ROM size')
        result = (c.c_uint*(10+17*16+256))()
        size = expose(rom,head,result)
        require(size in (0,len(result)),'wrapper length')
        return result[:size]
    return get


def classifier():
    with TemporaryDirectory() as tmp:
        get = probe(tmp,'current')
        valid = 0
        forms = ((True,False,0xd0),(True,False,0xe0),(True,True,0xe0),(False,True,0xd0))
        for n in WIDTHS:
            for base,src,head,form in product(range(17-n),(1,2,3),(0,254),forms):
                args = head,base,n,src,*form
                rom,meta = synthetic(*args)
                require(get(rom,head)==meta,f'classifier {args}')
                valid += 1
        original,meta = synthetic(0,0,4,3,True,False,0xe0)
        faults = ((0,0xb1),(1,0x10),(2,0xc1),(3,0xe1),(4,0xf0),(6,0x12),(6,0x23),(
                  17,0x51),(18,0xf0))
        for i,v in faults:
            fake = bytearray(original)
            fake[i]=v
            require(not get(bytes(fake),0),f'invalid ROM accepted at {i}:{v}')
        clobber = bytes.fromhex('91 AC 17 B0 13 C0 E2 FC B1 13 C1 E2 FB B2 13 C2 E2 FB B3 51 52 13 C3 FA')
        require(not get(clobber.ljust(256,bytes(1)),3),'extra instructions')
        mutants = {
            'source': ('p->entry.guard[p->src] = 1;', 'p->entry.guard[p->src] = 0;', 9),
            'cost': ('p->cost[d] = (uint8_t)cost;', 'p->cost[d] = (uint8_t)(cost+(d==1));',27),
            'result': ('p->end[d][x] = (uint8_t)', 'p->end[d][x] = (d==3 && x==15) ^ (uint8_t)',77),
        }
        for name,(before,after,pos) in mutants.items():
            wrong = probe(tmp,name,(before,after))(original,0)
            require(len(wrong)==len(meta),'mutation unexpectedly rejected the layout')
            require([j for j in range(len(meta)) if meta[j]!=wrong[j]]==[pos],name)
        malformed,_ = synthetic(0,0,4,3,True,True,0xd0)
        require(not get(malformed,0),'incorrect JZ accepted')
        bypass = probe(tmp,'branch',('if (id4_step(s,br).pc','if (d>15 && id4_step(s,br).pc'))
        require(bypass(malformed,0),'branch mutation had no effect')
        print(valid,'classifier layouts,',len(faults)+2,'rejections,',len(mutants)+1,'C mutations')


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--emit',type=Path)
    a=p.parse_args()
    if not __debug__:
        raise RuntimeError('Enable Python assertions')
    for text in ('sat sat','unsat unsat','sat unknown','','sat unsat unsat','unknown unsat'):
        try:
            check_answer(text,False)
        except AssertionError:
            continue
        raise AssertionError('Invalid solver output accepted')
    print('6 invalid solver transcripts rejected')
    reference()
    classifier()
    q=Queries(a.emit)
    try:
        for inc in (False,True):
            for inv in (False,True):
                digit(q,inc,inv)
                digit(q,inc,inv,True)
            for n in WIDTHS:
                ripple(q,n,inc)
            for m in ('sentinel','scale','sign','last'):
                ripple(q,16,inc,m)
            for i in range(1,16):
                counts(q,i,inc)
                quotient(q,i,inc)
            counts(q,15,inc,True)
            quotient(q,15,inc,True)
        for n in WIDTHS:
            for offset in range(17-n):
                frame(q,n,offset)
            telescoping(q,n)
        frame(q,4,3,True)
        telescoping(q,16,True)
        midpoint(q)
        midpoint(q,True)
        q.report()
    finally:
        q.close()


if __name__=='__main__':
    main()
