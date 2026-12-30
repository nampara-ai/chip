from blocks import logic,arithmetic,control,datapath
from .network import Circuit,PERIOD
from .timing import lock,ripple_counter
from . import memory,routing
from .logic import id4_case


class Loaded(Circuit):
    def output(self,name,value,load=2.):
        return super().output(name,value,load)


def hold_cycles(c):
    clk = c.inputs.index(c.ports['clk'][0])-2
    run = c.inputs.index(c.ports['run'][0])-2
    frames = []
    for ps,pattern,expected in c.samples:
        if frames and frames[-1][1][clk] and pattern[clk]:
            if pattern[run]:
                raise ValueError(c.name)
            low = list(pattern)
            low[clk] = 0
            frames.append((ps,low,{}))
        frames.append((ps,pattern,expected))
    c.samples = frames


def blocks():
    for module in logic,arithmetic,control,datapath:
        for c in module.cases(Loaded):
            if c.name=='ripple_counter':
                old = c
                c = Loaded(old.name)
                c.output('count',ripple_counter(c,c.input('clk'),c.input('rst')))
                c.samples = old.samples
            if c.name=='microprogram':
                hold_cycles(c)
            if 'clk' in c.ports:
                yield lock(c)
            else:
                c.samples = [(PERIOD*(4 if c.res else 1),x,y) for _,x,y in c.samples]
                yield c


def cases():
    yield from blocks()
    yield from memory.cases()
    yield routing.case()
    yield id4_case()
