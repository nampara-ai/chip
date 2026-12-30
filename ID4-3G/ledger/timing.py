from itertools import groupby
from .memory import transmission_gate
from .network import TICK


def falling_toggle(c,clk,clk_bar,reset,reset_bar):
    x,y = c.bus(2)
    master = c.nand(x,reset_bar)
    q = c.nor(y,reset)
    feedback = c.inv(q)
    transmission_gate(c,feedback,clk,x,clk_bar)
    transmission_gate(c,c.inv(master),clk_bar,x,clk)
    transmission_gate(c,master,clk_bar,y,clk)
    transmission_gate(c,feedback,clk,y,clk_bar)
    return q,feedback


def ripple_counter(c,clk,reset,width=4):
    if width<1:
        raise ValueError(width)
    reset_bar = c.inv(reset)
    a,b = c.inv(clk),clk
    q = []
    for _ in range(width):
        a,b = falling_toggle(c,a,b,reset,reset_bar)
        q.append(a)
    return q


def lock(c,port='clk'):
    node, = c.ports[port]
    pos = c.inputs.index(node)-2
    frames = []
    for i,(level,group) in enumerate(groupby(c.samples,lambda x:x[1][pos])):
        if level!=i%2:
            raise ValueError('initial clock')
        samples = list(group)
        span = 237 if not i else 500
        if len(samples)*25>span:
            raise ValueError('clock edge overlap')
        for k,(_,values,expected) in enumerate(samples):
            length = span*(k+1)//len(samples)-span*k//len(samples)
            frames.append((length*TICK,values,expected))
    c.samples = frames
    c.locked = node
    return c
