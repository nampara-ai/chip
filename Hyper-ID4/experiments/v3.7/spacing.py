from collections import defaultdict
import json
import os
from pathlib import Path
from statistics import median
import sys
from tempfile import TemporaryDirectory
from freeze import HERE,verify,sha
from race import Module,checked
from race_cases import COLD,Cases,dig,rows,require,encoded,timer
from race_review import timing,charges

N=10**9

def series(images,cases):
    for k in COLD:
        s,d=cases.expected(k,N)
        for i in range(12):
            for tag,n,v in [('fallback',1,'E36'),('first',1,'E37'),('next',1,'E37'),
                            ('repeated',1024,'E37'),('empty',1024,None)]:
                raw=encoded([s if v else (0,0,0,N)])*n
                credit=d if v=='E37' else (0,)*len(d) if v else None
                meta=dict(name=k,run=i,kind=tag,n=N,image=images[k,v] if v else None,expected=dig(raw))
                yield k,v,n,raw,credit,meta

def main(cache,records,work=None):
    data=HERE/'race_results'
    host=json.loads((data/'host.json').read_bytes())
    require(verify()['commit']==host['commit'],'host')
    cpu=host['cpu']
    os.sched_setaffinity(0,{cpu})
    images={(r['name'],r['label']):r['sha256']['native.so'] for r in rows(data/'captures.jsonl.gz')
            if r['name'] in COLD and r['label'] in ('E36','E37')}
    cases=Cases(cache)
    if work:
        with TemporaryDirectory() as tmp:
            lib=timer(Path(tmp))
            require(sha(Path(tmp)/'timer.so')==host['timer_sha'],'timer')
            mods={}
            for (k,v),h in images.items():
                obj=work/(k+'-'+v)/'native.so'
                require(sha(obj)==h,'module')
                m=mods[k,v]=Module(obj,k,v)
                if v=='E37':m.check(N,*cases.expected(k,N))
            with records.open('x') as f:
                for k,v,n,raw,credit,meta in series(images,cases):
                    obs=checked(lib,cpu,mods.get((k,v)),[N]*n,raw,credit)
                    print(json.dumps(dict(**meta,**obs)),file=f)
    previous=[0,0]
    agg=defaultdict(list)
    for r,(k,v,n,raw,credit,meta) in zip(rows(records),series(images,cases),strict=True):
        require(all(r[key]==x for key,x in meta.items()),'sample')
        if v:charges(r,credit)
        dt=timing(r,cpu,n,previous)
        if r['run']:agg[k,r['kind']].append(dt)
    for (k,kind),ts in agg.items():
        print(k,kind,'median ns',median(ts),'range',min(ts),max(ts))

if __name__=='__main__':main(*map(Path,sys.argv[1:]))
