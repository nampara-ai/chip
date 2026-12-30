import json
from fractions import Fraction as Q
from .physics import (PS, NM, DT, PERIOD, TICKS, FULL_RAMP, SLEW, CORE, MEMORY_6, MEMORY_4_5,
                      LINK, CORE_HZ, VDD, VSS, VM, LOW, HIGH, CUTOFF, TRIODE, SATURATION,
                      v7, Pins, Capacitor, ZERO, edge, channel_current, gradient_u, gradient_v,
                      drain_polynomial as drain)


class Polynomial:
    def __init__(self, terms):
        self.terms = {}
        for k, v in terms:
            key = ''.join(sorted(k))
            self.terms[key] = self.terms.get(key, Q(0))+v
        self.terms = {k:v for k,v in self.terms.items() if v}

    @staticmethod
    def of(x):
        return x if isinstance(x, Polynomial) else Polynomial([('', Q(x))])

    def __add__(self, other):
        return Polynomial([*self.terms.items(), *Polynomial.of(other).terms.items()])

    __radd__ = __add__

    def __neg__(self):
        return Polynomial((k, -v) for k,v in self.terms.items())

    def __sub__(self, other):
        return self+(-Polynomial.of(other))

    def __rsub__(self, other):
        return Polynomial.of(other)+(-self)

    def __mul__(self, other):
        return Polynomial((k+l, v*w) for k,v in self.terms.items() for l,w in Polynomial.of(other).terms.items())

    __rmul__ = __mul__

    def __pow__(self, n):
        if type(n) is not int or n<0:
            raise ValueError(n)
        result = Polynomial.of(1)
        for _ in range(n):
            result = result*self
        return result

    def diff(self, name):
        return Polynomial((k.replace(name, '', 1), k.count(name)*v) for k,v in self.terms.items())

    def integral(self, name, a, b):
        result = Polynomial.of(0)
        for k,v in self.terms.items():
            n = 1+k.count(name)
            t = Polynomial([(k.replace(name, ''), v/n)])
            result += t*(b**n-a**n)
        return result


def variables(names):
    return tuple(Polynomial([(name,Q(1))]) for name in names)


def equal(a, b, *where):
    if a != b:
        raise AssertionError((a,b,*where))


def proofs():
    count = 0

    def prove(lhs, rhs):
        nonlocal count
        residue = Polynomial.of(lhs) - rhs
        equal(residue.terms, {}, count)
        count += 1

    u, v, w, f, e, x = variables('uvwfex')
    t = u+v
    gap = 2*channel_current(u, v)
    prove(gap, -2*channel_current(v, u))
    prove(channel_current(u, u), 0)
    prove(2*channel_current(u, 0), u**2)
    a = u-v
    prove(gap, 2*a*(u-Q(1, 2)*a))
    prove(gap.diff('u'), 2*u)
    prove(gap.diff('v'), -2*v)
    prove(gap*a, t*a**2)
    prove(2*channel_current(u, 0)*(u+x), u**3+x*u**2)
    prove(2*channel_current(0, u)*(-u-x), u**3+x*u**2)
    prove(2*channel_current(u, u-x), x*(2*u-x))
    prove((u-f*a)**2*t, u**2*t-gap*f*(2*u-f*a))
    prove((f*(2*u-f*a)).diff('f'), 2*(u-f*a))
    prove(gap, a*(2*u-a))

    factor = Q(2, 15)
    pd, ps = drain(u, v), drain(v, u)
    qg = Q(2, 3)*(u**2+u*v+v**2)
    prove(factor*(pd+ps), t*qg)
    prove(qg*gap, t*(2*w**2).integral('w', v, u))
    prove(factor*pd*gap**2, t**2*(2*w**2*(u**2-w**2)).integral('w', v, u))
    prove(factor*ps*gap**2, t**2*(2*w**2*(w**2-v**2)).integral('w', v, u))
    prove(factor*drain(u, u), 2*u**3)
    prove(factor*drain(u, 0), Q(4, 15)*u**3)
    prove(factor*drain(0, u), Q(2, 5)*u**3)
    prove(3*drain(u, 0), 2*drain(0, u))
    prove(gradient_v(u, 0), 0)
    prove(gradient_u(0, u), 0)
    prove(gradient_u(u, 0), drain(u, 0))
    prove(gradient_v(0, u), drain(0, u))
    for part, du, dv in ((pd, gradient_u(u, v), gradient_v(u, v)),
                         (ps, gradient_v(v, u), gradient_u(v, u))):
        prove(part.diff('u')*t-2*part, du)
        prove(part.diff('v')*t-2*part, dv)
        prove(u*du+v*dv, t*part)
        prove(u*(du+dv), t*part+(u-v)*dv)
    prove(gradient_v(1, e), e*((3*e+9)*e+8))
    prove(gradient_u(e, 1), e*((2*e+6)*e+2))
    prove(drain(1, e), ((3*e+6)*e+4)*e+2)
    prove(drain(e, 1), ((2*e+4)*e+6)*e+3)
    prove((qg.diff('u')*t-qg)*t, factor*(gradient_u(u, v)+gradient_v(v, u)))
    prove((qg.diff('v')*t-qg)*t, factor*(gradient_v(u, v)+gradient_u(v, u)))

    c, k, old, new, clock = variables('ckonj')
    prove(2*new*c*(new-old), c*(new**2-old**2)+c*(new-old)**2)
    prove((c+k)*(c*old**2+k*new**2)-(c*old+k*new)**2, c*k*(new-old)**2)
    boosted = old*(c+k)+k*clock
    prove(c*boosted+k*(boosted-clock*(c+k)), (c+k)**2*old)
    return count


def device_checks():
    checks = 0
    for matched in (True, False):
        for p in (1, -1):
            m = v7(p, matched=matched)
            mirror = v7(-p, matched=matched)
            equal(m.k, mirror.k)
            equal(m.k, Q('0.003884774902866'))
            equal(m.cg+mirror.cg, Q('2.589849935244e-15'))
            scaled = v7(p, matched=matched, length=12*NM)
            equal(scaled.k, m.k)
            equal(scaled.cg, m.cg*Q(12, 100)**2)
            for left in map(Q, ('-1', '0', '1/32', '1/2', '1')):
                for right in map(Q, ('-1', '0', '1/32', '1/2', '1')):
                    v = Pins(p*m.threshold, -p*right, -p*left, 1)
                    z = m.evaluate(v)
                    expect = CUTOFF if max(left, right) <= 0 else TRIODE if min(left, right) > 0 else SATURATION
                    equal(z.region, expect)
                    equal(sum(z.dc), 0)
                    equal(sum(z.charge), 0)
                    equal(sum(z.d_id), 0)
                    equal(z.heat, z.dc.dot(v))
                    equal(z.heat >= 0, True)
                    equal(m.evaluate(Pins(*(x+Q(13, 7) for x in v))), z)
                    equal(m.evaluate(v._replace(b=0)), z)
                    rev = m.evaluate(v.flip())
                    equal(rev.dc, z.dc.flip())
                    equal(rev.charge, z.charge.flip())
                    equal(rev.d_id, tuple(-a for a in z.d_id.flip()))
                    comp = mirror.evaluate(Pins(*(1-x for x in v)))
                    equal(comp.dc, tuple(-a for a in z.dc))
                    equal(comp.charge, tuple(-a*mirror.cg/m.cg for a in z.charge))
                    if z.d_charge is None:
                        equal(z.overdrive, 0)
                        try:
                            z.jacobian()
                        except ValueError:
                            pass
                        else:
                            raise AssertionError(z)
                        equal(z.jacobian(cutoff_tangent=True), (ZERO,)*4)
                    else:
                        grad = z.jacobian()
                        for row in (*grad,*zip(*grad),*z.d_charge,*zip(*z.d_charge)):
                            equal(sum(row), 0)
                        equal(rev.d_charge, tuple(z.d_charge[i].flip() for i in (0,2,1,3)))
                    for i in range(5):
                        sl = m.channel_by_drop(v, Q(i,4))
                        equal(0 <= sl.xi <= 1, True)
                        equal(sl.y, m.length*sl.xi)
                        if sl.speed is None:
                            equal((z.region, i), (SATURATION,4))
                        else:
                            equal(abs(sl.inversion)*m.width*sl.speed, abs(z.dc.d))
                    checks += 1
    return checks


def capacitor_checks():
    count = 0
    for ca in range(1,6):
        for cb in range(1,6):
            for va in range(-2,3):
                for vb in range(-2,3):
                    a,b = Capacitor(ca,va),Capacitor(cb,vb)
                    x,y,loss = a.share(b)
                    equal(x.charge+y.charge, a.charge+b.charge)
                    equal(loss, Q(ca*cb*(va-vb)**2,2*(ca+cb)))
                    t,current,w = a.transition(vb)
                    equal(current*DT, t.charge-a.charge)
                    equal(w+t.energy-a.energy, vb*current*DT)
                    z = a.bootstrap(cb,vb)
                    equal((ca+cb)*z.voltage,(ca+cb)*va+cb*vb)
                    count += 1
    return count


def time_checks():
    equal((TICKS,CORE_HZ,DT,PERIOD), (1000,3_000_000_000,PS/3,1000*PS/3))
    equal(CORE.ui, PERIOD/2)
    equal((MEMORY_6.ui, MEMORY_4_5.ui, LINK.ui), (PERIOD/4,PERIOD/3,PERIOD/75))
    equal((CORE.nyquist,MEMORY_6.nyquist,MEMORY_4_5.nyquist,LINK.nyquist),
          (CORE_HZ,6_000_000_000,4_500_000_000,112_500_000_000))
    equal((SLEW, FULL_RAMP), (15*DT,25*DT))
    for lane in CORE,MEMORY_6,MEMORY_4_5,LINK:
        equal(lane.at(0), VM)
        equal(lane.at(lane.slew/2), HIGH)
        equal(lane.at(-lane.slew/2), LOW)
        for i in range(7):
            equal(lane.phase(i,7).at(2*i*lane.ui/7), VM)
    nmos = v7(1,matched=False)
    prev = None
    charge = 0
    flat = Q(2,3)*nmos.cg*(VDD-nmos.threshold)
    plateau = Q(2,3)*nmos.cg/FULL_RAMP
    for k in range(1001):
        t = DT*k
        equal(CORE.at(t+PERIOD*(2**65+17)),CORE.at(t))
        equal(CORE.at(t+PERIOD/2),VDD-CORE.at(t))
        v = edge(t,0,0,1) if k<500 else edge(t,500*DT,1,0)
        z = nmos.evaluate(Pins(v,1,0))
        disp,total = z.transient(prev)
        equal(sum(total),0)
        equal(sum(z.charge),0)
        equal(sum(disp),0)
        charge += disp.g*DT
        equal(charge,z.charge.g)
        if k<9:
            equal(total,ZERO)
        elif k==9:
            equal(disp.g,plateau/4)
        elif k<=25:
            equal(disp.g,plateau)
        elif k<=500:
            equal(disp,ZERO)
            equal(charge,flat)
        elif k<=516:
            equal(disp.g,-plateau)
        elif k==517:
            equal(disp.g,-plateau/4)
        else:
            equal(total,ZERO)
        equal(disp.d*5,-2*disp.g)
        equal(disp.s*5,-3*disp.g)
        prev = z
    equal(charge,0)
    return 1001


def main():
    from .physics_test import compare
    result = dict(polynomial_identities=proofs(), boundary_symmetries=device_checks(),
                  capacitor_cases=capacitor_checks(), integrated_samples=time_checks())
    result.update(compare())
    print(json.dumps(result, sort_keys=True))


if __name__ == '__main__':
    main()
