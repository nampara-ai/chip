import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]


def entry(row,summary):
    probes=row['probes']
    args=[row['hex'],row['head'],row['reset_cost'],row['width'],int(row['direction']=='left'),
          2 if row['family'].startswith('paired') else 1,row['price_base'],row['feedback_mask'],
          row['initial'],summary['period'],*row['lanes'],len(probes)]
    for kind,lanes,mask,cost in probes:
        args.extend([sum(mask<<(4*j) for j in lanes),{'lag':1,'zero':2}.get(kind,0),cost])
    return ' '.join(map(str,args))+'\n'


def run(exe):
    source=HERE.parents[1]/'v3.7/unseen.json'
    metadata=HERE.parent/'clock-lab/correlation/results.jsonl'
    assert hashlib.sha256(source.read_bytes()).hexdigest()=='75a436cdf4c14c88c85dbda50bfc772b68a4c7128ae4bfdfc5d2c5f422679889'
    records=json.loads(source.read_text())
    cases=[json.loads(line) for line in metadata.read_text().splitlines()]
    for row,r in zip(records,cases,strict=True):
        assert row['name']==r['fixture']
        if r['status'] in ('nonlinear','constant'):
            continue
        out=subprocess.run([exe],input=entry(row,r),text=True,stdout=subprocess.PIPE,check=True,timeout=120)
        tokens=out.stdout.strip().split()
        if tokens==['absent']:
            assert r['status']!='checked',row['name']
            yield dict(name=row['name'],recognized=False)
            continue
        p,t,d,m,n,h,lap,checks=map(int,tokens)
        assert p==r['period']==m*n
        if r['status']=='checked':
            assert lap==r['orbit_charge']
        yield dict(name=row['name'],recognized=True,period=p,transient=t,rank=d,span=m,blocks=n,factors=h,lap=lap,states=checks,mutants=2)


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Run with Python assertions enabled')
    parser=argparse.ArgumentParser()
    parser.add_argument('--exe',type=Path)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as scratch:
        path=args.exe or Path(scratch)/'verify'
        if not args.exe:
            subprocess.run(['gcc','-std=c17','-O3','-march=native','-Wall','-Wextra','-Wpedantic','-Werror','-I',ROOT,HERE/'verify.c','-ldl','-o',path],check=True)
        for record in run(path):
            print(json.dumps(record,sort_keys=True),flush=True)
