import argparse
from concurrent.futures import ProcessPoolExecutor
import ctypes as c
import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1]
PARENT = "8cc4a73431d510ac86a4a8d9ff13f079e522d036"
sys.path.insert(0,str(HERE.parent/"v3.6"))
from collect import capture
from predictions import ROMS, BUDGET, require, state, COLD
from prepare import digest, get
from sdk.runtime import _check

LABELS = ("3.6","3.7")
VARIANTS = ("3.6","E36","3.7","E37")
STREAM = ("stream_bytes","stream_build_ns","stream_probes","stream_history")


def pin(version):
    item=json.loads((HERE.parent/("v"+version)/"FROZEN.json").read_text())
    if version=="3.7":
        require(item["base"]==PARENT,"parent commit")
    return item


def verify(tree,version):
    frozen=pin(version)
    for k,h in frozen["sources"].items():
        require(digest(tree/k)==h,("source drift",k))
    require(frozen["sources"]["experiments/v3.5/roms.json"]==digest(HERE.parent/"v3.5/roms.json"),"wrong ROM set")
    return digest(tree/"build/hyper_cpu")


def gather(job):
    name,v,tree,work=job
    n=BUDGET[name]
    if v=="scalar":
        proc=subprocess.check_output([tree/"build/hyper_cpu","--baseline","--hex",ROMS[name],"--cycles",str(n)],timeout=300)
        r=json.loads(proc)
        _check(r,n,"scalar")
        row=dict(name=name,label=v,hex=ROMS[name],result=r)
    else:
        directory=work/(name+"-"+v)
        row=capture(name,v,tree,directory)
        _check(row["cli"],n,"exact" if v.startswith("E") else "jit")
        if v=="E37":
            lib=c.CDLL(str(directory/"audit.so"))
            for k in ("edge_rounds","edge_cycles"):
                row["audit"]["counts"][k]=get(lib,"stride_"+k).value
            if name in COLD:
                row["audit"]["stream"]={k:get(lib,k).value for k in STREAM}
    print(name,v,"checked",flush=True)
    return row


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("version",choices=LABELS)
    parser.add_argument("tree",type=Path)
    parser.add_argument("work",type=Path)
    parser.add_argument("--workers",type=int,default=3)
    a=parser.parse_args()
    os.environ["OMP_NUM_THREADS"]="1"
    work=a.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    tree=a.tree.resolve()
    frozen=verify(tree,a.version)
    print("Engine",a.version,frozen,"release binary match",frozen==pin(a.version)["binary"],flush=True)
    versions=VARIANTS[:2]+("scalar",) if a.version=="3.6" else VARIANTS[2:]
    jobs=[(k,v,tree,work) for k in ROMS for v in versions]
    with (work/(a.version+".jsonl")).open("x") as out, ProcessPoolExecutor(a.workers) as pool:
        for r in pool.map(gather,jobs):
            if r["label"]!="scalar":
                require(r["inputs"]["build/hyper_cpu"]==frozen,"capture executable drift")
            print(json.dumps(r),file=out,flush=True)
    require(verify(tree,a.version)==frozen,"executable drift")


if __name__=="__main__":
    main()
