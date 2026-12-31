from pathlib import Path
from statistics import geometric_mean, median
import sys

from analyze import load, replay
from queries import CAPS, EXACT
from reference import ROMS, require


def main(paths):
    a, b = [load(path) for path in paths]
    for dataset in (a,b):
        replay(dataset, False)
    require(a["modules"] == b["modules"] and a["scalar"] == b["scalar"], "module or reference differences")
    require("bracket" not in a["host"] and a["host"] | {"bracket":True} == b["host"], "timer replication")
    rates, queries, cold = {}, {}, {}
    for dataset in (a,b):
        for x in dataset["native"]:
            if x["run"]:
                rates.setdefault((x["name"],x["label"]),[]).append(x["n"]/x["elapsed"])
        for x in dataset["exact"]:
            if x["run"] and x["kind"] == "query":
                queries.setdefault((x["name"],x["cap"]),[]).append(x["elapsed"]/x["calls"])
        for x in dataset["cold"]:
            cold.setdefault((x["name"],x["mode"]),[]).append(x)
    labels = a["host"]["labels"]
    print("Median Gcyc/s",*labels,"paired v3.5/v3.3 median min max wins/12")
    for name in ROMS:
        ratios = [new/old for old,new in zip(rates[name,"3.3"],rates[name,"3.5"], strict=True)]
        print(f"{name:11}",*[f"{median(rates[name,v]):7.3f}" for v in labels],
              f"{median(ratios):6.3f} {min(ratios):.3f} {max(ratios):.3f} {sum(r>1 for r in ratios)}/12")
    for n in (12,16):
        print("Geomean",n,*[round(geometric_mean(median(rates[k,v]) for k in list(ROMS)[:n]),4) for v in labels])
    print("Exact ns/query by upper budget",*CAPS)
    for name in EXACT:
        print(f"{name:11}",*[f"{median(queries[name,c]):.2f}" for c in CAPS])
    print("Exact batch mean range ns/query for upper budget 1 billion")
    for name in EXACT:
        xs = queries[name,10**9]
        print(name,round(min(xs),2),round(max(xs),2))
    print("Median cold ms compile, process")
    for k,series in cold.items():
        print(*k,round(median(x["result"]["compile_s"] for x in series)*1e3,2),
              round(median(x["process_ns"] for x in series)/1e6,2))
    print("v3.5 minimum native rate",min((speed,name) for (name,v),xs in rates.items() if v=="3.5" for speed in xs))


if __name__ == "__main__":
    main([Path(x) for x in sys.argv[1:]])
