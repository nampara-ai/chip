import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/"steward/native"))
from emit import emit,check

data=json.loads(Path(sys.argv[1]).read_text())
check(len(data)==80)
print(len(data))
for case in data:
    inputs=[f["input"] for f in case["frames"]]
    replies=[dict(reply=f["expected"]) for f in case["frames"]]
    check(len(inputs)==case["uses"])
    queries=[(i,"measure",case["target"]) for i in range(len(inputs))]
    emit(dict(board=case["board"],inputs=inputs,plans=[dict(queries=queries)]),[replies])
