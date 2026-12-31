import json
from collections import Counter
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

lab=Path(__file__).resolve().parents[1]/"lab"
sys.path.insert(0,str(lab))
from study import FAMILIES,NAMES,construct,encode,need


def state(s):
    return [s["pc"],s["regs"],s["flags"],"".join(format(x,"x") for x in reversed(s["ram"]))]


def emit(case,answers):
    d,=case["board"]["devices"]
    wires=case["board"]["wires"]
    need(len(case["plans"])==len(answers)==3)
    print(len(d["watches"]),len(wires),d["publish"],8,*d["rom"])
    for w in d["watches"]:
        ram=w.get("ram",[])
        need(set(w)<=set(["op","ram"]))
        print(*w["op"],0,0,0,0,0,0,len(ram),*(v for row in ram for v in row))
    for w in wires:
        need(w["source"]==w["target"]==0)
        print(w["trigger"],["set","xor","add"].index(w["mode"]),w["digit"],
              ["ram","reg","pc","flags"].index(w["field"]),w["index"],w["scale"],w["bias"])
    for s in case["inputs"]:
        print(*state(s))
    for p,replies in zip(case["plans"],answers,strict=True):
        print("P",len(replies))
        for (side,kind,t),v in zip(p["queries"],replies,strict=True):
            r=v["reply"]
            print("Q",side,int(kind.startswith("measure")),t,*state(r["states"][0]),r["hits"][0],
                  r["elapsed"],r["rounds"],r["partial"],*r["counts"],v["built"],
                  int(v["joined"]),int(v["shared"]),int(v["restored"]),v["evicted"],
                  v["depth"],v["hops"],int(v["interior"]),v["slots"],v["reusedClocks"])
            if v["joined"]:
                j=v["join"]
                print("J",dict(anchor=1,interior=2)[j["kind"]],j["id"],*state(j["state"]),
                      *(x for k in ["source","donor"] for x in [j[k]["clocks"],j[k]["rounds"],*j[k]["counts"]]))


report=json.loads((lab/"results.json").read_text())
seed=(lab/"SEED").read_text().strip()
need(seed==report["seed"] and report["names"]==list(NAMES))
need(len(report["records"])==32)
roms=set()
print(64)
for i,record in enumerate(report["records"]):
    family,index=FAMILIES[i//8],i%8
    cases,_,params=construct(seed,family,index,Counter())
    rom=bytes(cases[0]["board"]["devices"][0]["rom"])
    need(record["family"]==family and record["index"]==index and sha256(rom).hexdigest()==record["rom"])
    roms.add(rom)
    need(sha256(encode(cases)).hexdigest()==record["inputs"])
    answers=json.loads(subprocess.check_output(["node",lab/"run.js"],input=encode(cases)))
    need(sha256(encode(answers)).hexdigest()==record["answers"])
    for case,group in zip(cases,answers,strict=True):
        emit(case,group)
need(len(roms)==32 and sha256(b"".join(sorted(roms))).hexdigest()==report["images_sha256"])
