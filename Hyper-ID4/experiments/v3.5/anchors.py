import argparse
import ctypes as ct
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT/'reference/ID4-3G'
sys.path.insert(0,str(REF))
from verify.id4 import execute

SEEDED = bytes.fromhex('9f c0 c1 c2 91 ac 17 9f 30 b0 13 c0 e2 fc b1 13 c1 e2 fb b2 13 c2 e2 fb b3 51 52 13 c3 fa')


def require(test, *details):
    if not test:
        raise AssertionError(details)


def cases():
    yield 'seeded', SEEDED, 42, 9, None
    for n,b in ((16,0),(8,4)):
        for down in (False,True):
            j = 6 if down else 5
            setup = []
            if n==8:
                setup += [0x9a,0xc3,0x95,0xcc,0x98 if down else 0x97,0xcb]
            if not down:
                setup += [0x9f]+[0xc0+b+i for i in range(16 if n==16 else 7)]
            setup += [0x91,0xac]
            loop = []
            for i in range(n):
                loop += [0xb0+b+i,0x23 if down else 0x13,0xc0+b+i]
                if down:
                    loop.append(0x60)
                if i<n-1:
                    loop.append(0xd2 if down else 0xe2)
                loop.append(0x100-(j-1 if i in (0,n-1) else j))
            name = ('borrow' if down else 'carry')+str(4*n)
            yield name,bytes(setup+loop),len(setup)+j*(n+3)-2,len(setup),(n,b,j,down)


def mna(exe,out,name,rom,n):
    image = out/(name+'.rom')
    image.write_bytes(rom)
    run = subprocess.run([exe,'--rom',image,'--cycles',str(n),'--matched','--summary-only'],
                         check=True,capture_output=True)
    (out/(name+'.jsonl')).write_bytes(run.stderr)
    rows = list(map(json.loads,run.stderr.splitlines()))
    end = rows[-1]
    require(len(rows)==n+1 and end['ok']==1 and end['cycles']==n and end['matched']==1
            and end['transistors']==2626 and end['nodes']==1016 and end['peak_kcl_A']<=5e-13,
            name,end)
    print(name,n,'matched MNA cycles',file=sys.stderr,flush=True)


class State(ct.Structure):
    _fields_ = [('ram',ct.c_uint64),('regs',ct.c_uint16),('pc',ct.c_uint8),('flags',ct.c_uint8)]


def state(row):
    return row['pc'],row['registers'],row['flags'],int(row['ram'],16)


def capture(tmp,rom,n,exact):
    gcc = shutil.which('gcc')
    wrapper = tmp/'gcc'
    wrapper.write_text("""#!/bin/sh
set -eu
"$COMPILER" "$@"
for file in "$@"
do
    case "$file" in
        */rom.c) cp "$file" "$OUTPUT/source.c" ;;
        */rom.so) cp "$file" "$OUTPUT/final.so" ;;
    esac
done
""")
    wrapper.chmod(0o700)
    env = dict(os.environ,COMPILER=gcc,OUTPUT=str(tmp),PATH=str(tmp)+os.pathsep+os.environ['PATH'])
    mode = ['--exact'] if exact else ['--jit-only','--no-skip']
    cli = json.loads(subprocess.check_output([ROOT/'build/hyper_cpu','--hex',rom.hex(),
                                             '--cycles',str(n),*mode],env=env))
    subprocess.run([gcc,'-DID4_AUDIT','-O3','-march=native','-shared','-fPIC','source.c',
                    '-o','counted.so'],cwd=tmp,check=True)
    return cli,(tmp/'source.c').read_text()


def check_code(tmp,rom,states,head,layout,exact):
    cli,code = capture(tmp,rom,len(states),exact)
    require(state(cli)==states[-1] and cli['cycles']==len(states),cli)
    require(cli['mode']==('exact_state' if exact else 'jit_native'),cli)
    require(('static const uint8_t finish[][16]' in code)==bool(layout),'carry selection')
    release = ct.CDLL(str(tmp/'final.so'))
    audit = ct.CDLL(str(tmp/'counted.so'))
    for lib in (release,audit):
        lib.id4_jit_exec.argtypes = [ct.POINTER(State),ct.c_uint64]
        lib.id4_jit_exec.restype = None
    prefix = 'id4_exact_' if exact else 'id4_dynamic_'
    counts = [ct.c_uint64.in_dll(audit,k) for k in
              (prefix+'rounds',prefix+'cycles','id4_plain')] if layout else []
    engaged = 0
    results = []
    for t,expected in enumerate(states,1):
        for count in counts:
            count.value = 0
        for lib in (release,audit):
            s = State()
            lib.id4_jit_exec(ct.byref(s),t)
            got = s.pc,s.regs,s.flags,s.ram
            require(got==expected,t,exact,got,expected)
        if exact:
            release_debit = ct.c_uint64.in_dll(release,'id4_exact_cycles').value
        else:
            release_debit = 0
        spent = rounds = 0
        if layout:
            lanes,_,j,_ = layout
            first = j*lanes-1
            if t>=head+first:
                rounds = 1+((t-head-first)//j if exact else 0)
                spent = first+(rounds-1)*j
                engaged += 1
            observed = [v.value for v in counts]
            require(observed==[rounds,spent,t-spent],t,exact,observed,rounds,spent)
            results.append([t,*observed])
        require(release_debit==(spent if exact else 0),t,release_debit,spent)
    require(engaged>0 if layout else engaged==0,engaged)
    require(cli['skipped_cycles']==release_debit and cli['l4_jit_cycles']==len(states)-release_debit,
            cli)
    return dict(engaged=engaged,region_counts=results,exact_debit=release_debit,
                source_sha256=hashlib.sha256(code.encode()).hexdigest())


def check_trace(name,rom,n,items):
    rows,end = items[:-1],items[-1]
    require(len(rows)==n and end['cycles']==n and end['ok']==1 and end['matched']==1
            and end['transistors']==2626 and end['nodes']==1016 and 0<=end['peak_kcl_A']<=5e-13,
            name,end)
    require(end['steps']==1000*n+356 and end['storage_fF']==0.1,name,end)
    states = []
    pc = 0
    for t,(row,want) in enumerate(zip(rows,execute(rom,n)),1):
        require((row['cycle'],row['address'],row['instruction'])==(t,pc,rom[pc]),name,row)
        require(0<=row['peak_kcl_A']<=5e-13 and math.isfinite(row['margin_V'])
                and row['margin_V']>0,name,row)
        got = state(row)
        require(got==want,name,t,got,want)
        states.append(got)
        pc = got[0]
    require(len(states)==n,name,n)
    return states


def controls(name,rom,n,rows):
    for key in ('pc','registers','flags','ram','address','instruction','cycle','margin_V','peak_kcl_A','ok'):
        data = [r.copy() for r in rows]
        if key=='ok':
            data[-1][key]=0
        elif key=='margin_V':
            data[n//2][key]=-1
        elif key=='peak_kcl_A':
            data[n//2][key]=6e-13
        elif key=='ram':
            data[n//2][key]=format(int(data[n//2][key],16)^1,'016x')
        else:
            data[n//2][key] ^= 1
        try:
            check_trace(name,rom,n,data)
        except AssertionError:
            continue
        raise AssertionError((name,key,'corrupted trace accepted'))


def verify(out,name,rom,n,head,layout):
    require((out/(name+'.rom')).read_bytes()==rom,'ROM mismatch')
    trace = (out/(name+'.jsonl')).read_bytes()
    rows = list(map(json.loads,trace.splitlines()))
    states = check_trace(name,rom,n,rows)
    controls(name,rom,n,rows)
    end = rows.pop()
    if layout:
        lanes,base,j,down = layout
        stop = head+j*lanes-1
        new = states[head-1][3]+((-1 if down else 1)<<(4*base))
        flags = (1 if down else 3) if lanes==16 else (14 if down else 12)
        regs = 0x1000 if lanes==16 else 0x1008
        require(states[stop-1]==(head,regs,flags,new%(1<<64)),name,stop,states[stop-1])
    else:
        stop = 30
        require(states[stop-1]==(9,0x1012,0,0x2000),name,states[stop-1])
    report = dict(name=name,cycles=n,steps=end['steps'],rom=rom.hex(),head=head,
                  first_return=stop,return_state=states[stop-1],last=states[-1],
                  min_margin_V=min(row['margin_V'] for row in rows),peak_kcl_A=end['peak_kcl_A'],
                  trace_sha256=hashlib.sha256(trace).hexdigest())
    for mode in ('native','exact'):
        with TemporaryDirectory() as tmp:
            report[mode] = check_code(Path(tmp),rom,states,head,layout,mode=='exact')
    return report


def main():
    p = argparse.ArgumentParser()
    p.add_argument('directory',type=Path)
    p.add_argument('--replay',action='store_true')
    a = p.parse_args()
    os.environ['OMP_NUM_THREADS']='1'
    out = a.directory.resolve()
    if not a.replay:
        out.mkdir(parents=True,exist_ok=False)
        with TemporaryDirectory() as tmp:
            exe = Path(tmp)/'cpu_mna'
            subprocess.run(['gcc','-std=c17','-ffp-contract=off','-O3','-Wall','-Wextra',
                            '-Wpedantic','-Werror','cpu_mna.c','-lm','-o',exe],cwd=REF,check=True)
            for name,rom,n,_,_ in cases():
                mna(exe,out,name,rom,n)
    reports = [verify(out,*args) for args in cases()]
    for r in reports:
        print(json.dumps(r,separators=(',',':')))


if __name__=='__main__':
    main()
