from statistics import median
from pathlib import Path
import json


def table(header, rows):
    print("| "+" | ".join(header)+" |")
    print("| "+" | ".join(["---"]+["---:"]*(len(header)-1))+" |")
    for row in rows:
        print("| "+" | ".join(map(str,row))+" |")
    print()


series=[json.loads(Path("evidence",f"phase{i}.json").read_text()) for i in (1,2,3)]
p=series[0]
families=list(dict.fromkeys(r["facts"]["group"] for r in p["rows"]))
histories=["short","long","changed","steady"]
print("# Phase timing and losses\n")
print("Each ratio is reference wall time divided by Phase wall time. Paid combines short, long and changed with equal weight. Each paid history starts from a fresh compiler and contains four calls. Steady uses six individual requests on a retained plan. The main comparison uses the four shared families with Spectrum as reference. See the [protocol](../phase/Timing.md).\n")
for ref in ["spectrum","residue","native"]:
    print(f"## {ref.capitalize()} reference\n")
    def summary():
        for g in ["shared","all"]+families:
            n=48 if g=="shared" else 60 if g=="all" else 12
            key=f"{g}.paid.{ref}"
            _,ties,lost=p["scores"][key]
            yield [g]+[f'{s["scores"][key][0]:.3f}' for s in series]+[
                f'{n-ties-len(lost)} / {ties} / {len(lost)}']+[
                f'{p["scores"][g+"."+b+"."+ref][0]:.3f}' for b in histories]
    table(["Panel","Paid","Repeat 2","Repeat 3","W / T / L","Short","Long","Changed","Steady"], summary())
print("## All three processes on the shared families\n")
table(["History","Reference","First","Second","Third"],(
    [b,ref]+[f'{s["scores"]["shared."+b+"."+ref][0]:.3f}' for s in series]
    for b in histories for ref in ["spectrum","residue","native"]))
print("## First process elapsed times\n")
print("Median of graph medians in milliseconds. The last column concatenates the four Phase session traces. X denotes the new route, N native, F feedback, A anchor and O orbit. The [raw ledgers](../evidence) retain every interval, route and loss index.\n")
def times():
    for g in families:
        for b in histories:
            rows=[r["results"][b] for r in p["rows"] if r["facts"]["group"]==g]
            yield [f"{g} {b}"]+[f'{median(median(r[k]["ns"]) for r in rows)/1e6:.4f}'
                for k in ["spectrum","residue","native","phase"]]+[" ".join(r["phase"]["trace"] for r in rows)]
table(["Block","Spectrum","Residue","Native","Phase","Traces"],times())
print("## All losses relative to Spectrum\n")
def losses():
    for j,s in enumerate(series):
        for i,r in enumerate(s["rows"]):
            for k,b in enumerate(histories):
                v=r["results"][b]
                ratio=median(v["spectrum"]["ns"])/median(v["phase"]["ns"])
                assert (ratio<1)==(4*i+k in s["scores"]["all."+b+".spectrum"][2])
                if ratio<1:
                    yield [j+1,i,r["facts"]["group"],b,f"{ratio:.4f}",v["spectrum"]["trace"],v["phase"]["trace"]]
table(["Process","Index","Group","History","Ratio","Spectrum","Phase"],losses())
print("All comparisons include the cost of the route that answered. The raw records retain all losses relative to each reference.")
