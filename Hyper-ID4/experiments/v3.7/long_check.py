import ctypes as c
import json
import os
import sys
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from oracle import State, require
from freeze import BASE,HERE,verify
from variants import order_ok

sys.path.insert(0,str(BASE/"reference/ID4-3G/verify"))
import id4

class Image(c.Structure):
    _fields_=[('bytes',c.c_uint8*256),('length',c.c_uint16),('digest',c.c_uint64)]

class Module(c.Structure):
    _fields_=[('handle',c.c_void_p),('run',c.CFUNCTYPE(None,c.POINTER(State),c.c_uint64)),
              ('path',c.c_char*256),('time',c.c_double),('ready',c.c_bool)]

def check(lib,r):
    raw=bytes.fromhex(r['hex'])
    rom=raw.ljust(256,b'\0')
    head=r['head']
    width=r['width']
    period=(1<<width)-1
    seed=r['seed']
    masks=r['taps']
    core=r['cells']
    price_bits=sum(1<<(4*j-1) for j in range(1,len(core)))
    require(order_ok(width,masks),'period')
    def initial(word):
        m=id4.CPU()
        for _ in range(head):m.step(rom[m.pc])
        require(m.pc==head,'header')
        for j,a in enumerate(core):m.ram[a]=word>>(4*j)&15
        return m
    def back(word):
        b=word&1
        return ((word^(masks*b))>>1)|(b<<(width-1))
    def trip(m):
        for n in range(1,257):
            m.step(rom[m.pc])
            if m.pc==head:return n
        raise RuntimeError('return')
    base=trip(initial(0))
    total=base*period+(len(core)-1)*(1<<(width-1))
    loops=((1<<64)-1-head-1000000)//total
    anchor=head+loops*total
    x=seed
    for _ in range(512):x=back(x)
    m=initial(x)
    at=anchor
    for _ in range(512):
        clocks=trip(m)
        require(clocks==base+(price_bits&x).bit_count(),'past prices')
        y=sum(m.ram[a]<<(4*j) for j,a in enumerate(core))
        require(back(y)==x,'past word')
        x=y
        at-=clocks
    require(x==seed,'past end')
    m=initial(seed)
    for _ in range(512):
        clocks=trip(m)
        require(clocks==base+(price_bits&x).bit_count(),'future prices')
        y=sum(m.ram[a]<<(4*j) for j,a in enumerate(core))
        require(back(y)==x,'future word')
        x=y
    x=seed
    for _ in range(512):x=back(x)
    m=initial(x)
    writes=set()
    for _ in range(anchor-at-512):
        b=rom[m.pc]
        if b>>4==12:writes.add(b&15)
        m.step(b)
    all_writes={b&15 for b in raw[head:] if b>>4==12}
    require(writes==all_writes,('suffix coverage',writes,all_writes))
    image=Image(length=len(raw))
    c.memmove(c.addressof(image),raw,len(raw))
    mod=Module()
    require(lib.jit_compile_exact(c.byref(mod),c.byref(image)),'jit')
    try:
        for i in range(-512,513):
            t=anchor+i
            observed=State()
            mod.run(c.byref(observed),t)
            want=m.state()
            require(observed.fields()==want,(r['name'],t,want,observed.fields()))
            require(lib.jit_evaluated_cycles(c.byref(mod))>t-1024,'credit')
            m.step(rom[m.pc])
        return dict(name=r['name'],width=width,price_base=base,period_clocks=total,
                    lap_count=loops,center=anchor,endpoints=1025,index=lib.jit_stream_bytes(c.byref(mod)))
    finally:lib.jit_free(c.byref(mod))

def main():
    freeze=verify()
    rows=json.loads((HERE/'variants.json').read_bytes())
    with TemporaryDirectory() as scratch:
        obj=Path(scratch)/'runner.so'
        subprocess.run(['gcc','-O3','-march=native','-std=c17','-fPIC','-shared','layer4/jit_compiler.c','-ldl','-o',obj],cwd=BASE,check=True)
        lib=c.CDLL(str(obj))
        lib.jit_compile_exact.restype=c.c_bool
        for fn in (lib.jit_evaluated_cycles,lib.jit_stream_bytes):fn.restype=c.c_uint64
        for row in rows:
            if row['family'] not in ('carry','zero'):continue
            trials=[json.loads(line) for line in (HERE/'results/fresh-release.jsonl').read_text().splitlines()]
            result=next(t for t in trials if t['name']==row['name'])
            require(result['cpu']==freeze['commit'],'freeze')
            if not result.get('debit'):continue
            print(json.dumps(check(lib,row)),flush=True)

if __name__=='__main__':main()
