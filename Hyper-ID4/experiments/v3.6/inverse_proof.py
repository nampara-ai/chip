import argparse
import importlib.util
from pathlib import Path


ARCHIVE = Path(__file__).resolve().parents[1] / 'v3.5' / 'proof.py'
spec = importlib.util.spec_from_file_location('carry_proof', ARCHIVE)
proof = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proof)
require = proof.require
bv = proof.bv


def period(q, width, mutant):
    span = 16**(width-1)
    lines = []
    price = "t0"
    exact = []
    for i in range(width):
        lines.append(f'(declare-const t{i} Int)')
        lines.append(f'(assert (and (<= 1 t{i}) (<= t{i} 255)))')
        if i:
            sign = '+' if i==1 and mutant else '-'
            price = f'(+ (* 16 {price}) ({sign} t{i} t{i-1}))'
        trips = 1 if i==width-1 else 15*16**(width-i-2)
        exact.append(f'(* t{i} {trips})')
    lines.append(f'(define-fun P () Int {price})')
    goal = f"(and (<= {span} P) (<= P {255*span}) (= P (+ {' '.join(exact)})))"
    q.run('period', str(width), '\n'.join(lines), goal, mutant, 'QF_LIA')


def capacity(q, mutant):
    body = f"""
(declare-const M Real)
(declare-const P Real)
(declare-const m Real)
(define-fun D () Real {1<<64})
(assert (and (<= 1 M) (<= M {1<<(64 if mutant else 60)}) (<= (+ M 1) P) (<= P (* 255 M))))
(assert (and (<= (* M D) (* m P)) (< (* m P) (+ (* M D) P))))
"""
    q.run('capacity', 'multiplier', body, '(and (> m 0) (<= m (- D 1)))', mutant, 'QF_NRA')


def surcharge(q, mutant):
    body = f"""
(declare-const t Real)
(declare-const mu Real)
(declare-const m Real)
(declare-const k Real)
(declare-const delta Real)
(define-fun D () Real {1 << 64})
(assert (and (<= 2 t) (<= t mu) (<= mu 255)))
(assert (and (<= D (* m mu)) (< (* m mu) (+ D mu))))
(assert (and (<= 0 k) (<= k (- m 1))))
(assert (and (<= 0 delta) (<= delta (* {16 if mutant else 15} t))))
"""
    goal = f"""(and (< (* k t) D) (< (+ k {1<<60}) D)
               (< (* delta (+ k 15)) (* 16 D)))"""
    q.run('surcharge', 'word', body, goal, mutant, 'QF_NRA')


def estimate(q, mutant):
    body = f"""
(declare-const B Real)
(declare-const m Real)
(declare-const P Real)
(declare-const M Real)
(declare-const k Real)
(define-fun D () Real {1 << 64})
(assert (and (< 0 M) (<= M P) (<= 0 B) (< B D)))
(assert (and (<= 0 (- (* m P) (* M D))) (< (- (* m P) (* M D)) (* {1+mutant} P))))
(assert (and (<= 0 (- (* m B) (* k D))) (< (- (* m B) (* k D)) D)))
(define-fun e () Real (- (* k P) (* B M)))
"""
    q.run('estimate', 'reciprocal', body, '(and (< (- P) e) (< e P))', mutant, 'QF_NRA')


def residue(q, width, mutant):
    div = 16**width
    body = f"""
(declare-const k Int)
(declare-const b Int)
(assert (and (<= 0 b) (< b {div}) (<= 0 k) (<= k {proof.U64})))
(define-fun visits () Int (div (+ k b {int(mutant)}) {div}))
(define-fun e () Int (- (* {div} visits) k))
"""
    q.run('residue', str(width), body, f'(and (< (- {div}) e) (< e {div}))', mutant, 'QF_LIA')


def deviation(q, mutant):
    body = f"""
(declare-const t Real)
(declare-const mu Real)
(declare-const delta Real)
(declare-const n Real)
(declare-const e Real)
(declare-const r Real)
(assert (and (<= 1 mu) (<= mu t) (>= delta {"(- 1)" if mutant else "0"}) (>= n 16)))
(assert (and (<= (- mu t) e) (<= e (- t mu)) (<= (- 1 n) r) (<= r (- n 1))))
(define-fun bound () Real (+ (* n (- t mu)) (* delta (- n 1))))
(define-fun next () Real (+ (* n e) (* delta r)))
"""
    q.run('deviation', 'induction', body, '(and (<= (- bound) next) (<= next bound))',
          mutant, 'QF_NRA')


def residual(q, mutant):
    body = f"""
(declare-const mu Real)
(declare-const trial Real)
(declare-const budget Real)
(declare-const cost Real)
(declare-const t Real)
(assert (and (<= 1 mu) (<= mu t)))
(assert (and (< (- mu) (- trial budget)) ({"<=" if mutant else "<"} (- trial budget) mu)))
(assert (and (<= (- mu t) (- cost trial)) (<= (- cost trial) (- t mu))))
"""
    goal = '(and (< (- t) (- cost budget)) (< (- cost budget) t))'
    q.run('residual', 'strict', body, goal, mutant, 'QF_LRA')


def depth(q, width, mutant=False):
    cap = 1 << (4*(width-1))
    actual = bv(64,7)
    expected = bv(0,7)
    for i in reversed(range(64)):
        actual = f'(ite (= {proof.extract("z",i,1)} #b1) {bv(i,7)} {actual})'
    for i in range(1,width):
        low = proof.extract("x", 0, 4*i)
        expected = f'(ite (= {low} {bv(0,4*i)}) {bv(i,7)} {expected})'
    body = f"""
(declare-const x (_ BitVec 64))
(define-fun z () (_ BitVec 64) (bvor x {bv(cap>>int(mutant),64)}))
(define-fun d () (_ BitVec 7) (bvlshr {actual} {bv(2,7)}))
"""
    goal = f'(and (distinct z {bv(0,64)}) (bvult d {bv(width,7)}) (= d {expected}))'
    q.run('depth', str(width), body, goal, mutant)


def correction(q, price, back, mutant=False):
    body = f"""
(declare-const lead Int)
(declare-const event Int)
(declare-const r Int)
(assert (and (<= 0 lead) (< lead 16)))
(assert (and (<= {price} event) (<= event {min(255,16*price)})))
(assert (and (<= 0 r) (< r {min(255,16*price)-back})))
(define-fun delta () Int (- event {price}))
(define-fun trial () Int (+ (div r {price}) {back}))
(define-fun hit () Bool (> trial lead))
(define-fun partial () Bool ({'<=' if mutant else '<'} r (+ (* lead {price}) event)))
(define-fun n () Int (ite hit (ite partial (+ lead {back}) (+ (div (- r delta) {price}) {back})) trial))
(define-fun extra () Int (ite hit (ite partial (* {back} delta) delta) 0))
(define-fun paid () Int (+ (* n {price}) extra))
(define-fun charge ((count Int)) Int (+ (* count {price}) (ite (> count lead) delta 0)))
"""
    goal = ('(and (> paid r) (<= (charge (- n 1)) r))' if back
            else '(and (<= paid r) (> (charge (+ n 1)) r))')
    goal = f"""(and (<= {back} n) (<= n {15+back}) (= paid (charge n))
               (=> (and hit (not partial)) (>= r delta)) {goal})"""
    q.run('correction', f'{price}-{back}', body, goal, mutant, 'QF_LIA')


def edge(q, back, mutant=False):
    arg = 'z' if back else '(bvnot z)'
    offset = 16 if back == mutant else 0
    body = f"""
(declare-const z (_ BitVec 64))
(define-fun lead () (_ BitVec 64) (bvand {arg} {bv(15,64)}))
(define-fun edge () (_ BitVec 64) (bvand (bvadd z {bv(offset,64)}) {bv(proof.U64-15,64)}))
"""
    clauses = []
    for i in range(16):
        pos = f'(bvsub z {bv(i,64)})' if back else f'(bvadd z {bv(i+1,64)})'
        hit = f'(= lead {bv(i,64)})'
        clauses.append(f'(= {hit} (= ((_ extract 3 0) {pos}) #x0))')
        clauses.append(f'(=> {hit} (= edge {pos}))')
    q.run('edge', str(back), body, '(and ' + ' '.join(clauses) + ')', mutant)


def run(out):
    q = proof.Queries(out)
    try:
        for bad in (False, True):
            capacity(q, bad)
            surcharge(q, bad)
            estimate(q, bad)
            residual(q, bad)
            deviation(q, bad)
            for back in (0, 1):
                edge(q, back, bad)
                if bad:
                    correction(q, 3, back, True)
        for width in proof.WIDTHS:
            period(q, width, False)
            depth(q, width)
        period(q, 16, True)
        depth(q, 16, True)
        for width in range(1, 16):
            residue(q, width, False)
        residue(q, 15, True)
        for cost in range(1, 256):
            for back in (0, 1):
                correction(q, cost, back)
        expected = {'surcharge': [1,1], 'period': [13,1], 'capacity': [1,1], 'depth': [13,1], 'residual': [1,1],
                    'estimate': [1,1], 'residue': [15,1], 'deviation': [1,1],
                    'edge': [2,2], 'correction': [510,2]}
        require(q.results == expected, 'incomplete inverse obligations')
        for key,(good,bad) in q.results.items():
            print(key, good, 'unsat obligations,', bad, 'sat mutations')
        print('SMT query SHA-256', q.digest.hexdigest())
    finally:
        q.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--emit', type=Path)
    run(parser.parse_args().emit)
