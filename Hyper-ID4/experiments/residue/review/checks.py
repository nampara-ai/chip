import json
from pathlib import Path
from statistics import median

def read(name):
    return json.loads(Path("evidence",name+".json").read_text())

def table(head,rows):
    print("| "+" | ".join(head)+" |")
    print("| "+" | ".join(["---"]+["---:"]*(len(head)-1))+" |")
    for row in rows:
        print("| "+" | ".join(map(str,row))+" |")
    print()

a,b,c=[Path("evidence",k).read_text().strip() for k in ("SEED","TRANSFER_SEED","PHASE_SEED")]
assert len({a,b,c})==3
for k in ("race","repeat2","repeat3","memory","tail"):
    assert read(k)["seed"]==a
for k in ("phase1","phase2","phase3","networks"):
    assert read(k)["seed"]==c
for k in ("legacy","mixed","moving"):
    assert read(k)["seed"]==Path("../spectrum/evidence/SEED").read_text().strip()
assert read("prior")["seed"]==Path("../spectrum/evidence/TRANSFER_SEED").read_text().strip()
print("# Reconstructed counts and additional measurements\n")
m,t,d=map(read,["memory","tail","dense"])
assert m["failures"]==t["failures"]==d["failed"]==0
assert m["memory"]==29 and t["tail"]==t["fourth"]==t["pair"]==12
print("## Full-state candidates\n")
print("Every row is one original program. Transfer from a known family uses new parameters. The control rows test retention of input dependence. A refusal counts as zero coverage. The counts include repeated answers checked through different execution paths.\n")
table(["Program","Mode","Width","Spectrum","Residue","Kept rows","Giant","Comparisons"],(
    [f'{family} {r["index"]}',r.get("mode","feedback"),r.get("width",r.get("k",0)+1),
     "yes" if r["prior"] else r["priorReason"],"yes" if r["accepted"] else r["reason"],
     r.get("retain",""),r["giant"],r["comparisons"]]
    for family,panel in [("Memory",m),("Tail",t)] for r in panel["cases"]))
print("## Low two bits per digit\n")
assert d["panels"][-1]["seed"]==a
for q in d["panels"][:-1]:
    assert q["seed"]==Path("..",q["name"],"evidence","SEED").read_text().strip()
assert d["graphs"]==24 and d["projections"]==156 and d["giant"]==30
table(["Panel","Graph","Width","Deadline bits","Full build","Queries","Giant","Native"],(
    [panel["name"],r["index"],r["width"],r["deadlineBits"],"yes" if r["full"] else r["reason"],r["projections"],r["giant"],r["native"]]
    for panel in d["panels"] for r in panel["rows"]))
print("## Independent transfer\n")
u=read("transfer")
assert u["key"]==b and u["coverage"]["failed"]==0 and len(u["trials"])==18
table(["Graph","Class","Credited","Native","Full checks","Giant","Reason"],(
    [r["id"],r["family"],r["credit"],r["nativeMatches"],r["feedbackMatches"],r["hugeMatches"],r.get("refusal","")]
    for r in u["trials"]))
print("## Explicit construction and query cost\n")
print("Exploratory measurements after the original timing experiment. Every time is in milliseconds. For a single graph take one new compile plus build, one first distant query, and the medians of six repeats for the other columns. The table shows medians across graphs. Near deadlines are 200,000 plus the graph index within the cost panel. The distant deadlines are the corresponding wide queries from the correctness experiment.\n")
def costs():
    for key,count in [("memory",29),("tail",12),("dense",8)]:
        f=read(key+"-cost")
        assert f["family"]==key and f["seed"]==a
        rows=f["observations"]
        assert len(rows)==count and len(set(r["index"] for r in rows))==count
        columns=["build","first","native","warm","distant"]
        for r in rows:
            for k in columns:
                assert len(r[k])==(1 if k in columns[:2] else 6) and min(r[k])>0
        yield [key,count]+[f'{median(median(r[k]) for r in rows)/1e6:.4f}' for k in columns]
table(["Family","Graphs","Build","First distant","Native near","Warm near","Warm distant"], costs())
print("The dense timing requests the smaller observation. Native near includes forming the masked copy in that panel. Every other route returns all digits. The first distant call pays for lazy powering. The warm runs reuse the same inputs and deadlines. Each result is computed and checked against its family reference. The native reference is bounded in duration. The distant column has no corresponding native measurement.\n")
print("Run `OMP_NUM_THREADS=1 taskset -c 3 bash review/probe.sh` with a free CPU on the test host. It runs three fresh processes in order using the frozen laboratory functions and writes new observations to the build directory. A separate plan supplies native near answers. The near query on the compiled plan is primed once. Each of the six permutations of the three warm methods appears once per graph. One process per family, host variability and the repeated inputs limit comparisons. The host was shared with other development activity.\n")
print("## Separately frozen Phase study\n")
p=read("networks")
assert p["complete"]==24 and not p["failures"] and not p["refusals"]
table(["Group","Passed","Planned"],([k,p[k]["passed" if k!="controls" else "rejected"],p[k]["planned"]] for k in ("bounded","giant","controls")))
print("These checks use full states and hits. The giant reference exhibits a complete network recurrence. Native comparisons use the bounded group.")
