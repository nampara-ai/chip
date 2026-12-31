import sys
import json
import hashlib
from pathlib import Path

here=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(here))
from lab import generate
from span import images


def study():
    seen=set()
    boards=[]
    for directory,module in (("lab",generate),("span",images)):
        seed=(here/directory/"SEED").read_text().strip()
        for family in list(module.FAMILIES)+(["control"] if directory=="lab" else []):
            for j in range(12 if family=="control" else 8):
                b,states,*_=module.image(seed,family,j)
                rom=bytes(b["devices"][0]["rom"])
                if rom in seen:
                    raise ValueError("duplicate ROM")
                seen.add(rom)
                boards.append(dict(family=family,board=b,states=states))
    if len(seen)!=92:
        raise ValueError("ROM count")
    return dict(images=len(seen),digest=hashlib.sha256(b"".join(sorted(seen))).hexdigest(),boards=boards)


if __name__=="__main__":
    print(json.dumps(study(),separators=(",",":")))
