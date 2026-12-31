import ctypes as c
from bisect import bisect_right
from math import lcm
import numpy as np
from sympy import Poly, symbols
from sympy.ntheory import factorint

X = symbols("X")
U = c.c_uint32
V = c.c_uint64
I = c.c_int
PU = c.POINTER(U)


def apply(a, x):
    v = 0
    while x:
        v ^= a[(x & -x).bit_length() - 1]
        x &= x - 1
    return v


def advance(a, x, k):
    while k:
        if k & 1:
            x = apply(a, x)
        a = [apply(a, u) for u in a]
        k >>= 1
    return x


def relation(a, x):
    basis = {}
    for i in range(len(a) + 1):
        u, relation = x, 1 << i
        while u:
            j = u.bit_length() - 1
            if j not in basis:
                basis[j] = u, relation
                break
            v, p = basis[j]
            u ^= v
            relation ^= p
        if not u:
            return relation
        x = apply(a, x)
    raise RuntimeError("missing dependency")


def multiply(p, q, m):
    s = 0
    while p:
        if p & 1:
            s ^= q
        p >>= 1
        q <<= 1
        if q.bit_length() >= m.bit_length():
            q ^= m
    return s


def power(n, m):
    q, z = (2 if m > 3 else 1), 1
    while n:
        if n & 1:
            z = multiply(z, q, m)
        q = multiply(q, q, m)
        n >>= 1
    return z


def primary_periods(p):
    assert (p & 1) and p > 1
    poly = Poly(sum(X**i for i in range(p.bit_length()) if p >> i & 1), X, modulus=2)
    results = []
    for f, e in poly.factor_list()[1]:
        m = sum((int(k) & 1) << i for i, k in enumerate(reversed(f.all_coeffs())))
        period = (1 << f.degree()) - 1
        for k in factorint(period):
            while period % k == 0 and power(period // k, m) == 1:
                period //= k
        assert power(period, m) == 1
        results.append((m, int(e), int(period) << (int(e) - 1).bit_length()))
    return sorted(results)


def split(a, x):
    p = relation(a, x)
    factors = primary_periods(p)
    orders = [ordr for _, _, ordr in factors]
    period = lcm(*orders)
    assert advance(a, x, period) == x
    for q in factorint(period):
        assert advance(a, x, period // q) != x
    candidates = []
    for z in range(1, (1 << len(orders)) - 1):
        m, n = sorted(lcm(*(o for j, o in enumerate(orders) if z >> j & 1 == group))
                      for group in (1, 0))
        candidates.append((n, m + n, m))
    pair = None
    if candidates:
        n, _, m = min(candidates)
        pair = (m, n)
    return p, factors, period, pair


def decomposition(a, x, m, n):
    basis = {}
    w = len(a)
    for i in range(w):
        y = 1 << i
        b = (advance(a, y, m) ^ y) | ((advance(a, y, n) ^ y) << w)
        while b:
            j = b.bit_length() - 1
            if j not in basis:
                basis[j] = y, b
                break
            u, v = basis[j]
            b ^= v
            y ^= u
    d, y = (advance(a, x, n) ^ x) << w, 0
    while d:
        i = d.bit_length() - 1
        u, v = basis[i]
        d ^= v
        y ^= u
    z = x ^ y
    assert advance(a, y, m) == y and advance(a, z, n) == z and y ^ z == x
    return y, z


def periodic(a, x, length):
    result = []
    for _ in range(length):
        result.append(x)
        x = apply(a, x)
    assert x == result[0]
    return result


def correlation(dll, a, b):
    m, n = len(a), len(b)
    assert m <= n <= 2**30
    d = np.zeros(m + n, dtype=np.uint32)
    c1 = np.ascontiguousarray(a[::-1], dtype=np.uint32)
    c2 = np.ascontiguousarray(b, dtype=np.uint32)
    dll.mul32(c1.ctypes.data_as(PU), m, c2.ctypes.data_as(PU), n, d.ctypes.data_as(PU))
    d[:m] += d[n:]
    return np.roll(d[:n], 1 - m).astype(np.int64)


class Blocks:
    def __init__(self, dll, a, x, m, n, period, prelude, base, terms):
        self.period = period
        self.m = m
        self.n = n
        self.first = int(prelude is not None)
        self.init = prelude or 0
        self.base = base
        y, z = decomposition(a, x, m, n)
        self.y = periodic(a, y, m)
        self.z = periodic(a, z, n)
        assert period == lcm(m, n)
        amplitude = abs(base) + sum(abs(w) for _, w in terms)
        assert amplitude * period < 2**62 and amplitude < 2**31
        self.pair = []
        cost = np.full(n, base * m, dtype=np.int64)
        for mask, w in terms:
            u = np.array([(t & mask).bit_count() & 1 for t in self.y], dtype=np.int32)
            v = np.array([(t & mask).bit_count() & 1 for t in self.z], dtype=np.int32)
            uv = correlation(dll, u, v)
            v = np.concatenate((v, v))
            bc = np.r_[0, v.cumsum()]
            count = u.sum() + bc[m:m+n] - bc[:n] - 2 * uv
            assert (count >= 0).all() and (count <= m).all()
            cost += w * count
            self.pair.append((u, v, w))
        assert (cost > 0).all() and not (cost % 2).any()
        self.sums = np.r_[0, (cost[np.arange(period // m, dtype=np.int64) * m % n] // 2).cumsum()]
        self.total = int(self.sums[-1])

    def state(self, k):
        return self.y[k % self.m] ^ self.z[k % self.n]

    def prefix(self, k):
        if k == 0:
            return 0
        q, rem = divmod(k - self.first, self.period)
        block, res = divmod(rem, self.m)
        s = (block * self.m) % self.n
        ans = self.base * res
        for u, v, w in self.pair:
            ans += w * int((u[:res] ^ v[s:s+res]).sum())
        assert ans % 2 == 0
        return self.init + q * self.total + int(self.sums[block]) + ans // 2

    def stop(self, budget):
        if budget < self.init:
            return 0
        q, rem = divmod(budget - self.init, self.total)
        block = bisect_right(self.sums, rem) - 1
        s = (block * self.m) % self.n
        local = np.full(self.m, self.base, dtype=np.int64)
        for u, v, w in self.pair:
            local += w * (u ^ v[s:s+self.m])
        assert (local > 0).all() and not (local % 2).any()
        spent = (local // 2).cumsum()
        assert spent[-1] == self.sums[block+1] - self.sums[block]
        res = bisect_right(spent, rem - self.sums[block])
        return q * self.period + block * self.m + self.first + res
