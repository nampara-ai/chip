from fractions import Fraction
from math import isfinite
from numbers import Real
from blocks.core import Circuit as Topology, bits
from . import physics

PERIOD = physics.PERIOD/physics.PS
HALF = PERIOD/2
TICK = physics.DT/physics.PS


def ticks(ps):
    count = Fraction(str(ps))/TICK
    if count.denominator != 1 or not 0 < count < 2**63:
        raise ValueError(ps)
    return int(count)


class Circuit(Topology):
    def __init__(self, name):
        super().__init__(name)
        self.seeds = {}
        self.phase_load = {}

    def dff(self, d, clk, out=None):
        count = self.phase_load.get(clk,0)
        if count and count%3==0:
            self.clocks.pop(clk,None)
        self.phase_load[clk] = count+1
        return super().dff(d,clk,out)

    def seed(self, node, voltage):
        if node not in self.nodes or node in (self.hi, self.lo) or not isfinite(voltage):
            raise ValueError((node, voltage))
        self.seeds[node] = Fraction(str(voltage))
        return node

    def mos(self, p, d, g, s, w=1, length=1):
        if type(p) is not int or p not in (1, -1):
            raise ValueError(p)
        width = physics.positive(str(w))
        length = physics.positive(str(length))*physics.UNIT_L
        if p==1:
            return self.n(d,g,s,physics.UNIT_N*width,length)
        return self.p(d,g,s,width,length)

    def nmos(self,d,g,s,drive=1,length=1):
        return self.mos(1,d,g,s,drive,length)

    def pmos(self,d,g,s,drive=1,length=1):
        return self.mos(-1,d,g,s,drive,length)

    def input(self, name, width=None):
        if self.samples or name in self.ports or width is not None and (type(width) is not int or width<1):
            raise ValueError((name,width))
        group = self.bus(width or 1)
        self.ports[name] = group
        self.inputs.extend(group)
        self.state[name] = 0
        return group if width is not None else group[0]

    def output(self, name, value, load=0.):
        group = bits(value)
        if not group or name in self.pads or not self.nodes.issuperset(group) or load<0 or not isfinite(load):
            raise ValueError((name,value,load))
        self.pads[name] = group
        self.outputs.extend(group)
        if load:
            for node in group:
                if node!=self.lo:
                    self.cap(node,self.lo,load)
        return value

    def test(self, drive, observe, ps=PERIOD):
        values = {}
        for name, word in drive.items():
            if name not in self.ports or not isinstance(word,int) or not 0<=word<1<<len(self.ports[name]):
                raise ValueError((name,word))
            values[name] = [word>>i&1 for i in range(len(self.ports[name]))]
        self.analog(values,observe,ps)
        self.state.update(drive)
        return self

    def analog(self, drive, observe, ps=PERIOD):
        ticks(ps)
        if set(drive)-self.ports.keys() or set(observe)-self.pads.keys() or getattr(self,'locked',None):
            raise ValueError((drive, observe))
        prev = self.samples[-1][1] if self.samples else [self.seeds.get(x, 0.) for x in self.inputs[2:]]
        pattern = dict(zip(self.inputs[2:],prev,strict=True))
        for name, val in drive.items():
            values = [val] if isinstance(val,Real) else list(val)
            if not all(isfinite(x) for x in values):
                raise ValueError(val)
            pattern.update(zip(self.ports[name], values, strict=True))
        self.samples.append((ps, list(pattern.values()), dict(observe)))
        return self

    def equations(self,matched=True):
        return physics.Equations.from_circuit(self,matched)
