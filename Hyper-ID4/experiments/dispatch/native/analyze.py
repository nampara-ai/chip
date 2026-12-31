import csv
import json
from pathlib import Path
from statistics import median
import sys

header = "round,policy,phase,calls,signals,routes,setup,setup_cpu,wall,cpu,dense,sparse,switches,gap,dense_cost,sparse_cost,queries,replays,native,folded".split(",")
modes = ("auto", "dense", "sparse")
events = [0,1024,0,1024,2048,256,0]
stops = [1,1025,1,1025,1025,257,1]


def require(x):
    if not x:
        raise ValueError("bad ledger")


def load(path):
    with Path(path).open() as stream:
        reader = csv.DictReader(stream)
        require(reader.fieldnames == header)
        return [{k:v if k == "policy" else int(v) for k,v in row.items()} for row in reader]


def check(rows, audit):
    rounds = 1 if audit is None else 8
    require(len(rows) == 21*rounds)
    for j,row in enumerate(rows):
        i, offset = divmod(j,21)
        slot, phase = divmod(offset,7)
        mode = modes[(slot+i)%3]
        require((row["round"],row["policy"],row["phase"]) == (i,mode,phase))
        require(all(row[key] >= 0 for key in header if key != "policy"))
        require(row["signals"] == events[phase] and row["calls"] == stops[phase])
        require(row["routes"] == 16384 and row["dense"]+row["sparse"] == 4096)
        require(0 < row["dense_cost"] <= 65535 and 0 < row["sparse_cost"] <= 65535)
        require(row["gap"] <= 4096 and row["queries"] >= row["replays"])
        require(row["folded"] <= 16*row["sparse"] <= row["native"]+row["folded"])
        if not row["replays"]:
            require(row["native"]+row["folded"] == 16*row["sparse"])
        if mode != "auto":
            require(row[mode]==4096 and not row["switches"])
        if audit is None:
            require(not any(row[k] for k in header[6:10]))
        else:
            original = audit[7*modes.index(mode)+phase]
            require(row["wall"] and row["cpu"])
            require(all((row[k] > 0) == (phase == 0) for k in header[6:8]))
            require(all(row[k] == original[k] for k in header[10:]))
    require(sum(r["switches"] for r in rows[:7]) >= 4)


def summarize(rows):
    result = {}
    for mode in modes:
        data = [r for r in rows if r["policy"] == mode and r["round"]]
        one = data[:7]
        record = dict(switches=sum(r["switches"] for r in one),replays=sum(r["replays"] for r in one),
                      folded=sum(r["folded"] for r in one),dense=sum(r["dense"] for r in one))
        for metric,setup in (("wall","setup"),("cpu","setup_cpu")):
            totals = [sum(r[metric]+r[setup] for r in data if r["round"] == j) for j in range(1,8)]
            record[metric] = dict(min_ns=min(totals),max_ns=max(totals),median_ns=median(totals),
                                  by_phase_ns=[median(r[metric] for r in data if r["phase"]==k) for k in range(7)],
                                  setup_ns=median(r[setup] for r in data if not r["phase"]))
        result[mode] = record
    return result


def main():
    audit = load(sys.argv[1])
    rows = load(sys.argv[2])
    check(audit,None)
    check(rows,audit)
    for field in header:
        changed = rows[0].copy()
        changed[field] = "sparse" if field == "policy" else 0 if field in header[6:10] else changed[field]+1
        try:
            check([changed,*rows[1:]],audit)
        except ValueError:
            continue
        raise ValueError("undetected mutation "+field)
    print(json.dumps(dict(rows=len(rows),mutations=len(header),results=summarize(rows)),sort_keys=True,indent=2))


if __name__=="__main__":
    main()
