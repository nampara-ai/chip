import hashlib,json,os,platform,subprocess,sys,tempfile,time
from pathlib import Path
from statistics import median

here=Path(__file__).resolve().parent
source=here/"nested.c"


def trial(cpu):
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"host"
        subprocess.run(["gcc","-O3","-std=c17","-Wall","-Wextra","-Wpedantic","-Werror",source,"-o",path],check=True)
        os.sched_setaffinity(0,{cpu})
        samples=[]
        for j in range(5):
            start=time.perf_counter_ns()
            p=subprocess.run([path],capture_output=True,check=True)
            samples.append(time.perf_counter_ns()-start)
            if p.stdout or p.stderr:
                raise ValueError("unexpected output")
        return dict(source=hashlib.sha256(source.read_bytes()).hexdigest(),cpu=cpu,system=platform.machine(),
                    compiler=subprocess.check_output(["gcc","-dumpfullversion"],text=True).strip(),
                    ns=samples,median_ns=median(samples),exit_code=0)


if __name__=="__main__":
    if sys.argv[1:]==["check"]:
        data=json.loads((here/"host.json").read_bytes())
        if (data["source"]!=hashlib.sha256(source.read_bytes()).hexdigest() or data["exit_code"] or
                len(data["ns"])!=5 or min(data["ns"])<=0 or data["median_ns"]!=median(data["ns"])):
            raise ValueError("invalid host ledger")
    else:
        print(json.dumps(trial(int(sys.argv[1])),indent=2))
