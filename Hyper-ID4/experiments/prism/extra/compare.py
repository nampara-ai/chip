from pathlib import Path
import json
import sys


def read(path):
    return json.loads(path.read_text())


def require(test):
    if not test:
        raise ValueError("inconsistent trials")


root=Path(sys.argv[1])
bench=Path("bench")
first=read(bench/"summary.json")
data=read(bench/"ledger.json")["data"]
print("trial","group","stage","paired_wins","ratio","paired_median",*data["methods"],sep="\t")
for i in range(1,4):
    score=first if i==1 else read(root/f"run{i}.json")
    trial=read(bench/f"run{i}"/"ledger.json")["data"] if i>1 else data
    for key in ("methods","inputs","ids","proof"):
        require(trial[key]==data[key])
    for key in ("faults","calls","roms","reference","work","control"):
        require(first[key]==score[key])
    for group,values in score["groups"].items():
        for stage in ("cold","reuse","total"):
            stats=values[stage]
            r=stats["comparison"]["relay"]
            times=[round(stats["ns"][k]/1e6,6) for k in data["methods"]]
            print(i,group,stage,r["wins"],round(r["speedup"],6),round(r["paired"]["median"],6),*times,sep="\t")
