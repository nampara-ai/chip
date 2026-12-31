from race import *
from statistics import median,geometric_mean

def measure(base,scratch,cpu):
    os.environ['OMP_NUM_THREADS']='1'
    os.sched_setaffinity(0,{cpu})
    require(subprocess.check_output(['git','-C',base,'rev-parse','HEAD^{tree}'],text=True).strip()=='00982d9b34493de173fcd6ff661df7758dd25091','control')
    require(not subprocess.check_output(['git','-C',base,'status','--porcelain','--','layer4','include']),'control')
    subprocess.run(['sha256sum','--quiet','-c',HERE/'FROZEN.sha256'],cwd=ROOT,check=True)
    official=list(map(json.loads,(HERE/'results/race.jsonl').read_bytes().splitlines()))
    references={r['name']:tuple(r['start']) for r in official[1:]}
    programs=json.loads((ROOT/'tests/weighted.json').read_bytes())
    libs=[library(base),library()]
    o=Oracle(scratch)
    rng=random.Random(38103)
    budgets=[B,10**12,LIMIT]+[rng.getrandbits(64) for _ in range(N-3)]
    require(digest(budgets)==official[0]['budgets'] and official[0]['cpu']==cpu,'workload')
    for is_exact,keys in [(True,ORDER),(False,list(programs))]:
        for i,name in enumerate(keys):
            raw=bytes.fromhex(programs[name])
            n=budgets*8 if is_exact else [B]
            expected=[o.check(name,k)[0] for k in budgets]*8 if is_exact else [references[name]]
            count=len(n)
            y=(U*count)(*n)
            row=dict(name=name,exact=is_exact,n=count,cpu=cpu,expected=digest(expected),trials=[])
            for j in (i%2,1-i%2):
                lib=libs[j]
                lib.prepare(raw,len(raw),is_exact)
                q,m,_,_=sample(lib,n)
                require(q==expected and (m[8]==j+1 if is_exact else not any(m)),'warmup')
            for r in range(8):
                first=(i+r)%2
                trial=[]
                outputs=[]
                for j in (first,1-first):
                    states=(State*count)()
                    t=time.thread_time_ns()
                    wall=libs[j].batch(count,y,states)
                    thread=time.thread_time_ns()-t
                    require(thread>0 and wall>0 and os.sched_getaffinity(0)=={cpu},'clock')
                    trial.append([37+j,wall,thread])
                    outputs.append(states)
                for states in outputs:
                    require([s.fields() for s in states]==expected,name,'paired trial',r)
                row['trials'].append(trial)
            for lib in libs:lib.drop()
            print(json.dumps(row,separators=(',',':')),flush=True)

def analyze():
    results=list(map(json.loads,(HERE/'results/interleave.jsonl').read_bytes().splitlines()))
    keys=list(json.loads((ROOT/'tests/weighted.json').read_bytes()))
    require([(r['name'],r['exact']) for r in results]==[(k,True) for k in ORDER]+[(k,False) for k in keys],'corpus')
    rates=[[] for _ in range(4)]
    print('| Program | Mode | Wall 3.7 | Wall 3.8 | CPU 3.7 | CPU 3.8 |')
    print('| --- | --- | ---: | ---: | ---: | ---: |')
    for z,row in enumerate(results):
        j=z if row['exact'] else z-len(ORDER)
        require(row['n']==(N*8 if row['exact'] else 1) and len(row['trials'])==8,'samples')
        for k,pair in enumerate(row['trials']):
            require([a[0] for a in pair]==[37+(k+j)%2,38-(k+j)%2],'order')
            require(all(type(x)==int and x>0 for a in pair for x in a[1:]),'time')
        values=[]
        for m in [1,2]:
            for v in [37,38]:
                t=[a[m] for pair in row['trials'] for a in pair if a[0]==v]
                if row['exact']:values.append(median(t)/row['n']/1e3)
                else:
                    rates[len(values)].append(median(B/d for d in t))
                    values.append(rates[len(values)][-1])
        print('|',row['name'],'|','exact µs' if row['exact'] else 'native GHz','|',' | '.join(f'{x:.3f}' for x in values),'|')
    print('| Geometric mean | native GHz |',' | '.join(f'{geometric_mean(x):.3f}' for x in rates),'|')

if __name__=='__main__':
    if len(sys.argv)==1:analyze()
    else:measure(Path(sys.argv[1]).resolve(),sys.argv[2],int(sys.argv[3]))
