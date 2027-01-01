from hashlib import sha256
import json
import os
from pathlib import Path
from statistics import median
import subprocess
import sys
from lower import BUILD,ROM,account,constants,lower


HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
SOURCE=HERE/"nested.c"


def require(test):
    if not test:
        raise ValueError("guest check failed")


def audit(exe,bounds):
    program=lower(bounds)
    observed=subprocess.check_output([exe,*map(str,bounds)],input=program)
    header,*rows=[list(map(int,r.split())) for r in observed.splitlines()]
    expected=account(bounds)
    cycles,checks,stepped=header
    require(cycles==expected["cycles"] and checks==4096*len(bounds))
    require(stepped==(cycles if cycles<=1000000 else 0))
    keys=("initializations","tests","bodies","underflows","high")
    for data,row in zip(rows,expected["rows"],strict=True):
        require(data==[row[key] for key in keys])
    return checks,stepped


def validate():
    BUILD.mkdir(parents=True,exist_ok=True)
    source=SOURCE.read_bytes()
    bounds=constants(source.decode())
    program=lower(bounds)
    ROM.write_bytes(program)
    exe=BUILD/"check"
    subprocess.run(["gcc","-std=c17","-O2","-Wall","-Wextra","-Wpedantic","-Werror","-I",ROOT/"include",HERE/"check.c","-o",exe],check=True)
    checks,_=audit(exe,bounds)
    smaller=[[v] for v in range(256)]+[[2]*8,[1]*8,[1,2,1,3,0,4,1,2],[3,16,32,2]]
    direct=sum(audit(exe,variant)[1] for variant in smaller)
    faults=0
    for j in range(len(bounds)):
        for offset in (7,8,11,15,16,17):
            altered=bytearray(program)
            altered[2+19*j+offset]^=1
            r=subprocess.run([exe,*map(str,bounds)],input=altered,stdout=subprocess.DEVNULL)
            require(r.returncode==1)
            faults+=1
    return dict(source=sha256(source).hexdigest(),rom=sha256(program).hexdigest(),size=len(program),checks=checks,
                direct_programs=len(smaller),direct_ticks=direct,damaged=faults,**account(bounds))


def runs(cpu,ticks,args,repeat):
    cmd=["taskset","-c",str(cpu),ROOT/"build/hyper_cpu","--rom",ROM,"--cycles",str(ticks),*args,"--repeat",str(repeat)]
    lines=subprocess.check_output(cmd,env={**os.environ,"OMP_NUM_THREADS":"1"}).splitlines()
    return [json.loads(r) for r in lines]


def race(cpu,result):
    subprocess.run(["make","-s","-C",ROOT,"build/hyper_cpu"],check=True)
    ticks=result["cycles"]
    flags=["--jit-only","--no-skip"]
    native=runs(cpu,ticks,flags,4)
    exact=runs(cpu,ticks,["--exact"],4)
    edges=[runs(cpu,ticks+i,flags,1)[0] for i in (-2,-1,1)]
    return record(cpu,result,native,exact,edges)


def record(cpu,result,native,exact,edges):
    model=next(s.split(":",1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines() if s.startswith("model name"))
    gcc=subprocess.check_output(["gcc","-dumpfullversion"],text=True).strip()
    return dict(host=dict(model=model,gcc=gcc,cpu=cpu,omp=1),reference=result,native=native,exact=exact,edges=edges)


def replay(data,result):
    require(data["reference"]==result)
    ticks=result["cycles"]
    def row(r,mode,index,delta):
        require(r["mode"]==mode and r["run"]==index)
        require(r["cycles"]==ticks+delta and r["pc"]==result["halt"]+min(delta,0))
        require(r["registers"]==31 and r["flags"]==4)
        require(r["ram"]==("0" if delta==-2 else "f")+"f"*15)
        require(r["l4_jit_cycles"]+r["skipped_cycles"]==r["cycles"])
        require(r["scalar_cycles"]==r["spec_committed"]==r["l2_cycle_jumped"]==r["l2_affine_jumped"]==r["l3_cycles_skipped"]==0)
        if mode=="jit_native":
            require(r["skipped_cycles"]==r["l4_exact_rounds"]==0)
            require(abs(r["cycles"]/(r["wall_s"]*1e9)-r["eff_ghz"])<1e-6)
        require(r["wall_s"]>=r["jit_s"]>=0 and (r["compile_s"]>0)==(index==1))
    for label,mode in [("native","jit_native"),("exact","exact_state")]:
        results=data[label]
        require(len(results)==4)
        for i,r in enumerate(results,1):
            row(r,mode,i,0)
        warm=median(r["wall_s"] for r in results[1:])
        print(label,dict(cold=results[0]["wall_s"],warm=warm,analytical=[r["skipped_cycles"] for r in results]))
        if label=="native":
            print("guest GHz",ticks/(1e9*warm))
    for edge,delta in zip(data["edges"],(-2,-1,1),strict=True):
        row(edge,"jit_native",1,delta)
    print(result)


if __name__=="__main__":
    result=validate()
    if sys.argv[1:]==["check"]:
        replay(json.loads((HERE/"measurements.json").read_text()),result)
    elif len(sys.argv)==3 and sys.argv[1]=="race":
        data=race(int(sys.argv[2]),result)
        replay(data,result)
        (BUILD/"measurements.json").write_text(json.dumps(data,indent=2)+"\n")
    else:
        raise SystemExit("report.py check | race CPU")
