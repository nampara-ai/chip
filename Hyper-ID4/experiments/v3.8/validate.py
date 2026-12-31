import copy
from functools import cache
from statistics import geometric_mean,median
from collections import Counter
from race import *

sys.path.insert(0,str(ROOT))
sys.path.insert(0,str(HERE.parent/'v3.6'))
from predictions import oracle as earlier

def rows(path):
    return [json.loads(line) for line in path.read_bytes().splitlines()]

def evidence():
    subprocess.run(['sha256sum','--quiet','-c',HERE/'FROZEN.sha256'],cwd=ROOT,check=True)
    folder=HERE/'blind/results'
    seed=json.loads((folder/'draw.json').read_bytes())
    require(seed['seed']==(HERE/'SEED').read_text().strip(),'seed')
    require(seed['manifest']==hashlib.sha256((HERE/'FROZEN.sha256').read_bytes()).hexdigest(),'manifest')
    cases=json.loads((folder/'cases.json').read_bytes())
    blind=rows(folder/'release.jsonl')
    require(blind==rows(folder/'audit.jsonl') and len(blind)==48,'audit')
    require(len({bytes.fromhex(c['hex']).ljust(256,b'\0') for c in cases})==48,'distinct')
    regular=rows(HERE/'results/defaults.jsonl')
    diag=rows(HERE/'results/headers.jsonl')
    extra=rows(HERE/'results/affine_stops.jsonl')
    for c,b,u,d in zip(cases,blind,regular,diag,strict=True):
        require(c['name']==b['name']==u['name']==d['name'] and c['head']==d['pc'],'identity')
        require(b['large_requests']==len(c['distant'])>=b['large_completed'],'request count')
        require(b['endpoints']==[8468,8468+b['large_completed']] and b['splits']==[4684,4684],'endpoint count')
        for r in extra:
            if r['name']==c['name']:
                require('affine' in b['plans'].values() and [r['budget'],*r['state']] in c['distant'],'extra')
        for k in ['37','38']:
            v=u[k]
            r,t,e,l=[v[x] for x in ('rounds','cycles','edges','edge_cycles')]
            require(0<=e<=r<=t<=1000000007 and e<=l<=t and r-e<=t-l and (t==l)==(r==e),'default billing')
            require(v['method']==('jump' if r>e else 'direct' if e else 'native') and bool(v['bytes'])==bool(v['kind']),'policy')
        for k in ['first','repeat','long']:
            p=b[k]
            require(0<=p['edge_rounds']<=p['rounds']<=p['debit']<=(1000000007 if k=='long' else 1000003),'probe')
            require(p['edge_rounds']<=p['edge']<=p['debit'] and bool(p['index_bytes'])==bool(p['kind']),'index consistency')
    require(len(set((r['name'],r['budget']) for r in extra))==8,'affine set')
    print('default',[(v,dict(Counter(u[v]['method'] for u in regular))) for v in ('37','38')])
    print('hinted',dict(Counter(b['long']['kind'] for b in blind)),
          'analytical',sum(b['long']['debit']>0 for b in blind),'distant',sum(b['large_completed'] for b in blind))

@cache
def fixtures(scratch):
    o=Oracle(scratch)
    rng=random.Random(38103)
    calls=[B,10**12,LIMIT]+[rng.getrandbits(64) for _ in range(N-3)]
    images=json.loads((ROOT/'tests/weighted.json').read_bytes())
    states={}
    checks={}
    for name in images:
        if name in ORDER:
            checks[name]=digest([o.check(name,n)[0] for n in calls])
            states[name]=o.expected(name,B)[:3]
        else:states[name]=earlier(name,B)
    return states,checks,digest(calls)

def validate(records,scratch):
    meta,*runs=records
    states,checks,requests=fixtures(scratch)
    require(meta['tree']=='00982d9b34493de173fcd6ff661df7758dd25091' and meta['native']==B and meta['terms']==N and meta['budgets']==requests,'protocol')
    keys=[]
    for index,k in enumerate(states):
        for exact in (0,1):
            for i in range(5 if exact and k in ORDER else 1):
                a=37+(i+index)%2
                keys.extend([(k,exact,i,v) for v in (a,75-a)])
    for key,r in zip(keys,runs,strict=True):
        name,exact,trial,ver=key
        require(tuple(r[x] for x in ('name','exact','trial','version'))==key,'identity')
        stream=exact and name in ORDER
        require(r['calls']==(N if stream else 256 if exact else 1),'batch')
        require(len(r['warm_ns'])==(3 if stream else 5),'samples')
        for n in [*r['warm_ns'],r['first_ns'],r['compile_ns'],r['outer_ns']]:
            require(type(n)==int and n>0,'duration')
        require(r['outer_ns']>=r['first_ns'],'bracket')
        state,rounds,debit=states[name]
        require(tuple(r['start'])==tuple(state),'reference',name)
        v=r['first_counts']
        require(len(v)==9 and all(type(x)==int and x>=0 for x in v),'metrics')
        if not exact:
            require(not any(v),'native billing')
            continue
        require(v[:2]==[rounds,debit],'independent clock',name,v[:2],rounds,debit)
        require(v[2]<=v[0] and v[2]<=v[3]<=v[1] and v[0]-v[2]<=v[1]-v[3] and (v[2]==v[0])==(v[3]==v[1]),'edges')
        if stream:
            require(r['warm_hash']==checks[name] and r['long_outer']>=r['long_ns']>0,'long')
            size,build,kind=r['index']
            require(size==(8388608 if ver==37 else 8388544) and kind==ver-36 and 0<build<=(r['first_ns'] if ver==37 else r['long_ns']),'construction')
            require(v[6:]==(r['index'] if ver==37 else [0]*3),'publication')
            require((v[2]==v[0])==(ver==38) and 0<r['long_counts'][2]<r['long_counts'][0],'activation')
        else:require(not any(v[4:]),'other')
    return runs

def mutations(records,scratch):
    tests=[(1,'version',0),(2,'compile_ns',0),(3,'outer_ns',0),(4,'calls',2),
           (5,'warm_ns',[1]),(1,'first_counts',[1]*9),(2,'start',[0]*4),
           (0,'native',B-1),(0,'budgets',''),(0,'tree','')]
    idx=next(i for i,r in enumerate(records) if 'index' in r)
    tests.extend([(idx,'index',[0,1,1]),(idx,'warm_hash',''),(idx,'long_outer',0),
                  (idx,'first_counts',[0]*9),(idx,'long_counts',[0]*6)])
    for i,k,bad in tests:
        z=copy.deepcopy(records)
        z[i][k]=bad
        try:validate(z,scratch)
        except AssertionError:continue
        raise AssertionError((i,k,'undetected mutation'))
    print('deliberate record errors rejected',len(tests))

def summarize(runs):
    for v in [37,38]:
        rates=[B/median(r['warm_ns']) for r in runs if r['version']==v and not r['exact']]
        print(v,'native geomean GHz',round(geometric_mean(rates),3),'lowest',round(min(rates),3),'above 3',sum(g>=3 for g in rates))
    for k in ORDER:
        for v in [37,38]:
            xs=[r for r in runs if r['version']==v and r['name']==k and r['exact']]
            print(k,v,'median build ms, first ms, warm us',
                  round(median(r['index'][1] for r in xs)/1e6,4),
                  round(median(r['first_ns'] for r in xs)/1e6,4),
                  round(median(median(r['warm_ns'])/r['calls'] for r in xs)/1e3,4))

if __name__=='__main__':
    evidence()
    records=rows(HERE/'results/race.jsonl')
    actual=validate(records,sys.argv[1])
    mutations(records,sys.argv[1])
    summarize(actual)
