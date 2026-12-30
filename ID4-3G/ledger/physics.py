from dataclasses import dataclass
from fractions import Fraction as Q
from typing import NamedTuple, Optional


PS = Q(1, 10**12)
NM = Q(1, 10**9)
FF = Q(1, 10**15)
EPSILON_0 = Q('8.8541878128e-12')
VSS = Q(0)
VDD = Q(1)
VM = Q(1, 2)
LOW = Q(1, 5)
HIGH = Q(4, 5)
CORE_HZ = 3_000_000_000
TICKS = 1000
PERIOD = Q(1, CORE_HZ)
DT = PERIOD/TICKS
SLEW = 5*PS
STORAGE = FF/10
KCL_LIMIT = Q(1, 2*10**12)
RISE_TICK = 250
READ_TICK = 105
FETCH_TICK = RISE_TICK+READ_TICK
FULL_RAMP = SLEW/(HIGH-LOW)
ROM_DELAY = 15*PS
CUTOFF, TRIODE, SATURATION = range(3)


def rational(x):
    if isinstance(x, (bool, float)):
        raise TypeError('use an integer, decimal string or ratio')
    return Q(x)


def positive(x):
    x = rational(x)
    if x <= 0:
        raise ValueError(x)
    return x


class Pins(NamedTuple):
    g: Q
    d: Q
    s: Q
    b: Q = VSS

    def flip(self):
        return Pins(self.g, self.s, self.d, self.b)

    def dot(self, other):
        return sum(a*b for a, b in zip(self, other, strict=True))


ZERO = Pins(VSS, VSS, VSS, VSS)
Gradient = tuple[Pins, Pins, Pins, Pins]


@dataclass(frozen=True)
class Point:
    region: int
    swapped: bool
    overdrive: Q
    eta: Q
    gm: Q
    gds: Q
    heat: Q
    dc: Pins
    charge: Pins
    d_id: Pins
    d_charge: Optional[Gradient]

    def transient(self, previous=None, dt=DT):
        dt = positive(dt)
        old = self.charge if previous is None else previous.charge
        displacement = Pins(*((q-p)/dt for q, p in zip(self.charge, old, strict=True)))
        total = Pins(*(a+b for a, b in zip(self.dc, displacement, strict=True)))
        return displacement, total

    def jacobian(self, dt=DT, cutoff_tangent=False):
        dt = positive(dt)
        if self.d_charge is None and not cutoff_tangent:
            raise ValueError('undefined charge derivative at threshold')
        gradient = self.d_charge or (ZERO,)*4
        return tuple(Pins(*(k*di+dq/dt for di, dq in zip(self.d_id, row, strict=True)))
                     for k, row in zip((0, 1, -1, 0), gradient, strict=True))


@dataclass(frozen=True)
class Channel:
    xi: Q
    y: Q
    voltage: Q
    inversion: Q
    field: Optional[Q]
    speed: Optional[Q]
    oxide_gradient: Q


def drain_polynomial(a, b):
    return 2*a**3+4*a*a*b+6*a*b*b+3*b**3


def gradient_u(a, b):
    return a*(2*a*a+6*a*b+2*b*b)


def gradient_v(a, b):
    return b*(8*a*a+9*a*b+3*b*b)


def channel_current(u, v):
    return Q(1, 2)*(u*u-v*v)


@dataclass(frozen=True)
class Mos:
    p: int
    width: Q
    mobility: Q
    length: Q = 100*NM
    oxide: Q = 2*NM
    eps_r: Q = Q(39, 10)
    threshold: Q = Q(7, 20)

    def __post_init__(self):
        if type(self.p) is not int or self.p not in (-1, 1):
            raise ValueError(self.p)
        for k in ('width', 'mobility', 'length', 'oxide', 'eps_r'):
            object.__setattr__(self, k, positive(getattr(self, k)))
        object.__setattr__(self, 'threshold', rational(self.threshold))
        if self.threshold < 0:
            raise ValueError(self.threshold)

    @property
    def cox(self):
        return EPSILON_0*self.eps_r/self.oxide

    @property
    def cg(self):
        return self.cox*self.width*self.length

    @property
    def k(self):
        return self.mobility*self.cox*self.width/self.length

    def evaluate(self, pins):
        g, d, s, b = map(rational, pins)
        p = self.p
        left = p*(g-s)-self.threshold
        right = p*(g-d)-self.threshold
        m = max(left, right)
        swapped = p*(d-s) < 0
        if m <= 0:
            return Point(CUTOFF, swapped, m, Q(1), VSS, VSS, VSS, ZERO, ZERO, ZERO,
                         None if m == 0 else (ZERO,)*4)
        u, v = max(left, VSS), max(right, VSS)
        n = min(u, v)
        region = SATURATION if n == 0 else TRIODE
        current = p*self.k*channel_current(u, v)
        grad = Pins(self.k*(u-v), self.k*v, -self.k*u)

        def end(a, b):
            t = a+b
            scale = self.cg*2/15
            qa = -p*scale*drain_polynomial(a, b)/t**2
            da = scale*gradient_u(a, b)/t**3
            db = scale*gradient_v(a, b)/t**3
            return qa, Pins(-da-db, db, da)

        qd, jd = end(u, v)
        qs, js = end(v, u)
        js = js.flip()
        qg = p*self.cg*2*(u*u+u*v+v*v)/(3*(u+v))
        jg = Pins(*(-a-b for a, b in zip(jd, js, strict=True)))
        return Point(region, swapped, m, n/m, self.k*(m-n), self.k*n, current*(d-s),
                     Pins(VSS, current, -current), Pins(qg, qd, qs), grad, (jg, jd, js, ZERO))

    def channel_by_drop(self, pins, fraction):
        f = rational(fraction)
        if not 0 <= f <= 1:
            raise ValueError(f)
        v = Pins(*map(rational, pins))
        z = self.evaluate(v)
        source = v.d if z.swapped else v.s
        if z.region == CUTOFF:
            return Channel(f, f*self.length, source, VSS, VSS, VSS, (v.g-source)/self.oxide)
        u = z.overdrive
        a = min(abs(v.d-v.s), u)
        xi = f*(2*u-a*f)/(2*u-a)
        w = u-f*a
        potential = source+self.p*f*a
        field = -self.p*a*(2*u-a)/(2*self.length*w) if w else None
        speed = self.mobility*abs(field) if w else None
        return Channel(xi, xi*self.length, potential, -self.p*self.cox*w, field, speed,
                       (v.g-potential)/self.oxide)


UNIT_N = Q(13,20)
UNIT_L = Q(3,20)


def dimensions(kind, width, length):
    if kind not in ('n', 'p'):
        raise ValueError(kind)
    unit = UNIT_N if kind=='n' else Q(1)
    def ratio(value, base):
        v = positive(str(value))/base
        if type(value) is float and value==round(v)*float(base):
            return Q(round(v))
        return v
    return ratio(width,unit),ratio(length,UNIT_L)


def geometry(p, width_scale=1, length_scale=1, matched=True):
    if type(matched) is not bool:
        raise TypeError(matched)
    width = 750 if matched else 500 if p == 1 else 1000
    mu = Q(3, 100) if matched else Q(9, 200 if p == 1 else 400)
    return Mos(p, positive(width_scale)*width*NM, mu, positive(length_scale)*100*NM)


def v7(p, drive=1, matched=True, length=100*NM):
    if type(drive) is not int or drive < 1 or drive > 15:
        raise ValueError(drive)
    scale = positive(length)/(100*NM)
    return geometry(p, drive*scale, scale, matched)


@dataclass(frozen=True)
class Capacitor:
    c: Q
    voltage: Q = VSS

    def __post_init__(self):
        object.__setattr__(self, 'c', positive(self.c))
        object.__setattr__(self, 'voltage', rational(self.voltage))

    @property
    def charge(self):
        return self.c*self.voltage

    @property
    def energy(self):
        return self.charge*self.voltage/2

    def transition(self, voltage, dt=DT):
        new = Capacitor(self.c, voltage)
        delta = new.charge-self.charge
        return new, delta/positive(dt), delta*(new.voltage-self.voltage)/2

    def share(self, other):
        v = (self.charge+other.charge)/(self.c+other.c)
        a, b = Capacitor(self.c, v), Capacitor(other.c, v)
        return a, b, self.energy+other.energy-a.energy-b.energy

    def bootstrap(self, coupling, clock_step):
        k = positive(coupling)
        return Capacitor(self.c, self.voltage+k*rational(clock_step)/(self.c+k))


def edge(time, transition_time, old, new, ramp=FULL_RAMP):
    a, b = rational(old), rational(new)
    u = (rational(time)-rational(transition_time))/positive(ramp)
    return a+min(VDD, max(VSS, u))*(b-a)


@dataclass(frozen=True)
class Lane:
    rate: Q
    slew: Q
    pattern: str = '10'
    delay: Q = VSS

    def __post_init__(self):
        object.__setattr__(self, 'rate', positive(self.rate))
        object.__setattr__(self, 'slew', positive(self.slew))
        object.__setattr__(self, 'delay', rational(self.delay))
        if self.ramp > self.ui or type(self.pattern) is not str or not self.pattern or set(self.pattern)-set('01'):
            raise ValueError(self)

    @property
    def ui(self):
        return 1/self.rate

    @property
    def ramp(self):
        return self.slew/(HIGH-LOW)

    @property
    def nyquist(self):
        return self.rate/2

    def at(self, time):
        t = rational(time)-self.delay
        i = (t+self.ui/2)//self.ui
        n = len(self.pattern)
        a, b = int(self.pattern[(i-1) % n]), int(self.pattern[i % n])
        return edge(t, i*self.ui-self.ramp/2, a, b, self.ramp)

    def phase(self, index, count):
        if type(index) is not int or type(count) is not int or not 0 <= index < count:
            raise ValueError((index, count))
        return Lane(self.rate, self.slew, self.pattern, self.delay+2*self.ui*index/count)


CORE = Lane(2*CORE_HZ, SLEW)
MEMORY_6 = Lane(4*CORE_HZ, SLEW)
MEMORY_4_5 = Lane(3*CORE_HZ, SLEW)
LINK = Lane(75*CORE_HZ, PS)


def cpu_pins(step, previous, instruction):
    if type(step) is not int or step < 0:
        raise ValueError(step)
    for op in (previous, instruction):
        if type(op) is not int or not 0 <= op < 256:
            raise ValueError(op)
    t = step*DT
    phase = (t-RISE_TICK*DT) % PERIOD
    reset = edge(t, FETCH_TICK*DT+ROM_DELAY, 1, 0)
    mix = VDD if phase <= READ_TICK*DT else edge(phase, READ_TICK*DT+ROM_DELAY, 0, 1)
    word = tuple((1-mix)*((previous >> i) & 1)+mix*((instruction >> i) & 1) for i in range(8))
    return CORE.at(phase), reset, *word


@dataclass(frozen=True)
class Fet:
    device: Mos
    g: int
    d: int
    s: int
    b: int


@dataclass(frozen=True)
class Branch:
    a: int
    b: int
    capacitance: Q = VSS
    conductance: Q = VSS

    def __post_init__(self):
        for k in ('capacitance', 'conductance'):
            object.__setattr__(self, k, rational(getattr(self, k)))
        if self.a == self.b or min(self.capacitance, self.conductance) < 0:
            raise ValueError(self)


@dataclass(frozen=True)
class Nodal:
    charge: tuple
    current: tuple
    jacobian: dict
    dissipation: Q
    threshold_devices: tuple


def assemble(fets, branches, voltages, previous=None, dt=DT):
    v = tuple(map(rational, voltages))
    if not v:
        raise ValueError(v)
    n = len(v)
    h = VSS if previous is None else 1/positive(dt)
    q = [VSS]*n
    i = [VSS]*n
    j = {}
    heat = VSS
    threshold = []

    def add(row, col, value):
        if value:
            j[row, col] = j.get((row, col), VSS)+value

    def validate(nodes):
        if any(type(x) is not int or not 0 <= x < n for x in nodes):
            raise ValueError(nodes)

    for index, e in enumerate(fets):
        nodes = e.g, e.d, e.s, e.b
        validate(nodes)
        z = e.device.evaluate(Pins(*(v[x] for x in nodes)))
        heat += z.heat
        if z.d_charge is None:
            threshold.append(index)
        for r, row in enumerate(nodes[:3]):
            q[row] += z.charge[r]
            i[row] += z.dc[r]
            for c, col in enumerate(nodes[:3]):
                d = (0, 1, -1)[r]*z.d_id[c]
                if h and z.d_charge is not None:
                    d += h*z.d_charge[r][c]
                add(row, col, d)
    for e in branches:
        validate((e.a, e.b))
        voltage = v[e.a]-v[e.b]
        heat += e.conductance*voltage**2
        y = e.conductance+h*e.capacitance
        for row, col in ((e.a, e.b), (e.b, e.a)):
            q[row] += e.capacitance*(v[row]-v[col])
            i[row] += e.conductance*(v[row]-v[col])
            add(row, row, y)
            add(row, col, -y)
    if previous is not None:
        i = [dc+(new-rational(old))*h for dc, new, old in zip(i, q, previous.charge, strict=True)]
    return Nodal(tuple(q), tuple(i), j, heat, tuple(threshold))


@dataclass(frozen=True)
class Equations:
    labels: tuple
    devices: tuple
    branches: tuple

    def evaluate(self, potentials, previous=None, dt=DT):
        if set(potentials) != set(self.labels):
            raise ValueError(set(potentials).symmetric_difference(self.labels))
        v = (potentials[name] for name in self.labels)
        return assemble(self.devices, self.branches, v, previous, dt)

    @classmethod
    def from_circuit(cls, circuit, matched=True, storage=STORAGE):
        if circuit.diodes or circuit.inputs[:2] != [circuit.lo, circuit.hi]:
            raise ValueError(circuit.name)
        storage = rational(storage)
        if storage < 0:
            raise ValueError(storage)
        internal = sorted(circuit.nodes-set(circuit.inputs))
        labels = (*internal, *circuit.inputs)
        indices = {name: i for i, name in enumerate(labels)}
        ground = indices[circuit.lo]
        shunt = [VSS]*ground
        devices = []
        for kind, (d, g, s, b), w, length, _, _ in circuit.fets:
            if kind not in ('n', 'p') or b != (circuit.lo if kind == 'n' else circuit.hi):
                raise ValueError((kind, b))
            scale, span = dimensions(kind,w,length)
            model = geometry(1 if kind == 'n' else -1, scale, span, matched)
            devices.append(Fet(model, *(indices[node] for node in (g, d, s, b))))
            for x in (indices[d], indices[s]):
                if x < ground:
                    shunt[x] += scale*storage
        branches = [Branch(i, ground, value) for i, value in enumerate(shunt) if value]
        for x, y, cap in circuit.capacitors:
            branches.append(Branch(indices[x], indices[y], positive(str(cap))*FF))
        for x, y, r in circuit.res:
            branches.append(Branch(indices[x], indices[y], conductance=1/positive(str(r))))
        return cls(labels, tuple(devices), tuple(branches))
