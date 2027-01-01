from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[1]
parent=root.parent/"steward"
sys.path.insert(0,str(parent/"native"))
from emit import emit,check,lab
from study import build,encode

seed=(lab/"SEED").read_text().strip()
report=json.loads((lab/"results.json").read_text())
check(seed==report["seed"])
driver=(lab/"run.js").read_text().replace('require("../web/steward.js")','require("./web/relay.js")')
check('require("./web/relay.js")' in driver)
print(len(report["records"]))
for (item,_,_),prior in zip(build(seed,Counter()),report["records"],strict=True):
    check(sha256(encode(item)).hexdigest()==prior["inputs"])
    answers=json.loads(subprocess.check_output(["node","-e",driver],input=encode(item),cwd=root))
    emit(item,answers)
