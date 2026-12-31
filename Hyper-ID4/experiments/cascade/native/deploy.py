import json
import os
import platform
import subprocess
import sys
from pathlib import Path
from time import perf_counter_ns

def run(number):
    start=perf_counter_ns()
    wire=subprocess.check_output(["node","emit.js","deploy",str(number)])
    ready=perf_counter_ns()
    result=subprocess.check_output([sys.argv[1],"deploy"],input=wire)
    end=perf_counter_ns()
    return [number,len(wire),int(result),ready-start,end-ready]

if __name__=="__main__":
    model=next(s.split(":",1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines() if s.startswith("model name"))
    output={"cpu":model,"kernel":platform.release(),"affinity":sorted(os.sched_getaffinity(0)),
            "compiler":subprocess.check_output(["gcc","--version"],text=True).splitlines()[0],
            "node":subprocess.check_output(["node","--version"],text=True).strip(),
            "runs":[run((i+2*j)%6) for j in range(3) for i in range(6)]}
    print(json.dumps(output,indent=2))
