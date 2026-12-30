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
    _limit = float('inf')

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
        return self.n(d,g,s,physics.UNIT_N*width,length) if p==1 else self.p(d,g,s,width,length)

    def nmos(self,d,g,s,drive=1,length=1):
        return self.mos(1,d,g,s,drive,length)

    def pmos(self,d,g,s,drive=1,length=1):
        return self.mos(-1,d,g,s,drive,length)

    def output(self, name, value, load=0.):
        return super().output(name,value,load)

    def test(self, drive, observe, ps=PERIOD):
        values = {name:[word>>i&1 for i in range(len(self.ports[name]))]
                  for name,word in self._words(drive).items()}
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
