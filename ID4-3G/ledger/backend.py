import json
import math
import os
import shlex
import subprocess
import tempfile
from pathlib import Path
from tools.id4 import compile_layout
from .network import ticks
from .physics import dimensions

ROOT = Path(__file__).resolve().parent.parent


def layout(c, cpu=False):
    if c.diodes or c.inputs[:2] != [c.lo,c.hi]:
        raise ValueError(c.name)
    devices = []
    for kind,(d,g,s,b),w,l,_,_ in c.fets:
        if kind not in ('n','p') or b != (c.lo if kind=='n' else c.hi):
            raise ValueError((kind,b))
        width,length = map(float,dimensions(kind,w,l))
        if not all(math.isfinite(x) and x>0 for x in (width,length)):
            raise ValueError((width,length))
        devices.append((1 if kind=='n' else -1,d,g,s,width,length))
    passive = [(a,b,1000./float(r),0.) for a,b,r in c.res]
    passive.extend((a,b,0.,float(f)) for a,b,f in c.capacitors)
    for a,b,g,f in passive:
        if not all(math.isfinite(x) and x>=0 for x in (g,f)) or g+f==0:
            raise ValueError((a,b,g,f))
    initial = {name:float(v) for name,v in c.seeds.items()}
    initial.update({c.lo:0,c.hi:1})
    if not all(map(math.isfinite,initial.values())):
        raise ValueError(c.name)
    probes = None if cpu else (getattr(c,'locked',None),c.outputs,c.exclusive)
    return compile_layout(c.nodes,c.inputs,devices,passive,initial,c.pads,probes)[:2]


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
    seen = set()
    def include(path):
        path = path.resolve()
        if path in seen: return
        seen.add(path)
        for line in path.read_text().splitlines():
            if line=='#include V7_LAYOUT':
                yield header
            elif line=='#include "../circuits/id4.h"':
                continue
            elif line.startswith('#include "'):
                yield from include(path.parent/line.split('"')[1])
            elif path.name in ('ideal.h','args.h','wire_proto.h','cpu_bus.h','locked.h'):
                yield line.removeprefix('static inline ')
            else:
                yield line
    return '\n'.join(['#define V7_LAYOUT 1',*include(ROOT/('cpu_mna.c' if cpu else 'ledger/driver.c')),''])
