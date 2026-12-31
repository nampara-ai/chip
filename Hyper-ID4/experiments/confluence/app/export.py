import json
import sys
from hashlib import sha256
from pathlib import Path

lab=Path(__file__).resolve().parents[1]/"lab"
sys.path.insert(0,str(lab))
from boards import image,need,TIE

results=json.loads((lab/"results.json").read_text())
out=[]
for record in results["records"]:
    family,index=record["family"],record["index"]
    board,starts,params=image(results["seed"],family,index)
    need(sha256(bytes(board["devices"][0]["rom"])).hexdigest()==record["rom"])
    out.append(dict(name=family.replace("-"," ").title()+" "+str(index),board=board,states=starts,public=str(TIE),order=params["order"]))
need(len(out)==32)
print(json.dumps(out,separators=(",",":")))
