from hashlib import sha256
from pathlib import Path
import json
import sys

root = Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/"lab"))
from boards import population

seed = (root/"lab/SEED").read_text().strip()
record = json.loads((root/"lab/results.json").read_text())
images = set()
boards = []
for family,index,(board,states,_) in population(seed):
    rom = bytes(board["devices"][0]["rom"])
    if len(rom)!=256 or rom in images:
        raise ValueError("invalid image")
    images.add(rom)
    boards.append(dict(board=board,states=states))
digest = sha256(b"".join(sorted(images))).hexdigest()
if len(images)!=32 or record["images_sha256"]!=digest or record["seed"]!=seed:
    raise ValueError("image digest mismatch")
print(json.dumps(dict(images=len(images),digest=digest,boards=boards),separators=(",",":")))
