import argparse
import hashlib
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import tempfile

from oracle import BASE, HERE, FINGERPRINT, ORDER, Oracle, mark_hash, published, require

MODES=('reference','release','audit','sanitize')
SAN=['-O1','-g','-fsanitize=address,undefined','-fno-sanitize-recover=all','-fno-omit-frame-pointer']

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def build(tmp,mode):
    real=shutil.which('gcc')
    gcc=tmp/'gcc'
    flags=SAN+['-fno-pie','-no-pie'] if mode=='sanitize' else ['-O3','-march=native']
    if mode in ('audit','sanitize'):
        opts=SAN if mode=='sanitize' else []
        gcc.write_text(f'#!/bin/sh\nexec {shlex.quote(real)} "$@" -DID4_AUDIT {shlex.join(opts)}\n')
        gcc.chmod(0o700)
    subprocess.run([real,'-std=c17','-Wall','-Wextra','-Werror','-Wpedantic','-I.',*flags,
                    HERE/'oracle_stress.c','layer4/jit_compiler.c','-ldl','-o',tmp/'stress'],
                   cwd=BASE,check=True)
    return dict(os.environ,OMP_NUM_THREADS='1',PATH=str(tmp)+os.pathsep+os.environ['PATH'],
                ASAN_OPTIONS='detect_leaks=0:halt_on_error=1')

def sources():
    src=[HERE/p for p in ('oracle.c','oracle.py','oracle_stress.c','oracle_stress.py')]
    src.extend([BASE/'include/id4_state.h',BASE/'layer4/jit_compiler.c'])
    src.extend(sorted((BASE/'layer4').glob('*.h')))
    return {str(p.relative_to(BASE)):digest(p) for p in src}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('work',type=Path)
    p.add_argument('mode',choices=MODES)
    p.add_argument('--seed',type=int,required=True)
    p.add_argument('--only',choices=ORDER)
    a=p.parse_args()
    require(0<a.seed<2**64,'seed')
    work=a.work.resolve()
    Oracle(work)
    marks=work/'marks.bin'
    src=sources()
    frozen=HERE/'FROZEN.json'
    pin=''
    if frozen.exists():
        data=json.loads(frozen.read_text())
        for key,h in data['sources'].items():
            require(digest(BASE/key)==h,'source drift',key)
        pin=data['commit']
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        env=build(tmp,a.mode)
        for i,name in enumerate(ORDER):
            if a.only and a.only!=name:continue
            rom=tmp/'program'
            rom.write_bytes(published()[name])
            args=[tmp/'stress',marks,a.mode,str(i),str(a.seed),rom]
            check=subprocess.run(args,capture_output=True,text=True,env=env,timeout=300)
            require(not check.returncode and not check.stderr,'oracle failure',name,check.returncode,check.stderr[-3000:])
            row=json.loads(check.stdout)
            require((row['name'],row['mode'],row['seed'])==(name,a.mode,a.seed),'trial')
            require(row['zero_starts'] and row['guard_checks'] and row['scalar_endpoints'] and row['splits'],'coverage')
            if a.mode!='reference':
                require(row['max_history']==(32,96,29)[i] and row['max_probes']==8191,'history or search coverage',row)
                require(0<row['credited']<=row['cold']+row['warm']<row['calls'],'credit')
            row.update(commit=pin,marks_sha=FINGERPRINT,rom_sha=digest(rom),inputs=src,binary=digest(tmp/'stress'))
            require(src==sources() and mark_hash(marks)==FINGERPRINT,'trial inputs changed')
            print(json.dumps(row,sort_keys=True),flush=True)

if __name__=='__main__':main()
