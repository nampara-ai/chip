import sys
import json
import subprocess
from hashlib import sha256
from pathlib import Path

root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/"lab"))
sys.path.insert(0,str(root/"stress"))
from boards import population
from images import image, FAMILIES


def read(p):
    return json.loads((root/p).read_text())


def rom(d):
    data=bytes(d["devices"][0]["rom"])
    if len(data)!=256:
        raise ValueError("ROM length")
    return data


def check(group,digest,n):
    if len(group)!=n or len(set(group))!=n or sha256(b"".join(sorted(group))).hexdigest()!=digest:
        raise ValueError("image mismatch")


old=root.parent/"context"
existing=json.loads(subprocess.check_output([sys.executable,"-B",old/"native/inputs.py"]))
parent=[rom(b["board"]) for b in existing["boards"]]
for path in ["bench","adaptive/race"]:
    parent.extend(rom(g["b"]) for g in read(old/path/"ledger.json")["data"]["stimuli"] if not g["known"] and g["track"]!="long")
check(parent,read(old/"tests/complete.json")["digest"],164)
a=read("lab/results.json")
b=read("stress/results.json")
hist=[]
new=[]
for family,index,(board,*_) in population(a["seed"]):
    (hist if family=="prior" else new).append(rom(board))
extreme=[rom(image(b["seed"],family,index)[0]) for family in FAMILIES for index in range(8)]
check(extreme,b["image_hash"],24)
check(hist+new,a["images_sha256"],32)
all_new=extreme+new
if len(set(hist)&set(parent))!=8 or len(set(all_new+parent))!=212:
    raise ValueError("cross-study duplicate")
print(json.dumps(dict(context=len(parent),reused=len(hist),fresh=len(all_new),digest=sha256(b"".join(sorted(all_new))).hexdigest())))
