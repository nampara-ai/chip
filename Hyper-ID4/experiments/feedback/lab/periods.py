from generate import image
from truth import HERE, encode, require
import json
import subprocess


def check(seed,records):
    specs = []
    expected = []
    totals = []
    for j in range(8):
        board,states,meta = image(seed,"full",j)
        require(len(meta["groups"])==8)
        for k,s in enumerate(states):
            h = (s["regs"]>>8)&15
            clocks = 0
            counts = []
            for i in range(8):
                visits = 256**(8-i)*(3*h)**i
                sent = 3*h if i<7 else 0
                weight = 5*(256+48)+208*(2*i+1)+(48-sent)*(2*i+2)
                clocks += weight*(visits//256)
                counts += [visits,3*visits//16,visits//16]
            query = dict(start=s,mode="measure",n=str(1<<64),wide=True,init=True,orbit=True)
            specs.append(dict(board=board,queries=[dict(query,n="4096",wide=False,orbit=False),query]))
            require(records["diagnostics"][j]["family"]=="full")
            require(records["diagnostics"][j]["inputs"][k]["period_clocks"]==clocks)
            totals.append(dict(image=j,profile=k,operand=h,clocks=clocks,feedback=sum(counts[2::3])))
            expected.append((list(map(str,counts)),str(clocks)))
    rows = json.loads(subprocess.check_output(["node",HERE/"run.js"],input=encode(specs),timeout=90))
    for (_,row),(counts,t),spec in zip(rows,expected,specs,strict=True):
        require(row["orbit"]["counts"]==row["reply"]["counts"]==counts)
        require(row["orbit"]["clocks"]==row["reply"]["elapsed"]==t)
        require(row["reply"]["states"][0]["ram"]==spec["queries"][1]["start"]["ram"])
    return totals


if __name__=="__main__":
    records = json.loads((HERE/"results.json").read_text())
    seed = (HERE/"SEED").read_text().strip()
    require(seed==records["seed"])
    print(json.dumps(check(seed,records),indent=2,sort_keys=True))
