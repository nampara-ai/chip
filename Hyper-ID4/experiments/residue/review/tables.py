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
labels = ["Spectrum auto / Residue auto", "Native / Residue auto", "Probe disabled / enabled",
          "Spectrum explicit / Residue explicit", "Native / Residue explicit", "Fastest fixed / Residue auto"]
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
for category, count in [("shared",48),("all",60)]:
    print(f"## Paid histories for {category} ({count})\n")
    table(["Ratio","Primary","Repeat 2","Repeat 3","Primary W / T / L"],(
        [label]+[f'{score(s,category,"paid",key)[0]:.3f}' for s in series]+[
        f'{count-tie-len(loss)} / {tie} / {len(loss)}'] for label,key in zip(labels,names)
        for _,tie,loss in [score(p,category,"paid",key)]))
print("## Automatic selection relative to Spectrum\n")
table(["Group","Short","Long","Changed","Steady","Paid","Paid 2","Paid 3"],(
    [group]+[f'{score(p,group,b,"previous")[0]:.3f}' for b in blocks]+[
    f'{score(s,group,"paid","previous")[0]:.3f}' for s in series] for group in groups+["shared","all"]))
print("## Primary ratios by family and history\n")
table(["Family and history","Spectrum auto","Native","Probe off","Explicit gain over Spectrum","Explicit gain over native","Fastest fixed"],(
    [f"{group} {b}"]+[f'{score(p,group,b,k)[0]:.3f}' for k in names] for group in groups+["shared","all"] for b in blocks+["paid"]))
print("## Primary time and dispatch\n")
print("Times below are medians across the four graph medians per family, in milliseconds per paid history or per retained request. Route totals count each deterministic history once. F means feedback, N native, O orbit and A anchor. The raw ledgers include setup and failed attempt charges.\n")
def panel(g,b):
    values=[r["results"][b] for r in p["rows"] if r["facts"]["group"]==g]
    def ms(k):
        return f'{median(median(v[k]["ns"]) for v in values)/1e6:.4f}'
    def trace(k):
        a=Counter("".join(v[k]["trace"] for v in values))
        return " ".join(f"{n}{key}" for key,n in sorted(a.items()))
    return [g+" "+b]+[ms(k) for k in ["spectrum","residue","disabled","native","oldLaw","law"]]+[trace(k) for k in ["spectrum","residue"]]
table(["Graph","Spectrum","Residue","Probe off","Native","Spectrum law","Law","Spectrum routes","Residue routes"],
      [panel(g,b) for g in groups for b in blocks])
print("## Loss audit\n")
print("For Spectrum automatic divided by Residue automatic, the following lists every losing block by process, global graph index and family. Loss indices for all other method pairs are stored in the scores field of each [raw ledger](../evidence).\n")
def losses():
    for i,s in enumerate(series):
        for r,row in enumerate(s["rows"]):
            for j,b in enumerate(blocks):
                out=row["results"][b]
                a=median(out["spectrum"]["ns"])
                x=median(out["residue"]["ns"])
                assert (a<x) == (r*4+j in score(s,"all",b,"previous")[2])
                if a<x:
                    yield [i+1,r,row["facts"]["group"],b,f"{a/x:.4f}",out["spectrum"]["trace"],out["residue"]["trace"]]
table(["Process","Index","Family","History","Ratio","Spectrum routes","Residue routes"],losses())
print("Repeated processes use the same declarations, deadlines and host. They measure repeat variability. Treat the measured speedups as descriptive for this workload mix.")
