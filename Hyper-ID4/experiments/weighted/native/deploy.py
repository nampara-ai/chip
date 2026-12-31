import json
import os
import subprocess
import sys
import time

def measure(binary, i):
    start = time.perf_counter_ns()
    data = subprocess.check_output(["node","emit.js","deploy",str(i)])
    middle = time.perf_counter_ns()
    reply = subprocess.check_output([binary,"deploy"],input=data)
    end = time.perf_counter_ns()
    return [middle-start,end-middle,len(data),list(map(int,reply.split()))]

if __name__ == "__main__":
    trials=[]
    for repeat in range(3):
        for k in range(8):
            i = (k+3*repeat)%8
            trials.append([repeat,i,*measure(sys.argv[1],i)])
    print(json.dumps({"affinity":sorted(os.sched_getaffinity(0)),"runs":trials},indent=2))
