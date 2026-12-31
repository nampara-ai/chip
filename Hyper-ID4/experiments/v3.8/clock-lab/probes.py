from check import *
def main():
    path=dst/'probes.so'
    subprocess.run(['gcc','-std=c17','-O3','-march=native','-Wall','-Wextra','-Wpedantic','-Werror','-fPIC','-shared','-I'+str(root),'-DPANELS='+str(panels),str(here/'probes.c'),'-ldl','-o',str(path)],check=True)
    lib=load(path)
    o=Oracle(dst)
    rng=random.Random(40503)
    output={}
    for name in ORDER:
        raw=roms[name]
        m,_=start(lib,raw)
        trials=[]
        for i in range(32):
            t=rng.randrange(1,2**32-1)
            s=(9,0x4710+rng.randrange(16),i%16,(rng.getrandbits(32)<<32)|o.dll.word_ref(t))
            require(lib.start(raw,len(raw))==1,'entry')
            lib.alternate(c.byref(State.pack(s)))
            info=(u*len(fields))()
            lib.construct(info)
            require(info[7]==m['lap'],'independent of seed')
            budgets=[1,2,65,72,76,88,170,1024,4095,10**9,10**12,LIMIT]
            budgets+=[m['lap']+dd for dd in [-1,0,1]]
            budgets.extend(rng.getrandbits(64) for _ in range(49))
            answers,_=run(lib,budgets)
            for n,g in zip(budgets,answers,strict=True):
                expected=o.check(name,n,s,t)
                require(g==expected,(name,i,n,g,expected))
            trials.append((t,s,digest(budgets),digest(answers)))
        failures=[]
        for bug in range(5):
            info,_=start(lib,raw)
            costs,words=grid(lib,info)
            budgets=[info['setup']+costs[1]+offset for offset in [-1,0,1,71,94,198]]
            budgets+=[10**9,10**12,LIMIT,info['lap']+info['setup'],info['lap']+info['setup']-1]
            budgets+=[rng.getrandbits(64) for _ in range(32)]
            expected=[o.check(name,n) for n in budgets]
            require(run(lib,budgets)[0]==expected,'precondition')
            lib.perturb(bug)
            observed=run(lib,budgets)[0]
            bad=sum(a!=b for a,b in zip(observed,expected))
            if bug!=3:require(bad>0,(name,bug))
            failures.append(bad)
        require(lib.start(raw,len(raw))==1,name)
        incoming=(9,0x4710,15,(0xffffffff<<32)|m['seed'])
        lib.alternate(c.byref(State.pack(incoming)))
        lib.construct((u*len(fields))())
        extra=[o.charge(name,r) for r in range(2,130)]
        targets=[o.check(name,n,incoming,0) for n in extra]
        require(run(lib,extra)[0]==targets,'hold precondition')
        lib.perturb(3)
        lost=sum(a!=b for a,b in zip(run(lib,extra)[0],targets))
        require(lost>0,(name,'unobservable hold fault'))
        lib.dispose()
        output[name]=dict(seeds=len(trials),each=64,
                          starts_digest=digest(trials),edited_hold_bad=lost,edited_hold_total=len(extra),bad_answers=failures,total_per_mutation=len(budgets))
        print(name,output[name],flush=True)
    (dst/'probes.json').write_text(json.dumps(output,indent=2)+'\n')
if __name__=='__main__':main()
