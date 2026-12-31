import argparse
import json
import os
from pathlib import Path
import re
from shutil import copyfile,copytree
import subprocess
import tempfile

from freeze import verify
from oracle import BASE, HERE, ORDER, Oracle, published, require
from oracle_stress import digest, sources

EMIT='layer4/stream_emit.h'
REF='oracle.c'
FAULTS=[
    ('wrong successor',0,EMIT,'ws_restore(st,x,n);','ws_restore(st,x?ws_step(x):0,n);','ram'),
    ('dropped V',2,EMIT,'ws_restore(st,x,n);','ws_restore(st,x,n); st->flags&=7;','flags'),
    ('forward history',1,EMIT,'x=ws_prev(x);','x=ws_step(x);','ram'),
    ('packed charge',2,EMIT,'unsigned price=ws_price64(q.a,q.b);','unsigned price=1+ws_price64(q.a,q.b);','cycles'),
    ('checkpoint time',0,EMIT,'j*ws_stride+ws_points[j].delta;', 'j*ws_stride+ws_points[j].delta+(j!=0);','cycles'),
    ('excess credit',0,EMIT,'id4_exact_cycles+=cycles-left;', 'id4_exact_cycles+=cycles-left+1;','cycles'),
    ('edge undercount',1,EMIT,'id4_stride_edge_rounds+=edges;', 'id4_stride_edge_rounds+=edges-(edges!=0);','edges'),
    ('history overcount',1,EMIT,'++id4_stream_history;', 'id4_stream_history+=2;','history'),
    ('probe overcount',0,EMIT,'++id4_stream_probes;', 'id4_stream_probes+=2;','probes'),
    ('reference V',2,REF,'s.flags=1+overflow;', 's.flags=1;','scalar calibration'),
    ('reference history',1,REF,'remaining=y?r:1;', 'remaining=y?(r>31?31:r):1;','scalar calibration'),
    ('reference price',0,REF,'return 73u+', 'return 74u+','clock inversion'),
]
FIELDS=('pc','regs','flags','ram','cycles','rounds','edge_cycles','edges','probes','history')
RECEIPT=(r'PC=(\d+) R=([0-9a-f]+) F=([0-9a-f]+) RAM=([0-9a-f]+) debit=(\d+) for (\d+) '
         r'rounds edge=(\d+) for (\d+) probes=(\d+) history=(\d+)')

def run(tmp,work,seed,fault):
    title,idx,rel,old,new,expected=fault
    name=ORDER[idx]
    for target in ('layer4','include'):
        copytree(BASE/target,tmp/target)
    for target in ('oracle_stress.c','oracle.c'):
        copyfile(HERE/target,tmp/target)
    image=tmp/'fixture'
    image.write_bytes(published()[name])
    target=tmp/rel
    clean=target.read_text()
    require(clean.count(old)==1,'mutation context',title)
    target.write_text(clean.replace(old,new))
    subprocess.run(['gcc','-std=c17','-Wall','-Wextra','-Werror','-Wpedantic','-O2','-march=native',
                    '-I.','oracle_stress.c','layer4/jit_compiler.c','-ldl','-o','test'],check=True,cwd=tmp)
    mode='release' if rel==EMIT else 'reference'
    proc=subprocess.run([tmp/'test',work/'marks.bin',mode,str(idx),str(seed),image],
                        capture_output=True,text=True,env=dict(os.environ,OMP_NUM_THREADS='1'),timeout=180)
    err=proc.stderr
    match=re.search(r'^FAIL (\w+) #(\d+) seed=(\d+) (.*)$',err,re.M)
    require(proc.returncode==1 and not proc.stdout and match and match[1]==name and int(match[3])==seed,
            'missing intended failure',title,proc.returncode,err)
    changed=[]
    if expected in FIELDS:
        records=[]
        for tag in ('expected','actual'):
            v=re.search(r'^'+tag+' '+RECEIPT+r'$',err,re.M)
            require(v,'missing comparison',title)
            records.append(v.groups())
        changed=[key for key,a,b in zip(FIELDS,*records,strict=True) if a!=b]
        require(expected in changed and match[4]=='exact','wrong diagnosis',title,expected,changed,err)
    else:
        require(match[4]==expected,'wrong reason',title,err)
    return dict(name=name,mode=mode,mutation=title,changed=changed,diagnosis=match[4],prior_calls=int(match[2]),
                diagnostic=err.strip().splitlines(),mutated=digest(target))

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('work',type=Path)
    parser.add_argument('--only',type=int,choices=range(len(FAULTS)))
    args=parser.parse_args()
    work=args.work.resolve()
    Oracle(work)
    commit=verify()['commit']
    seed=int(json.loads((HERE/'seeds.json').read_text())['stress'],16)
    before=sources()
    for i,fault in enumerate(FAULTS):
        if args.only is not None and i!=args.only:continue
        with tempfile.TemporaryDirectory(dir=work) as td:
            row=run(Path(td),work,seed,fault)
        require(before==sources() and verify()['commit']==commit,'test source drift')
        print(json.dumps(dict(**row,commit=commit,seed=seed,id=i),sort_keys=True),flush=True)

if __name__=='__main__':main()
