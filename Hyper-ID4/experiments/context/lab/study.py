from collections import Counter
from copy import deepcopy
from hashlib import sha256
from itertools import product
import json
import subprocess
import sys

from images import FAMILIES, image, stream
from truth import Epochs, HERE, encode, extrema, reference, require


def requests(model, rng):
    first = model.marks[1]
    deadline = model.totals[1][1] - 11 - model.digits[-1].costs[model.start[-1]][1]
    basic = [("run", n) for n in (0, 1, 7, 100, 512, (1 << 32) - 1, 1 << 48)]
    basic += [("measure", n) for n in (0, 1, 2, 16, 1 << 40)]
    large = [("runBig", deadline+i) for i in (-1, 0, 1)]
    large += [("measureBig", first+i) for i in (-1, 0, 1)]
    for kind, index in (("runBig", 1), ("measureBig", 0)):
        point = model.head[index] + ((1 << 192) + rng.getrandbits(64))*model.period[index]
        large.extend((kind, point+i) for i in (-1, 0, 1))
        large.extend((kind, k) for k in (model.period[index], (1 << 128) + rng.getrandbits(120), 10**100 + rng.getrandbits(256)))
    return [[kind, str(t)] for kind, t in basic + large]


def layout(model, actual):
    expected = []
    for i, (st, meta) in enumerate(zip(actual, model.rows, strict=True)):
        require(st["pc"] == meta["start"] % 256 and st["digits"] == [meta["d"]])
        want = set()
        for digits in product(*(digit.out for digit in model.digits[:i])):
            obj = [-1]*16
            for j, d in enumerate(digits):
                obj[model.cells[j]] = d
            want.add(tuple(obj))
        require(len(want) == len(st["contexts"]) and want == set(map(tuple, st["contexts"])))
        expected.append(len(want))
    return dict(peak=max(expected), rows=sum(expected)*16)


def orbit(m, data):
    b, o = data["bounds"], data["orbit"]
    low, high = extrema(m)
    n, t, *counts = m.period
    require((int(b["low"]), int(b["high"])) == (low, high))
    require(int(b["degree"]) == n and int(b["rate"]) == t)
    require(int(b["width"]) == (high-low+t-1)//t)
    if m.public:
        require(int(o["firstPublicRound"]) == int(b["firstPublicRound"]) == m.marks[1])
        return dict(first=m.marks[1], hit=m.totals[1][1]-11-m.digits[-1].costs[m.start[-1]][1])
    require(o["firstPublicRound"] is None and b["firstPublicRound"] is None)
    require(int(o["ramPeriod"]) == int(o["period"]) == n and int(o["pcFactor"]) == 1)
    require(int(o["clocks"]) == t and list(map(int,o["counts"])) == counts)
    k = int(o["prefix"])
    require(0 <= k <= m.head[0]+1 and int(o["prefixClocks"]) == m.boundary(k)[1][1])
    require(m.state_at(k) == m.state_at(k+n))
    if k:
        require(m.state_at(k-1) != m.state_at(k-1+n))
    return dict(period=n, clocks=t, prefix=k, active=counts[17], terminal=counts[15])


def score(got, truth):
    q, n, tail = truth
    require(got["states"] == q["states"])
    require(int(got["elapsed"]) == q["elapsed"])
    require(list(map(int, got["hits"])) == list(map(int, q["hits"])))
    require(tuple(map(int, got["counts"])) == tuple(q["counts"]))
    if n is not None:
        require(int(got["rounds"]) == n and int(got["partial"]) == tail)


def damage(reply, truth):
    mutations = []
    for key in ("elapsed", "rounds", "partial"):
        mutations.append(lambda r, k=key: r.update({k:int(r[k])+1}))
    for key in ("pc", "flags", "regs"):
        mutations.append(lambda r, k=key: r["states"][0].update({k:r["states"][0][k]^1}))
    for i in range(16):
        mutations.append(lambda r, j=i: r["states"][0]["ram"].__setitem__(j, r["states"][0]["ram"][j]^1))
    for i in range(len(reply["counts"])):
        mutations.append(lambda r, j=i: r["counts"].__setitem__(j, int(r["counts"][j])^1))
    mutations.append(lambda r: r["hits"].__setitem__(0, int(r["hits"][0])^(1 << 63)))
    for f in mutations:
        bad = deepcopy(reply)
        f(bad)
        try:
            score(bad,truth)
        except ValueError:
            continue
        raise ValueError("silent corruption")
    return len(mutations)


def study(seed, oracle_only):
    require(len(seed) == 64 and all(c in "0123456789abcdef" for c in seed))
    stats = dict(rows=Counter(), scalar=Counter(), suffix=Counter())
    tasks = []
    engines = []
    unique = set()
    for f in FAMILIES + ("control",):
        for i in range(8):
            b, starts, rows = image(seed, f, i)
            ctrl = f == "control"
            unique.add(bytes(b["devices"][0]["rom"]))
            profiles = []
            models = []
            rng = stream(seed,f+"/targets",i)
            for state in starts:
                m = None if ctrl else Epochs(b,state,rows)
                q = [["run",str(t)] for t in (0,1,7,63,257,512)] if ctrl else requests(m,rng)
                profiles.append(dict(start=state,requests=q))
                if m:
                    m.witness_data = m.audit(stats["rows"])
                    profiles[-1]["intervention"] = m.probe
                models.append(m)
            tasks.append(dict(board=b,profiles=profiles,control=ctrl))
            engines.append((f,i,models))
    require(len(unique) == len(tasks))
    outputs = [[None,None] for _ in tasks] if oracle_only else json.loads(subprocess.check_output(
        ["node", HERE/"run.js"], input=encode(tasks),timeout=180))
    result = dict(seed=seed, programs=len(tasks), images_sha256=sha256(b"".join(sorted(unique))).hexdigest(),
                  tasks_sha256=sha256(encode(tasks)).hexdigest(), outputs_sha256=sha256(encode(outputs)).hexdigest(),
                  summary=Counter(), records=[], families={}, checks=stats)
    expected = sha256()
    for spec, (family,index,models), replies in zip(tasks,engines,outputs,strict=True):
        family_stats = result["families"].setdefault(family,Counter())
        b = spec["board"]
        for j,(profile,m,reply) in enumerate(zip(spec["profiles"],models,replies,strict=True)):
            counts = Counter(profiles=1)
            if m:
                witness = m.witness_data
                for a, r in enumerate(m.expected):
                    expected.update(encode(r)+b"\n")
                    if not oracle_only:
                        score(reply["probes"][a], (r, 1 if a < 4 else m.probe["rounds"], 0))
                    counts["interventions"] += 1
                note = dict(family=family,index=index,profile=j,witness=witness,events=len(m.gaps),
                            observed_pairs=m.observed)
                if not oracle_only:
                    note.update(layout(m,reply["layout"]))
                    note.update(orbit(m,reply))
                else:
                    extrema(m)
                result["records"].append(note)
                counts["ablation"] += 1
            items = profile["requests"]
            for k,((kind,target),got) in enumerate(zip(items,reply["answers"] if reply else [None]*len(items),strict=True)):
                t = int(target)
                actual = m.query(kind,t,stats["suffix"]) if m else None
                if not m or actual[0]["elapsed"] <= 512:
                    lim = t if kind.startswith("run") else actual[0]["elapsed"]
                    scalar = reference(b["devices"],b["wires"],[profile["start"]],lim,stats["scalar"])
                    if m:
                        scalar["counts"] = tuple(scalar["counts"])
                        require(scalar == actual[0])
                    else:
                        actual = (scalar,None,None)
                expected.update(encode(actual)+b"\n")
                if not oracle_only:
                    score(got,actual)
                    if m:
                        counts["inspected"] = max(counts["inspected"],got["inspected"])
                        if k == 16:
                            counts["detected"] += damage(got,actual)
                counts["replies"] += 1
                counts["public"] += int(actual[0]["hits"][0]) != 0
                counts["wide"] += kind.endswith("Big")
                counts["huge"] += actual[0]["elapsed"] >= 10**100
            for book in (result["summary"],family_stats):
                for label,value in counts.items():
                    if label == "inspected":
                        book[label] = max(book[label],value)
                    else:
                        book[label] += value
    result["expected_sha256"] = expected.hexdigest()
    return result


if __name__ == "__main__":
    print(json.dumps(study(sys.argv[1],sys.argv[2:] == ["oracle"]),indent=2,sort_keys=True))
