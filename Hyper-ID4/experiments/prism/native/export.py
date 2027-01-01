from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import sys

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parents[1]/"steward/native"))
from emit import emit,check
lab=here.parent/"lab"
sys.path.insert(0,str(lab))
from study import records,encode


def output(mode,root):
    check(mode in ("dev","record"))
    if mode=="dev":
        seed="0"*64
        rows=[None]*64
    else:
        seed=(lab/"SEED").read_text().strip()
        report=json.loads((lab/"results.json").read_text())
        rows=report["records"]
        check(len(rows)==64 and report["seed"]==seed)
    with (root/"records").open("w") as main,(root/"cases").open("w") as probes:
        print(len(rows),file=main)
        for (item,answers),row in zip(records(seed),rows,strict=True):
            if row is not None:
                check(sha256(encode(item)).hexdigest()==row["inputs"])
                check(sha256(encode(answers)).hexdigest()==row["answers"])
            board=item["board"]
            device,=board["devices"]
            check(0<len(item["inputs"])<=32 and 0<len(board["wires"])<=64)
            for w in device["watches"]:
                check(all(mask&v==v for _,mask,v in w.get("ram",[])))
            with redirect_stdout(main):
                emit(item,answers)
            start=StringIO()
            with redirect_stdout(start):
                emit(dict(item,plans=[]),[])
            header=start.getvalue()
            check(header.endswith("\n0\n"))
            print(json.dumps(dict(board=board,inputs=item["inputs"],header=header[:-2])),file=probes)


if __name__=="__main__":
    output(sys.argv[1],Path(sys.argv[2]))
