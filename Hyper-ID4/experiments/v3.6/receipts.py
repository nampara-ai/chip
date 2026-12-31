from hashlib import sha256
import json
import subprocess
import sys
from freeze import BASE,HERE,verify,sha
from predictions import BYTES,ROMS,EXACT,require,cpu_from,state
from coverage import ledger

ROOT=HERE/"results"
HISTORY=HERE/"baseline.json"


def parent(pin):
    inputs=json.loads((ROOT/"modules.jsonl").read_text().splitlines()[0])["inputs"]
    actual={}
    for name,digest in inputs.items():
        if name.startswith("build/"):
            continue
        raw=subprocess.check_output(["git","show",pin["base"]+":Hyper-ID4/"+name],cwd=BASE)
        actual[name]=sha256(raw).hexdigest()
        require(actual[name]==digest,name)
    return dict(commit=pin["base"],inputs=actual,binary=inputs["build/hyper_cpu"])


def check_builds(pin):
    history=json.loads(HISTORY.read_text())
    require(history["commit"]==pin["base"],"parent")
    engines={k:d for k,d in pin["sources"].items() if k.split("/")[0] in
             {"include","layer1","layer2","layer3","layer4","src"}}
    for path in ("modules.jsonl","scalar.jsonl"):
        require(sha(ROOT/path)==sha(ROOT/"confirm"/path),path)
    for row in map(json.loads,(ROOT/"modules.jsonl").read_text().splitlines()):
        new=row["label"] in ("E36","3.6")
        expected=dict(engines if new else history["inputs"])
        expected["build/hyper_cpu"]=pin["binary"] if new else history["binary"]
        require(row["inputs"]==expected,(row["name"],row["label"]))
    transfer=json.loads((ROOT/"transfer.json").read_text())
    require(transfer["binary"]==pin["binary"],"blind binary")
    require(sha(BASE/"tests/weighted.json")==pin["sources"]["experiments/v3.5/roms.json"],"test fixtures")
    print("Verified parent and candidate source and executable identities in 64 captures and two timing passes")


def circuit():
    boundaries=credited=0
    records=(ROOT/"circuit.jsonl").read_text().splitlines()
    for k,line in zip(ROMS,records,strict=True):
        r=json.loads(line)
        p=ROOT/"circuit"/(k+".jsonl")
        require(sha(p)==r["sha256"] and k==r["name"],"circuit input")
        raw=list(map(json.loads,p.read_text().splitlines()))
        last=raw.pop()
        require(last["matched"]==1==last["ok"] and last["nodes"]==1016 and last["transistors"]==2626 and
                last["cycles"]==len(raw)==r["cycles"] and r["peak_kcl"]==last["peak_kcl_A"]<=5e-13 and
                r["min_margin"]==min(t["margin_V"] for t in raw) and r["min_margin"]>0,"model")
        cpu=cpu_from((0,0,0,0))
        for i,t in enumerate(raw,1):
            op=BYTES[k][cpu.pc]
            require((t["cycle"],t["address"],t["instruction"])==(i,cpu.pc,op) and state(t)==cpu.step(op),(k,i))
            boundaries+=1
        require(0<=r["accelerated"]<=len(raw) and bool(r["accelerated"])==(k in EXACT),"anchor")
        credited+=r["accelerated"]
    print("Electrical model",boundaries,"replayed boundaries including",credited,"credited stops")


if __name__=="__main__":
    pin=verify()
    if sys.argv[1:]==["--record-parent"]:
        with HISTORY.open("x") as f:
            print(json.dumps(parent(pin),indent=2),file=f)
    if sys.argv[1:]==["--git"]:
        require(json.loads(HISTORY.read_text())==parent(pin),"git base mismatch")
    check_builds(pin)
    circuit()
    ledger(ROOT)
