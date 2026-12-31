import json
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

lab=Path(__file__).resolve().parents[1]/"lab"
sys.path.insert(0,str(lab))
from study import FAMILIES,NAMES,TIE,encode,image,need,prepare


def state(s):
    return [s["pc"],s["regs"],s["flags"],"".join(format(x,"x") for x in reversed(s["ram"]))]


def emit(case,answers):
    d,=case["board"]["devices"]
    wires=case["board"]["wires"]
    need(len(case["plans"])==len(answers)==8)
    print(len(d["watches"]),len(wires),d["publish"],8,*d["rom"])
    for w in d["watches"]:
        ram=w.get("ram",[])
        need(set(w)<=set(["op","ram"]))
        print(*w["op"],0,0,0,0,0,0,len(ram),*(v for row in ram for v in row))
    for w in wires:
        need(w["source"]==w["target"]==0)
        print(w["trigger"],["set","xor","add"].index(w["mode"]),w["digit"],
              ["ram","reg","pc","flags"].index(w["field"]),w["index"],w["scale"],w["bias"])
    for p,replies in zip(case["plans"],answers):
        need(len(replies)==len(p["queries"]))
        x,y=p["inputs"]
        join=replies[1]["join"]
        print("P",*state(x),*state(y),len(replies),int(bool(join)))
        if join:
            print("J",*state(join["state"]),*(v for k in ["source","donor"]
                    for v in [join[k]["clocks"],join[k]["rounds"],*join[k]["counts"]]))
        for (side,kind,t),reply in zip(p["queries"],replies):
            r=reply["reply"]
            print("Q",side,int(kind.startswith("measure")),t,*state(r["states"][0]),r["hits"][0],
                  r["elapsed"],r["rounds"],r["partial"],*r["counts"],reply["built"],
                  int(reply["joined"]),int(reply["shared"]),int(reply["restored"]))


report=json.loads((lab/"results.json").read_text())
seed=(lab/"SEED").read_text().strip()
need(seed==report["seed"] and list(NAMES)==report["pairs"])
need(len(report["records"])==32)
roms=set()
print(64)
for i,record in enumerate(report["records"]):
    family,index=FAMILIES[i//8],i%8
    board,starts,params=image(seed,family,index)
    rom=bytes(board["devices"][0]["rom"])
    need(record["family"]==family and record["index"]==index and sha256(rom).hexdigest()==record["rom"])
    roms.add(rom)
    cases=[]
    for public in [0,TIE]:
        b=deepcopy(board)
        b["devices"][0]["publish"]=str(public)
        cases.append(prepare(b,starts,params,Counter(),index)[0])
    need(sha256(encode(cases)).hexdigest()==record["inputs"])
    answers=json.loads(subprocess.check_output(["node",lab/"run.js"],input=encode(cases)))
    need(sha256(encode(answers)).hexdigest()==record["answers"] and len(answers)==2)
    for case,groups in zip(cases,answers):
        emit(case,groups)
need(len(roms)==32 and sha256(b"".join(sorted(roms))).hexdigest()==report["images_sha256"])
