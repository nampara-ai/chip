from pathlib import Path
import ctypes as c
import sys,os,json,random,hashlib,subprocess,statistics,time
here=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
dst=Path(sys.argv[2]).resolve()
dst.mkdir(exist_ok=True,parents=True)
sys.path.insert(0,str(root/'experiments/v3.7'))
from freeze import verify
from oracle import Oracle,ORDER,State,require,LIMIT,published
pin=verify()
roms=published()
panels=int(os.getenv('PANELS','1'))
require(panels in (1,8),'panel setting')
def compile_lib():
    libfile=dst/'blocks.so'
    subprocess.run(['gcc','-std=c17','-Wall','-Wextra','-Wpedantic','-Werror','-O3','-march=native','-shared','-fPIC','-I'+str(root),'-DPANELS='+str(panels),str(here/'blocks.c'),'-ldl','-o',str(libfile)],check=True)
    return libfile
def load(path):
    lib=c.CDLL(str(path))
    for k in ['construct','batch','timed','old_stats']:getattr(lib,k).restype=c.c_uint64
    lib.compare_scalar.argtypes=[c.c_uint64,c.c_uint]
    return lib
u=c.c_uint64
fields=['width','setup','span','block_count','rank','observations','characters','lap','model_bytes','seed']
def start(lib,raw):
    require(lib.start(raw,len(raw))==1,'unsupported')
    details=(u*len(fields))()
    dt=lib.construct(details)
    return dict(zip(fields,details)),dt
def grid(lib,info):
    m=info['block_count']+1
    cost=(u*m)()
    words=(c.c_uint32*m)()
    lib.blocks(cost,words)
    return list(cost),list(words)
def run(lib,budgets):
    m=len(budgets)
    ts=(u*m)(*budgets)
    states=(State*m)()
    rounds=(u*m)()
    spent=(u*m)()
    outer=time.perf_counter_ns()
    dt=lib.batch(m,ts,states,rounds,spent)
    require(0<dt<=time.perf_counter_ns()-outer,'time bracket')
    return [(s.fields(),r,d) for s,r,d in zip(states,rounds,spent)],dt
def digest(z):
    return hashlib.sha256(json.dumps(z,separators=(',',':')).encode()).hexdigest()
def verify_grid(lib,info,o,k):
    cost,words=grid(lib,info)
    for j,(price,word) in enumerate(zip(cost,words,strict=True)):
        r=j*info['span']//panels
        require(price==o.charge(k,r) and word==o.word(r),(k,'boundary',j))
    return cost,words
def checks(lib,work):
    o=Oracle(work)
    for k in ORDER:
        info,_=start(lib,roms[k])
        require(lib.compare_scalar(931752,4096)==1,'64-step scalar')
        cost,words=verify_grid(lib,info,o,k)
        print(k,'all block starts',len(cost),info,flush=True)
        rng=random.Random(120711)
        H=info['lap']
        intro=info['setup']
        cuts={0,1,2,info['block_count']-1,info['block_count']}
        cuts.update(rng.randrange(len(cost)) for _ in range(300))
        stops=set(range(1025))
        for j in cuts:
            for laps in [0,1,(LIMIT-intro-cost[j])//H]:
                for delta in [-1,0,1]:stops.add(intro+laps*H+cost[j]+delta)
        for b in [10**6,10**9,10**12,1<<26,1<<32,1<<63,LIMIT]:
            stops.update(range(b-5,b+6))
        stops.update(rng.getrandbits(64) for _ in range(4096))
        vec=sorted(t for t in stops if 0<=t<=LIMIT)
        got,_=run(lib,vec)
        for t,g in zip(vec,got,strict=True):
            ref=o.check(k,t)
            require(g==ref,(k,t,g,ref))
        print(k,'state/clock',len(vec),flush=True)
        result=dict(program=k,parameters=info,blocks=len(cost)-1,grid_sha=digest([cost,words]),calls=len(vec),inputs=digest(vec),answers=digest(got),packed_checks=4096)
        (work/(k+'.json')).write_text(json.dumps(result,indent=2)+'\n')
        lib.dispose()
if __name__=='__main__':
    checks(load(compile_lib()),dst)
