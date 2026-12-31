import copy
import importlib.util
import json
import statistics
import sys
from pathlib import Path

def check(ok):
    if not ok:
        raise ValueError("invalid evidence")

def load(name):
    return json.loads(Path(name).read_bytes())

def timing(root,timed):
    seed=Path("tests/SEED").read_text().strip()
    check(timed["seed"]==root["seed"]==seed)
    check(root["calls"]==712 and root["edits"]==40 and root["depths"]==128)
    check(root["splits"]==root["events"]==32 and timed["calls"]==48 and timed["edits"]==40)
    check(len(timed["records"])==len(root["records"])==8)
    cold=[]
    warm=[]
    for k,(a,b) in enumerate(zip(root["records"],timed["records"])):
        copy_b=dict(b)
        init=copy_b.pop("compile")
        first=copy_b.pop("first")
        reuse=copy_b.pop("warm")
        check(len(reuse)==5 and all(type(v) is int and v>0 for v in [init,first,*reuse]))
        cold.append(init+first)
        warm.extend(reuse)
        check(a==copy_b and a["i"]==k and bool(k%2)==a["down"])
        check(a["folded"]+a["compiled"]==1<<48 and a["periodRounds"]==0)
        x=int(a["value"],16)
        if a["down"]:
            x=(1<<64)-1-x
        n=a["rounds"]
        counts=[((x+n)>>(4*i))-(x>>(4*i)) for i in range(16)]
        cost=8 if a["down"] else 7
        check(n*5+cost*sum(counts[1:])+a["partial"]==1<<48)
        stores=[v+int(a["partial"]>=3+(cost-1)*j and (x+n+1)%16**j==0) for j,v in enumerate(counts)]
        check(a["counts"]==stores)
    return statistics.median(cold),statistics.median(warm)

def reject(fn,*args):
    try:
        fn(*args)
    except ValueError:
        return 1
    raise RuntimeError("accepted corruption")

def calibrate(name):
    path=Path(name)
    spec=importlib.util.spec_from_file_location("fit",path/"fit.py")
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    fn=module.train if name=="train" else module.samples
    data=load(path/"calibration.json")
    fn(data)
    rejections=0
    for i in range(4):
        broken=copy.deepcopy(data)
        if i==0:
            broken["rows"].pop()
        if i==1:
            broken["rows"][0]=broken["rows"][1]
        if i==2:
            broken["rows"][0][3][0][0][1]=-5
        if i==3:
            broken["rows"][1][2][0]=float("inf")
        rejections+=reject(fn,broken)
    return rejections

if __name__=="__main__":
    root=load("tests/results.json")
    timed=load(sys.argv[1])
    print("median cold and warm ns",*timing(root,timed))
    bad=0
    for i in range(5):
        other=copy.deepcopy(timed)
        row=other["records"][0]
        if i==0:
            row["warm"].pop()
        if i==1:
            row["counts"][2]+=1
        if i==2:
            row["compiled"]-=1
        if i==3:
            row["first"]=0
        if i==4:
            other["seed"]="broken"
        bad+=reject(timing,root,other)
    print("timing and training controls rejected",bad+calibrate("train")+calibrate("challenger"))
