from hashlib import sha256
import json
from pathlib import Path
import sys

lab=Path(__file__).resolve().parents[1]/"lab"
sys.path.insert(0,str(lab))


def check(ok):
    if not ok:
        raise ValueError("invalid C replay input")


def state(s):
    check(len(s["ram"])==16 and all(0<=x<16 for x in s["ram"]))
    return [s["pc"],s["regs"],s["flags"],sum(x<<(4*j) for j,x in enumerate(s["ram"]))]


def emit(item,replies):
    d,=item["board"]["devices"]
    wires=item["board"]["wires"]
    check(len(d["watches"])==64 and len(d["rom"])==256)
    print(len(wires),len(item["inputs"]),d["publish"],*d["rom"])
    for w in d["watches"]:
        check(set(w)<={"op","ram"} and w["op"][0]==255)
        ram=w.get("ram",[])
        print(w["op"][1],len(ram),*(v for row in ram for v in row))
    for w in wires:
        check(w["source"]==w["target"]==0)
        print(w["trigger"],["set","xor","add"].index(w["mode"]),w["digit"],
              ["ram","reg","pc","flags"].index(w["field"]),w["index"],w["scale"]+128,w["bias"]+128)
    for s in item["inputs"]:
        print(*state(s))
    print(len(item["plans"]))
    for plan,group in zip(item["plans"],replies,strict=True):
        print(len(group))
        for (start,kind,budget),v in zip(plan["queries"],group,strict=True):
            method=["run","measure","runBig","measureBig"].index(kind)
            r=v["reply"]
            s,=r["states"]
            hit,=r["hits"]
            check(len(r["counts"])==len(wires) and 0<=int(budget)<=2**1025)
            print(start,method,budget,*state(s),hit,r["elapsed"],r["rounds"],r["partial"],*r["counts"])


def main():
    from study import records,encode
    if sys.argv[1:]==["dev"]:
        seed="0"*64
        rows=[None]*64
    else:
        check(len(sys.argv)==1)
        report=json.loads((lab/"results.json").read_text())
        seed=(lab/"SEED").read_text().strip()
        rows=report["records"]
        check(report["seed"]==seed and len(rows)==64)
    print(len(rows))
    for (item,replies),row in zip(records(seed),rows,strict=True):
        if row is not None:
            check(sha256(encode(item)).hexdigest()==row["inputs"])
            check(sha256(encode(replies)).hexdigest()==row["answers"])
        emit(item,replies)


if __name__=="__main__":
    main()
