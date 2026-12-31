from hashlib import sha256
from pathlib import Path
import json
import sys

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))
from lab import images
from rank import generate


def build():
    seen = set()
    boards = []
    for directory, make, families, count, digest in (
        ("lab",images.image,images.FAMILIES+("control",),8,"images_sha256"),
        ("rank",generate.image,generate.families,4,"images"),
    ):
        seed = (root/directory/"SEED").read_text().strip()
        record = json.loads((root/directory/"results.json").read_text())
        group = []
        for family in families:
            for index in range(count):
                board,states,*_ = make(seed,family,index)
                rom = bytes(board["devices"][0]["rom"])
                if len(rom)!=256 or rom in seen:
                    raise ValueError("invalid or duplicate ROM")
                seen.add(rom)
                group.append(rom)
                method = "fallback" if family=="control" else "rank" if directory=="rank" else "context"
                boards.append(dict(method=method,board=board,states=states))
        if record["seed"]!=seed or sha256(b"".join(sorted(group))).hexdigest()!=record[digest]:
            raise ValueError("images differ from study")
    if len(seen)!=68:
        raise ValueError("ROM count")
    return dict(images=len(seen),digest=sha256(b"".join(sorted(seen))).hexdigest(),boards=boards)


if __name__=="__main__":
    print(json.dumps(build(),separators=(",",":")))
