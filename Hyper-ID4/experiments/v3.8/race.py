from driver import *
import os
import random
import platform
import statistics as st

B=10**9
N=2048

def race(base,work,cpu):
    os.environ["OMP_NUM_THREADS"]="1"
    os.sched_setaffinity(0,{cpu})
    require(os.sched_getaffinity(0)=={cpu},"CPU affinity")
    rev=subprocess.check_output(["git","-C",base,"rev-parse","HEAD^{tree}"],text=True).strip()
    require(rev=="00982d9b34493de173fcd6ff661df7758dd25091","control tree")
    require(not subprocess.check_output(["git","-C",base,"status","--porcelain","--","layer4","include"]),"modified control")
    programs=json.loads((ROOT/"tests/weighted.json").read_bytes())
    require(len(programs)==16 and set(ORDER)<set(programs),"corpus")
    o=Oracle(work)
    rng=random.Random(38103)
    budgets=[B,10**12,LIMIT]+[rng.getrandbits(64) for _ in range(N-3)]
    refs={name:[o.check(name,n)[0] for n in budgets] for name in ORDER}
    cpu_name=next(x.split(':',1)[1].strip() for x in Path('/proc/cpuinfo').read_text().splitlines() if 'model name' in x)
    print(json.dumps(dict(cpu=cpu,model=cpu_name,platform=platform.platform(),compiler=subprocess.check_output(['gcc','--version'],text=True).splitlines()[0],native=B,terms=N,tree=rev,budgets=digest(budgets))),flush=True)
    libs=[library(base),library()]
    states={}
    for pos,(name,image) in enumerate(programs.items()):
        raw=bytes.fromhex(image)
        for exact in [0,1]:
            repeated=bool(exact and name in ORDER)
            for i in range(5 if repeated else 1):
                for j in [(i+pos)%2,1-(i+pos)%2]:
                    lib=libs[j]
                    compile_ns=lib.prepare(raw,len(raw),exact)
                    lib.hint(1,exact)
                    start,m,cold,outer=sample(lib,[B])
                    require(cold>=m[7] and states.setdefault(name,start)==start,(name,i,j,'disagreement',start,states[name]))
                    entry=dict(name=name,version=37+j,exact=exact,trial=i,compile_ns=compile_ns,first_ns=cold,outer_ns=outer,start=start[0],first_counts=m)
                    if exact:
                        require(0<m[0]<=m[1]<=B and m[2]<=m[0] and m[3]<=m[1],name,m)
                    else:require(not any(m),'native skip',m)
                    times=[]
                    if repeated:
                        require(start[0]==refs[name][0] and m[8]==int(j==0),'cold policy',m)
                        ready,stats,setup,bracket=sample(lib,[10**12])
                        require(ready[0]==refs[name][1] and stats[8]==j+1 and 0<stats[7]<=(setup if j else cold),'index',stats)
                        require(0<stats[2]<stats[0],'indexed counts',stats)
                        entry.update(long_ns=setup,long_outer=bracket,index=stats[6:],long_counts=stats[:6],warm_hash=digest(refs[name]))
                        for r in range(4):
                            outputs,m,t,_=sample(lib,budgets)
                            require(outputs==refs[name] and m[6:]==stats[6:],'warm state',name,i,j)
                            if r:times.append(t)
                        entry['calls']=N
                    else:
                        cnt=256 if exact else 1
                        for r in range(5):
                            outputs,counts,t,_=sample(lib,[B]*cnt)
                            require(outputs==start*cnt and counts==m,'warm repeat',name)
                            times.append(t)
                        entry['calls']=cnt
                    entry['warm_ns']=times
                    require(min(times)>0 and os.sched_getaffinity(0)=={cpu},'instruments')
                    lib.drop()
                    print(json.dumps(entry,separators=(',',':')),flush=True)

def report(path):
    meta,*rows=map(json.loads,Path(path).read_bytes().splitlines())
    require(meta['native']==B and meta['terms']==N,'budgets')
    programs=json.loads((ROOT/'tests/weighted.json').read_bytes())
    require(len(rows)==16*4+3*8,'trial count')
    med=st.median
    for name in programs:
        subset=[r for r in rows if r['name']==name]
        require(len(set(tuple(r['start']) for r in subset))==1,'endpoint')
        out=[name]
        for v in (37,38):
            controls=[r for r in subset if r['version']==v and not r['exact']]
            exact=[r for r in subset if r['version']==v and r['exact']]
            require(len(controls)==1 and all(x==0 for x in controls[0]['first_counts']),'native')
            require([r['trial'] for r in exact]==list(range(5 if name in ORDER else 1)),'trials')
            require(all(r['first_counts'][1] and r['outer_ns']>=r['first_ns']>=r['first_counts'][7] for r in exact),'clock')
            out.extend([B/med(controls[0]['warm_ns']),med(r['compile_ns'] for r in exact)/1e6,
                        med(r['first_ns'] for r in exact)/1e6,med(med(r['warm_ns'])/r['calls'] for r in exact)/1e3])
            if name in ORDER:
                require(all(r['index'][2]==v-36 and r['calls']==N and r['first_counts'][8]==int(v==37)
                             and r['long_outer']>=r['long_ns'] and 0<r['index'][1]<=(r['first_ns'] if v==37 else r['long_ns']) for r in exact),'index')
                require(len(set(r['warm_hash'] for r in subset if r['exact']))==1,'warm reference')
                out.append(med(r['index'][1] for r in exact)/1e6)
        print(out[0],*(f'{x:.5f}' for x in out[1:]))

if __name__=='__main__':
    if len(sys.argv)==2:report(sys.argv[1])
    else:race(Path(sys.argv[1]).resolve(),sys.argv[2],int(sys.argv[3]))
