from check import *

def live(lib,old,budgets,wants):
    n=len(budgets)
    buf=(u*n)(*budgets)
    states=(State*n)()
    t=time.perf_counter_ns()
    dt=lib.timed(int(old),n,buf,states)
    wall=time.perf_counter_ns()-t
    require(0<dt<=wall,'bad timer')
    require([s.fields() for s in states]==wants,'state')
    return [dt,wall]

def main(lib):
    cpu=int(sys.argv[3])
    require(time.get_clock_info('perf_counter').implementation=='clock_gettime(CLOCK_MONOTONIC)','clock')
    os.sched_setaffinity(0,{cpu})
    require(os.environ.get('OMP_NUM_THREADS')=='1','one thread')
    oracle=Oracle(dst)
    rng=random.Random(901337)
    budgets=[LIMIT,10**9,10**12]+[rng.getrandbits(64) for _ in range(1021)]
    refs={k:[oracle.check(k,t)[0] for t in budgets] for k in ORDER}
    out={'panels':panels,'host':next(x.split(':')[1].strip() for x in Path('/proc/cpuinfo').read_text().splitlines() if x.startswith('model name')),
         'gcc':subprocess.check_output(['gcc','--version'],text=True).splitlines()[0],'freeze':pin['commit'],'cpu':cpu,'batch':len(budgets),'budgets':digest(budgets),'entries':[]}
    for i in range(7):
        for j in range(len(ORDER)):
            k=ORDER[(i+j)%len(ORDER)]
            require(lib.start(roms[k],len(roms[k]))==1,k)
            lib.bind_old()
            raw=(u*len(fields))()
            size=u()
            require(lib.old_stats(c.byref(size))==size.value==0,'fresh')
            row={'name':k,'trial':i,'answers':digest(refs[k]),'old_first':(i+j)%2==0}
            for old in [row['old_first'],not row['old_first']]:
                if old:
                    row['v37_first']=live(lib,True,budgets[:1],refs[k][:1])
                    row['v37_build']=lib.old_stats(c.byref(size))
                    row['v37_index']=size.value
                    require(0<row['v37_build']<=row['v37_first'][0] and size.value==8*1024*1024,'activation',row,size.value)
                else:
                    t=time.perf_counter_ns()
                    row['lab_build']=lib.construct(raw)
                    row['lab_outer']=time.perf_counter_ns()-t
                    require(0<row['lab_build']<=row['lab_outer'],'build')
                    row['lab_after_build']=live(lib,False,budgets[:1],refs[k][:1])
            for num in range(2):
                for old in [(i+j+num)%2==0,(i+j+num)%2!=0]:
                    row[('v37' if old else 'lab')+('_warmup' if num==0 else '_batch')]=live(lib,old,budgets,refs[k])
            require(lib.old_stats(c.byref(size))==row['v37_build'] and os.sched_getaffinity(0)=={cpu},'rebuild')
            out['entries'].append(row)
            (dst/'timing.json').write_text(json.dumps(out,indent=2)+'\n')
            print(i,k,row['v37_build'],row['lab_build'],row['v37_batch'][0],row['lab_batch'][0],flush=True)
            lib.unbind_old()
            lib.dispose()
    (dst/'timing.json').write_text(json.dumps(out,indent=2)+'\n')

if __name__=='__main__':main(load(compile_lib()))
