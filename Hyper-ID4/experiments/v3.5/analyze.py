import hashlib
import json
from statistics import geometric_mean
from pathlib import Path
from statistics import median
import sys

from measure import REPEATS, SAMPLES, rows, schedule
from prepare import digest
from queries import BATCH, CAPS, EXACT, FIELDS, checks, encoded, oracle, requests
from reference import BASE, BUDGET, ROMS, require, state
from sdk.runtime import _check


def timing(row, cpu, count, bracket):
    a,b = row["start"], row["stop"]
    require(row["entry"] == row["exit"] == cpu, "affinity")
    require(row["calls"] == count and type(row["elapsed"]) is int, "calls")
    require(0 < a < b and b-a == row["elapsed"], "timer")
    if bracket:
        require(row["low"] <= a < b <= row["high"], "timer containment")
    require(row["outer_start"] < row["outer_stop"], "outer")
    return row["elapsed"]/count


def correctness(data, labels):
    scalar = {}
    for name, row in zip(ROMS, data["scalar"], strict=True):
        require(name == row["name"] and row["hex"] == ROMS[name], "ROM")
        n = BUDGET[name]
        scalar[name] = _check(row["result"], n, "scalar")
        if name in EXACT:
            require(oracle(name, n)[0] == scalar[name], "reference")
    modules = {}
    inputs = {}
    for rec in data["modules"]:
        name, label = rec["name"], rec["label"]
        exact = label == "exact"
        key = (name,label)
        require(rec["hex"] == ROMS[name] and key not in modules, "module identity")
        require(rec["inputs"] == inputs.setdefault(label, rec["inputs"]), "build identity")
        n = BUDGET[name]
        cli, audit = rec["cli"], rec["audit"]
        require(_check(cli, n, "exact" if exact else "jit") == scalar[name] == tuple(audit["state"]), "state")
        counts = audit["counts"]
        require(all(type(v) is int and 0 <= v <= n for v in counts.values()), "counter domain")
        require(counts["plain"]+counts["region_cycles"]+counts["dynamic_cycles"]+counts.get("exact_cycles",0) == n, "debit")
        require(exact == ("exact_cycles" in counts) and cli["skipped_cycles"] == counts.get("exact_cycles",0), "mode")
        require((counts["dynamic_rounds"] == 0) == (counts["dynamic_cycles"] == 0), "rounds")
        if exact:
            _, r, d = oracle(name, n)
            require(counts["exact_rounds"] == r and counts["exact_cycles"] == d, "exact coverage")
        elif name == "lfsr32":
            require(counts["rounds"]*59 == counts["region_cycles"] == ((n-9)//59)*59, "fixed rounds")
        if label == "3.5":
            require(rec["packed"] == (name in FIELDS), "recognition")
            if name in FIELDS:
                _, r, d = oracle(name, n-counts["plain"]+2)
                require((r,d) == (counts["dynamic_rounds"],counts["dynamic_cycles"]), "carry rounds")
        modules[key] = rec
    require(set(modules) == {(name,v) for name in ROMS for v in labels} | {(name,"exact") for name in EXACT}, "coverage")
    require(inputs["exact"] == inputs["3.5"], "exact compiler")
    for name, value in inputs["3.5"].items():
        if not name.startswith("build/"):
            require(digest(BASE/name) == value, "stale source "+name)
    return modules, scalar


def replay(data, verbose=True):
    host = data["host"]
    labels, cpu = host["labels"], host["cpu"]
    require(labels in (["3.3","3.5"],["3.3","3.5","3.45"]), "labels")
    require(host["repeats"] == REPEATS and host["samples"] == SAMPLES and host["batch"] == BATCH and
            host["timer"] == "CLOCK_MONOTONIC_RAW" and host["omp"] == 1, "protocol")
    modules, scalar = correctness(data, labels)
    times = {(name,v):[] for name in ROMS for v in labels}
    order = ((name,i,v) for name,i,versions in schedule(labels) for v in versions)
    records = data["native"] + data["exact"]
    require(all(a["stop"] < b["start"] and a["outer_stop"] < b["outer_start"]
                for a,b in zip(records,records[1:])), "chronology")
    for (name,i,v), row in zip(order, data["native"], strict=True):
        require((row["name"],row["run"],row["label"]) == (name,i,v), "order")
        require(row["n"] == BUDGET[name] and row["state"] == encoded([scalar[name]]).hex(), "native endpoint")
        t = timing(row, cpu, 1, host.get("bracket"))
        if i:
            times[name,v].append(row["n"]/t)
    rates = {k:median(x) for k,x in times.items()}
    if verbose:
        print("Native Gcyc/s", *labels, "paired 3.5/3.3 median [min,max], identical .text to frozen")
        for name in ROMS:
            a, b = times[name,"3.3"], times[name,"3.5"]
            ratios = [y/x for x,y in zip(a,b)]
            same = modules[name,"3.3"]["sha256"]["code"] == modules[name,"3.5"]["sha256"]["code"]
            print(f"{name:11}", *[f"{rates[name,v]:7.3f}" for v in labels],
                  f"{median(ratios):6.3f} [{min(ratios):.3f},{max(ratios):.3f}]", same)
        for n in (12,16):
            print("geomean",n, *[round(geometric_mean(rates[k,v] for k in list(ROMS)[:n]),4) for v in labels])
    expected = ((name,cap,i,kind) for name in EXACT for cap in CAPS
                for i in range(SAMPLES+1) for kind in ("control","query"))
    batched = {}
    if verbose:
        print("Exact ns/query by upper budget", *CAPS)
    for (name,cap,i,kind), row in zip(expected, data["exact"], strict=True):
        require((row["name"],row["cap"],row["run"],row["kind"]) == (name,cap,i,kind), "query order")
        if i == 0 and kind == "control":
            ns = requests(cap)
            control = hashlib.sha256(encoded((0,0,0,n) for n in ns)).hexdigest()
            meta = checks(name, ns)[2]
        require(all(row[k] == v for k,v in meta.items()), "query inputs or debit")
        require(row["actual"] == (control if kind=="control" else meta["state_sha"]), "query endpoint")
        t = timing(row, cpu, BATCH, host.get("bracket"))
        if i:
            batched.setdefault((name,cap,kind),[]).append(t)
    if verbose:
        for name in EXACT:
            print(f"{name:11}", *[f"{median(batched[name,c,'query']):.2f}" for c in CAPS])
        print("control ns", median(t for k,x in batched.items() if k[2]=="control" for t in x))
        ratios = [r["elapsed"]/(r["outer_stop"] - r["outer_start"]) for r in data["native"]]
        print("Native inner/outer ratio min median max", min(ratios),median(ratios),max(ratios))
    cold = {}
    expected = ((i,name,mode) for i in range(3) for name in EXACT
                for mode in (("jit","exact") if i%2 == 0 else ("exact","jit")))
    for (i,name,mode), sample in zip(expected, data["cold"], strict=True):
        require((sample["run"],sample["name"],sample["mode"]) == (i,name,mode), "cold order")
        row = sample["result"]
        require(_check(row,BUDGET[name],mode) == scalar[name], "cold endpoint")
        require(row["skipped_cycles"] == (oracle(name,BUDGET[name])[2] if mode=="exact" else 0), "cold debit")
        require(sample["process_ns"] > 0 and 0 < row["compile_s"] <= row["wall_s"], "cold time")
        cold.setdefault((name,mode),[]).append(sample)
    if verbose:
        print("Cold median ms compile, process")
        for k,x in cold.items():
            print(*k, round(1e3*median(y["result"]["compile_s"] for y in x),2),
                  round(median(y["process_ns"] for y in x)/1e6,2))


def load(path):
    return dict(host=json.loads((path/"host.json").read_text()),
                **{k:rows(path/(k+".jsonl")) for k in ("scalar","modules","native","exact","cold")})


if __name__ == "__main__":
    replay(load(Path(sys.argv[1])))
