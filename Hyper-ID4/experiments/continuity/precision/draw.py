import json,subprocess,sys
from pathlib import Path


def trial(program):
    return subprocess.check_output(program)


def keys(obj,k):
    return {r[k] for r in obj["records"]}


seed=Path("SEED").read_text().strip()
if seed==Path("../lab/SEED").read_text().strip():
    raise ValueError("repeated draw")
quiet=trial(["node","../segments/challenge.js",seed])
current=json.loads(quiet)
old=json.loads(Path("../segments/results.json").read_bytes())
for k in ("key","live"):
    if keys(current,k)&keys(old,k):
        raise ValueError("repeated quiet case")
resume=trial([sys.executable,"-B","../lab/splits.py",seed,"draw"])
images=keys(json.loads(resume)["draw"],"image")
prior=keys(json.loads(Path("../lab/results.json").read_bytes())["draw"],"image")
if len(images)!=32 or len(images|prior)!=64 or (images|prior)&(keys(current,"key")|keys(old,"key")):
    raise ValueError("repeated image")
build=Path(sys.argv[1])
(build/"resume.json").write_bytes(resume)
(build/"quiet.json").write_bytes(quiet)
