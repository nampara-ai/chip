from pathlib import Path
from hashlib import sha256
import sys


def digest(path):
    return sha256(path.read_bytes()).hexdigest()+"  "+str(path)+"\n"


if __name__=="__main__":
    evidence=sys.argv[1:]==["evidence"]
    if not evidence and sys.argv[1:]:
        raise ValueError("freeze or evidence")
    name="EVIDENCE.sha256" if evidence else "FROZEN.sha256"
    files=list(Path("evidence").glob("*")) if evidence else [
        Path("Makefile"),Path("Protocol.md"),Path("../continuity/FROZEN.sha256"),
        *[p for folder in ("web","lab","app","tests") for p in Path(folder).glob("*") if p.is_file()]
    ]
    if evidence:
        files.extend([Path("README.md"),Path("FROZEN.sha256"),*Path("sdk").glob("*.md")])
    if Path(name).exists():
        raise FileExistsError(name)
    Path(name).write_text("".join(digest(p) for p in sorted(files)))
