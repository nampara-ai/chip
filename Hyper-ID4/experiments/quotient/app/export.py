import json
import sys
from pathlib import Path
from hashlib import sha256

root=Path(__file__).resolve().parent.parent/"stress"
sys.path.insert(0,str(root))
from images import image, FAMILIES

seed=(root/"SEED").read_text().strip()
boards=[]
for family in FAMILIES:
    for index in range(8):
        b,public,states,layout,witness=image(seed,family,index)
        boards.append(dict(family=family,index=index,board=b,states=states[:3],publish=public["devices"][0]["publish"]))
encoded=sorted(bytes(b["board"]["devices"][0]["rom"]) for b in boards)
if sha256(b"".join(encoded)).hexdigest()!=json.loads((root/"results.json").read_text())["image_hash"]:
    raise ValueError("holdout mismatch")
print(json.dumps(boards,separators=(",",":")))
