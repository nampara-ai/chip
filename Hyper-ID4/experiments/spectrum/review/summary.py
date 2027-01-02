from pathlib import Path
from collections import Counter
import json

def data(name):
    return json.loads(Path("evidence", name+".json").read_text())

def number(value):
    return int(str(value).removesuffix("n"))

def table(head,rows):
    print("| "+" | ".join(head)+" |")
    print("| "+" | ".join(["---"]*len(head))+" |")
    for row in rows:
        print("| "+" | ".join(map(str,row))+" |")
    print()

primary = Path("evidence/SEED").read_text().strip()
second = Path("evidence/TRANSFER_SEED").read_text().strip()
assert primary!=second
assert all(data(f)["seed"]==primary for f in ["campaign","moving","mixed","race","repeat2","repeat3"])
assert all(data(f)["seed"]==second for f in ["memory","transfer"])
assert data("legacy")["seed"]==Path("../axis/evidence/SEED").read_text().strip()
assert data("drift")["seed"]==Path("../axis/evidence/TRANSFER_SEED").read_text().strip()
print("# Evidence by program family\n")
print("## Physical width and compiled coordinates\n")
print("Largest block excludes the separately evaluated affine baseline. Shared drivers may appear in several blocks. Comparisons include repeated methods and queries.\n")
def program(name):
    d=data(name)
    assert len(d["rows"])==48 and not d["failed"]
    for kind in dict.fromkeys(r["kind"] for r in d["rows"]):
        a=[r for r in d["rows"] if r["kind"]==kind]
        smaller=lambda key:sum(bool(r[key]) and max(r[key])<r["width"] for r in a)
        labels=Counter(r["method"] or r["reason"] or "full" for r in a)
        yield [name,kind,len(a),sum(x["accepted"] for x in a),smaller("previous"),smaller("widths"),
               max((max(r["widths"]) for r in a if r["widths"]),default="n/a"),
               ", ".join(f"{n} {k}" for k,n in labels.items()),sum(x["comparisons"] for x in a)]
table(["Draw","Family","Inputs","Laws","Axis smaller","Spectrum smaller","Largest block","Methods","Comparisons"],
      [*program("legacy"),*program("campaign")])
print("## Drifting clocks\n")
items=[]
for name in ["drift","moving"]:
    d=data(name)
    assert len(d["cases"])==12 and not d["failures"]
    for r in d["cases"]:
        assert r["ok"] and r["forgeryRejected"]
        span=max(x["span"]*(x["lead"]+x["cycle"])+1 for x in r["spans"])
        items.append([name,r["index"],number(r["period"]),r["ops"],span,r["bounded"],r["giant"],r["comparisons"]])
table(["Draw","Graph","Schedule length","Word nodes","Native ticks for cycles","Bounded","Giant","Checks"],items)
print("## Nonlinear rings\n")
d=data("mixed")
assert d["graphs"]==len(d["cases"])==12 and not d["failures"]
table(["Graph","Long bits","Observed pairs","Terms","Tape","Work","Checks"],
      ([r["index"],r["bits"],r["pairs"],r["terms"],r["tape"],r["work"],r["comparisons"]] for r in d["cases"]))
print("## Independent transfer and separate memory diagnostic\n")
d=data("transfer")
m=data("memory")
assert d["failed"]==0 and d["cases"]==len(d["ledger"])==len(m["cases"])==18
rows=[]
for r,b in zip(d["ledger"],m["cases"]):
    assert (r["index"],r["gain"])==(b["index"],b["gain"])
    if r["status"]=="checked":
        a=r["local"][0]
        route=a.get("method",a["type"])
        widths=", ".join(map(str,a.get("widths",[]))) or "full"
    else:
        assert r["status"]=="declined"
        route=r["reason"]
        widths="n/a"
    rows.append([r["index"],r["gain"],b["width"],route,widths,", ".join(map(str,b["chain"]["ranks"])),
                 number(b["tail"]) if b["accepted"] else "declined"])
table(["Profile","Gain","Digits","Spectrum","Blocks","Binary ranks","Memory replay ticks"],rows)
print("## Interaction order diagnostic\n")
print("Each witness column gives a wire mask in decimal and the elapsed ticks at a nonzero difference. The upper bound is the certificate from the propagation analysis or the total wire count. Full details are in [order.json](../evidence/order.json).\n")
rows=[]
for panel,records in data("order").items():
    assert len(records)==8
    for r in records:
        z=r["witnesses"][str(r["degree"])]
        assert r["degree"]<=r["upper"]<=r["w"] and any(z["delta"])
        assert r["literal"]==2**r["degree"] and z["mask"].bit_count()==r["degree"]
        rows.append([panel,r["index"],r["w"],r["degree"],r["upper"],z["mask"],number(z["at"]),r["literal"]])
table(["Panel","Index","Wires","Witness order","Upper bound","Mask","Tick","Literal runs"],rows)
print("See [interaction order](Order.md) for the precise lower bound and the [memory experiment](Memory.md) for the separate rank sequences.")
