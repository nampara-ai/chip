from collections import Counter
import json
from pathlib import Path
from statistics import median

def load(name):
    return json.loads(Path("evidence",name+".json").read_text())

series = [load(f) for f in ["race","repeat2","repeat3"]]
p = series[0]
assert len({s["seed"] for s in series}) == 1
assert p["seed"] == Path("evidence/SEED").read_text().strip()
groups = list(dict.fromkeys(r["facts"]["group"] for r in p["rows"]))
names = ["previous","native","probe","direct","explicit","best"]
labels = ["Axis auto / Spectrum auto", "Native / Spectrum auto", "Probe disabled / enabled",
          "Axis explicit / Spectrum explicit", "Native / Spectrum explicit", "Fastest fixed / Spectrum auto"]
blocks = ["short","long","changed","steady"]
def score(s,g,b,m):
    return s["scores"][".".join([g,b,m])]

def table(headers, rows):
    print("| "+" | ".join(headers)+" |")
    print("| "+ " | ".join(["---"]+["---:"]*(len(headers)-1))+" |")
    for r in rows:
        print("| "+" | ".join(map(str,r))+" |")
    print()

print("# Measured wall time\n")
print("The unit of comparison is a paired ratio of median elapsed times. A value above one favors the denominator. Each paid panel contains four requests, including construction. Steady uses a retained plan. See [timing definitions](../sdk/Timing.md).\n")
print("## Paid histories\n")
table(["Ratio","Primary","Repeat 2","Repeat 3","Primary W / T / L"],(
    [label]+[f'{score(s,"all","paid",key)[0]:.3f}' for s in series]+[
    f'{48-tie-len(loss)} / {tie} / {len(loss)}'] for label,key in zip(labels,names)
    for _,tie,loss in [score(p,"all","paid",key)]))
print("## Automatic selection relative to Axis\n")
table(["Group","Short","Long","Changed","Steady","Paid","Paid 2","Paid 3"],(
    [group]+[f'{score(p,group,b,"previous")[0]:.3f}' for b in blocks]+[
    f'{score(s,group,"paid","previous")[0]:.3f}' for s in series] for group in groups+["all"]))
print("## Primary ratios by family and history\n")
table(["Family and history","Axis auto","Native","Probe off","Explicit gain over Axis","Explicit gain over native","Fastest fixed"],(
    [f"{group} {b}"]+[f'{score(p,group,b,k)[0]:.3f}' for k in names] for group in groups+["all"] for b in blocks+["paid"]))
print("## Primary time and dispatch\n")
print("Times below are medians across the four graph medians per family, in milliseconds per paid history or per retained request. Route totals count each deterministic history once. F means feedback, N native, O orbit and A anchor. The raw ledgers include setup and failed attempt charges.\n")
def panel(g,b):
    values=[r["results"][b] for r in p["rows"] if r["facts"]["group"]==g]
    def ms(k):
        return f'{median(median(v[k]["ns"]) for v in values)/1e6:.4f}'
    def trace(k):
        a=Counter("".join(v[k]["trace"] for v in values))
        return " ".join(f"{n}{key}" for key,n in sorted(a.items()))
    return [g+" "+b]+[ms(k) for k in ["axis","spectrum","disabled","native","oldLaw","law"]]+[trace(k) for k in ["axis","spectrum"]]
table(["Graph","Axis","Spectrum","Probe off","Native","Axis law","Law","Axis routes","Spectrum routes"],
      [panel(g,b) for g in groups for b in blocks])
print("## Loss audit\n")
print("For Axis automatic divided by Spectrum automatic, the following lists every losing block by process, global graph index and family. Loss indices for all other method pairs are stored in the scores field of each [raw ledger](../evidence).\n")
def losses():
    for i,s in enumerate(series):
        for r,row in enumerate(s["rows"]):
            for j,b in enumerate(blocks):
                out=row["results"][b]
                a=median(out["axis"]["ns"])
                x=median(out["spectrum"]["ns"])
                assert (a<x) == (r*4+j in score(s,"all",b,"previous")[2])
                if a<x:
                    yield [i+1,r,row["facts"]["group"],b,f"{a/x:.4f}",out["axis"]["trace"],out["spectrum"]["trace"]]
table(["Process","Index","Family","History","Ratio","Axis routes","Spectrum routes"],losses())
print("Repeated processes use the same declarations, deadlines and host. They measure repeat variability. Treat the measured speedups as descriptive for this workload mix.")
