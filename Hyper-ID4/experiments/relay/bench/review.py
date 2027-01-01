from importlib.util import module_from_spec,spec_from_file_location
import json
from pathlib import Path
from statistics import median
import sys

parent=Path(__file__).resolve().parents[2]/"steward/bench"
spec=spec_from_file_location("steward_audit",parent/"audit.py")
audit=module_from_spec(spec)
spec.loader.exec_module(audit)
check=audit.check


def inspect(ledger,result,machine):
    audit.burst(ledger,result,machine)
    data=ledger["data"]
    names=data["ids"]
    trials={}
    for i,j,t,n in data["rows"]:
        if t>=0:
            trials[i,j,t]=n
    for tag,v in result["panel"].items():
        ids=[i for i,n in enumerate(names) if tag=="all" or n.endswith("."+tag)]
        ratios=[median(trials[i,3,t]/trials[i,2,t] for t in range(8)) for i in ids]
        check(v["direct"]["paired"],audit.distribution(ratios))
        check(v["direct"]["wins"],sum(x>1 for x in ratios))
        check(v["direct"]["speedup"],v["ns"]["prior"]/v["ns"]["auto"])


def read(f):
    return json.loads(Path(f).read_bytes())


if __name__=="__main__":
    manifest,*args=map(read,sys.argv[1:])
    if len(args)==2:
        args=[item[k] for item in args for k in ("ledger","result")]
    known,_,blind,_=args
    check(known["data"]["inputs"],read(parent/"burst.json")["data"]["inputs"])
    check(blind["data"]["inputs"],manifest["inputs"])
    check(manifest["prior"],308)
    check(manifest["calibration_grids"],36)
    check(len({row["rom"] for row in manifest["records"]}),8)
    for ledger,score in (args[:2],args[2:]):
        inspect(ledger,score,known["data"]["machine"])
        field=score["panel"]["all"]["direct"]
        field["wins"]+=1
        try:
            inspect(ledger,score,known["data"]["machine"])
        except ValueError:
            pass
        else:
            raise ValueError("damaged score accepted")
    print("Known and fresh histories, timing, paired effects, route selection and two altered scores verified")
