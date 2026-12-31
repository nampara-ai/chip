import json
from pathlib import Path
from statistics import median
import sys
from split import predict
from oracle import Oracle, require, ORDER
from race_cases import rows
from freeze import verify, HERE

def review(records,proofs,host,images):
    for k,r in zip(ORDER,records,strict=True):
        require((r['commit'],r['cpu'],r['name'],r['module'],r['total'])==
                (host['commit'],host['cpu'],k,images[k],10**9),'identity')
        for g,(s,n,d,h) in zip(r['chunks'],proofs[k],strict=True):
            require(g==dict(fields=list(s),rounds=n,clocks=d,history=h),'chunk')
        obs=r['observations']
        for i,x in zip(range(12),obs,strict=True):
            require(x['trial']==i and 0<x['wall']<=x['bracket'] and
                    x['state']==r['chunks'][-1]['fields'],'timed')
        require(r['median_ns']==median(x['wall'] for x in obs[1:]),'median')

def main(folder):
    data=HERE/'race_results'
    host=json.loads((data/'host.json').read_bytes())
    require(verify()['commit']==host['commit'],'freeze')
    oracle=Oracle(folder)
    proofs={k:list(predict(oracle,k,10**9,16)) for k in ORDER}
    images={r['name']:r['sha256']['native.so'] for r in rows(data/'captures.jsonl.gz') if r['label']=='E37'}
    items=rows(HERE/'results/split.jsonl')
    review(items,proofs,host,images)
    for r in items:
        t=[x['wall'] for x in r['observations'][1:]]
        print(r['name'],'median ns',r['median_ns'],'range',min(t),max(t),'edge clocks',sum(x['clocks'] for x in r['chunks']))
    for field,part,bad,cause in [('total',None,0,'identity'),('rounds','chunks',0,'chunk'),('clocks','chunks',1,'chunk'),
                                 ('fields','chunks',[],'chunk'),('history','chunks',-1,'chunk'),('wall','observations',0,'timed'),
                                 ('bracket','observations',0,'timed'),('state','observations',[],'timed'),('median_ns',None,0,'median')]:
        trial=json.loads(json.dumps(items))
        (trial[1][part][4] if part else trial[1])[field]=bad
        try:review(trial,proofs,host,images)
        except AssertionError as err:require(err.args==((cause,),),'unexpected diagnosis',err.args)
        else:raise RuntimeError(('escaped',field))
        print('rejected',field,cause)

if __name__=='__main__':main(Path(sys.argv[1]))
