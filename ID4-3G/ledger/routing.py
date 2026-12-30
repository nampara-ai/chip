from blocks.arithmetic import decoder, _width
from blocks.core import _pins
from blocks.datapath import _drivers
from .network import Circuit


def control_lines(c, drivers, fanout=2):
    if fanout<1 or not drivers or not c.nodes.issuperset(drivers):
        raise ValueError((drivers,fanout))
    return [list(drivers) for _ in range(fanout)]


def bus(c, words, select, enable, park=True):
    if len(words)!=1<<len(select):
        raise ValueError('bus width')
    outputs = c.bus(_width(*words))
    _drivers(c,words,select,enable,outputs)
    if park:
        off = c.inv(enable)
        for dst in outputs:
            c.n(dst,off,c.lo)
    return outputs


def data_bus(c, words, select, enable, park=True):
    if not words or len(words[0])!=4:
        raise ValueError('data width')
    return bus(c,words,select,enable,park)


def address_bus(c, words, select, enable, park=True):
    if not words or len(words[0])!=8:
        raise ValueError('address width')
    return bus(c,words,select,enable,park)


def case():
    c = Circuit('ideal_interconnect')
    words = _pins(c,'acc mem index alu',4)
    addr = _pins(c,'pc ptr',8)
    a,b = control_lines(c,c.input('cmd',5))
    c.output('command',a+b)
    c.output('data',data_bus(c,words,a[:2],a[2]))
    c.output('address',address_bus(c,addr,b[3:4],b[4]))
    for k in range(32):
        j = 13*k%32
        w = [(v+5*k)&15 for v in (0,3,9,15)]
        z = [(255-9*k)&255,(69+15*k)&255]
        c.test(dict(zip(c.ports,(*w,*z,j),strict=True)),
               dict(command=j*33,data=w[j&3] if j&4 else 0,address=z[j>>3&1] if j&16 else 0))
    return c
