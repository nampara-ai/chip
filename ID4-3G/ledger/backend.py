import json
import math
import os
import shlex
import subprocess
import tempfile
from itertools import combinations
from pathlib import Path
from tools.id4 import pattern
from .network import ticks
from .physics import dimensions

ROOT = Path(__file__).resolve().parent.parent


def layout(c, cpu=False):
    unknown = c.nodes-set(c.inputs)
    if c.diodes or c.inputs[:2] != [c.lo,c.hi]:
        raise ValueError(c.name)
    edges = set()
    def connect(a,b):
        if a != b and a in unknown and b in unknown:
            edges.update(((a,b),(b,a)))
    models = {}
    devices = []
    for kind,(d,g,s,b),w,l,_,_ in c.fets:
        if kind not in ('n','p') or b != (c.lo if kind=='n' else c.hi):
            raise ValueError((kind,b))
        for a,y in combinations((d,g,s),2):
            connect(a,y)
        p = 1 if kind=='n' else -1
        width,length = map(float,dimensions(kind,w,l))
        if not all(math.isfinite(v) and v>0 for v in (width,length)):
            raise ValueError((width,length))
        key = models.setdefault((p,width,length),len(models))
        devices.append((p,key,d,g,s))
    passive = []
    for a,b,v in c.res:
        passive.append((a,b,1000./float(v),0.))
    for a,b,v in c.capacitors:
        passive.append((a,b,0.,float(v)))
    for a,b,g,f in passive:
        if not all(math.isfinite(x) and x>=0 for x in (g,f)) or g+f==0:
            raise ValueError((a,b,g,f))
        connect(a,b)
    order,ids,_,first,col,slots,start,scatter = pattern(unknown,edges,c.inputs)
    n,nz = len(unknown),len(col)
    pin_names = ', CLK, CLKB, RESET, I0' if cpu else ''
    lines = [f'enum {{ NN={n}, NC={len(order)}, NF={len(devices)}, NZ={nz}, ND={len(models)}, NR={len(passive)}, GND=NN, VDD{pin_names} }};']
    def array(t,name,items):
        values = list(map(str,items)) or ['0']
        lines.append(f'static const {t} {name}[]={{')
        for i in range(0,len(values),12):
            lines.append(','.join(values[i:i+12])+',')
        lines.append('};')
    def structs(t,name,rows):
        array(t,name,('{' + ','.join(map(str,x)) + '}' for x in rows))
    def slot(i,j):
        return slots.get((i,j),nz)
    def device(p,key,d,g,s):
        i,j,k = ids[d],ids[g],ids[s]
        return p,key,i,j,k,slot(i,j),slot(i,k),slot(j,k)
    array('int','head',first)
    array('int','col',col)
    array('int','scatter_start',start)
    array('unsigned short' if nz<65536 else 'int','scatter',scatter)
    array('double','initial',(1 if x==c.hi else 0 if x==c.lo else float(c.seeds.get(x,0)) for x in order))
    array('char *const','labels',map(json.dumps,order))
    structs('Geometry','geometry',models)
    structs('Device','net',(device(*m) for m in devices))
    structs('Branch','branches',((ids[a],ids[b],slot(ids[a],ids[b]),g,f) for a,b,g,f in passive))
    if cpu:
        for name,group in c.pads.items():
            array('int','pin_'+name,map(ids.__getitem__,group))
    else:
        lines.append(f'enum {{ CLOCK_PIN={ids.get(getattr(c,"locked",None),0)} }};')
        pairs = [(ids[c.pads[a][0]],ids[c.pads[b][0]]) for a,b in c.exclusive]
        lines.append(f'enum {{ NP={len(c.outputs)}, NX={len(pairs)} }};')
        array('int','probe',map(ids.__getitem__,c.outputs))
        array('int','exclusive',(x for pair in pairs for x in pair))
    return '\n'.join(lines)+'\n',ids


def emit(c):
    return layout(c)[0]


def compile_c(header, directory, source='ledger/driver.c'):
    path = Path(directory)
    if header is not None: (path/'layout.h').write_text(header)
    exe = path/'run'
    args = shlex.split(os.environ.get('CC','cc'))
    args += ['-std=c17','-O3','-Wall','-Wextra','-Wpedantic','-Werror','-ffp-contract=off',
             *(['-DV7_LAYOUT="layout.h"'] if header is not None else []),'-I',str(path),'-I',str(ROOT),str(ROOT/source),'-lm','-o',str(exe)]
    subprocess.run(args,check=True)
    return exe


def stimulus(c):
    vectors = []
    for ps,pattern_,_ in c.samples:
        if len(pattern_)!=len(c.inputs)-2 or not all(map(math.isfinite,pattern_)):
            raise ValueError(pattern_)
        vectors.append(' '.join([str(ticks(ps)),*map(lambda x:repr(float(x)),pattern_)]))
    if not vectors:
        raise ValueError(c.name)
    return '\n'.join(vectors)+'\n'


def run(c, matched=True):
    if type(matched) is not bool:
        raise TypeError(matched)
    feed = stimulus(c)
    with tempfile.TemporaryDirectory() as tmp:
        exe = compile_c(emit(c), tmp)
        p = subprocess.run([exe,'--matched' if matched else '--nominal'],input=feed,text=True,capture_output=True)
    if p.returncode:
        raise ArithmeticError((c.name,p.returncode,p.stderr,len(p.stdout.splitlines())))
    summary = json.loads(p.stderr)
    results = []
    for line in p.stdout.splitlines():
        v = list(map(float,line.split()))
        if len(v)!=len(c.outputs) or not all(map(math.isfinite,v)):
            raise ArithmeticError((c.name,line))
        frame = {}
        i = 0
        for k,pins in c.pads.items():
            frame[k] = v[i:i+len(pins)]
            i += len(pins)
        results.append(frame)
    if len(results)!=len(c.samples) or summary['ticks']!=sum(ticks(ps) for ps,*_ in c.samples):
        raise ArithmeticError(c.name)
    return results,dict(name=c.name,matched=matched,nodes=len(c.nodes),devices=len(c.fets),frames=len(results),**summary)


def simulate(c,matched=True):
    return run(c,matched)[0]


def check(c,matched=True):
    frames,summary = run(c,matched)
    count = 0
    for idx,((_,_,expected),outputs) in enumerate(zip(c.samples,frames,strict=True)):
        for name,want in expected.items():
            values = outputs[name]
            if isinstance(want,tuple):
                ranges = [want]
            elif isinstance(want,int) and 0<=want<1<<len(values):
                ranges = [(.8,math.inf) if want>>i&1 else (-math.inf,.2) for i in range(len(values))]
            else:
                raise ValueError((name,want))
            for bit,(v,(lo,hi)) in enumerate(zip(values,ranges,strict=True)):
                if not lo<=v<=hi:
                    raise AssertionError((c.name,idx,name,bit,v,want,values))
                count += 1
    return dict(summary,checks=count)


def source(c, cpu=False):
    header = layout(c,cpu)[0]
    def include(path):
        for line in path.read_text().splitlines():
            if line=='#include V7_LAYOUT':
                yield header
            elif line=='#include "../circuits/id4.h"':
                continue
            elif line.startswith('#include "'):
                yield from include(path.parent/line.split('"')[1])
            elif path.name in ('ideal.h','wire_proto.h','cpu_bus.h','locked.h'):
                yield line.removeprefix('static inline ')
            else:
                yield line
    return '\n'.join(['#define V7_LAYOUT 1',*include(ROOT/('cpu_mna.c' if cpu else 'ledger/driver.c')),''])
