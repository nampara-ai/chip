from collections import Counter
from copy import deepcopy
from hashlib import sha256
from math import prod
import json
import subprocess
import sys

from boards import population, stream
from oracle import Intervals, HERE, encode, reference, require


def requests(model, rng):
    first = model.marks[1]
    deadline = model.deadline
    basic = [("run", n) for n in (0, 1, 7, 100, 512, (1 << 32) - 1, 1 << 48)]
    basic += [("measure", n) for n in (0, 1, 2, 16, 1 << 40)]
    large = [("runBig", deadline+i) for i in (-1, 0, 1)]
    large += [("measureBig", first+i) for i in (-1, 0, 1)]
    for kind, index in (("runBig", 1), ("measureBig", 0)):
        point = model.head[index] + ((1 << 192) + rng.getrandbits(64))*model.period[index]
        large.extend((kind, point+i) for i in (-1, 0, 1))
        large.extend((kind, k) for k in (model.period[index], (1 << 128) + rng.getrandbits(120), 10**100 + rng.getrandbits(256)))
        for boundary in [model.head[index],model.totals[2][index]]:
            large.extend((kind,boundary+i) for i in (-1,0,1))
    return [[kind, str(t)] for kind, t in basic + large]


def layout(m, actual):
    sizes = [len(d.out) for d in m.digits]
    rows = branches = expanded = classes = 0
    for i,(st,meta) in enumerate(zip(actual["stages"],m.rows,strict=True)):
        require(st["pc"] == meta["start"]%256 and st["digit"]==meta["d"])
        masks = [0]*16
        for j, d in enumerate(m.digits[:i]):
            masks[m.cells[j]] = sum(1 << x for x in d.out)
        masks[m.cells[i]] = 65535
        require(st["domains"]==masks,i,st["domains"],masks)
        require(int(st["product"])==prod(sizes[:i]))
        require(16 <= st["rows"] <= 16*prod(sizes[:i]))
        require(1 <= st["classes"] <= st["rows"])
        if i < 15:
            require(st["rows"]==16 and st["independent"]==16)
        else:
            require(st["independent"]==0)
            if hasattr(m,"paired_probe"):
                require(st["rows"]==32 and st["classes"]==32 and st["branches"]==16)
        classes += st["classes"]
        rows += st["rows"]
        branches += st["branches"]
        expanded += 16*prod(sizes[:i])
    require(rows==actual["rows"] and 0<rows<expanded)
    require(int(actual["peak"])==m.capacity and branches==actual["branches"])
    require(classes==actual["classes"])
    return dict(leaves=rows,branches=branches,expanded=expanded,classes=classes)


def score(got, truth):
    q, n, tail = truth
    require(got["states"] == q["states"])
    require(int(got["elapsed"]) == q["elapsed"])
    require(list(map(int, got["hits"])) == list(map(int, q["hits"])))
    require(tuple(map(int, got["counts"])) == tuple(q["counts"]))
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


def study(seed, oracle_only=False):
    require(len(seed)==64 and all(c in "0123456789abcdef" for c in seed))
    stats = dict(rows=Counter(),scalar=Counter(),suffix=Counter())
    tasks, engines, images = [], [], set()
    for family,i,(b,starts,rows) in population(seed):
        rom = bytes(b["devices"][0]["rom"])
        require(len(rom)==256 and rom not in images)
        images.add(rom)
        profiles, models = [], []
        rng = stream(seed,family+"/targets",i)
        for state in starts:
            m = Intervals(b,state,rows)
            m.witness_data = m.audit(stats["rows"])
            profiles.append(dict(start=state,requests=requests(m,rng),intervention=m.probe))
            if family in ("prior","triple","four"):
                m.paired_data = m.paired(stats["rows"])
                profiles[-1]["pair"] = m.paired_probe
            models.append(m)
        tasks.append(dict(board=b,profiles=profiles))
        engines.append((family,i,models))
    require(len(images)==32)
    raw = encode(tasks)
    outputs = [[None,None] for _ in tasks] if oracle_only else json.loads(
        subprocess.check_output(["node",HERE/"run.js"],input=raw,timeout=300))
    result = dict(seed=seed,programs=len(tasks),images_sha256=sha256(b"".join(sorted(images))).hexdigest(),
                  tasks_sha256=sha256(raw).hexdigest(),outputs_sha256=sha256(encode(outputs)).hexdigest(),
                  summary=Counter(),records=[],families={},checks=stats)
    expected = sha256()
    for spec,(family,index,models),replies in zip(tasks,engines,outputs,strict=True):
        book = result["families"].setdefault(family,Counter())
        b = spec["board"]
        for j,(profile,m,reply) in enumerate(zip(spec["profiles"],models,replies,strict=True)):
            counts = Counter(profiles=1)
            note = dict(family=family,index=index,profile=j,witness=m.witness_data,events=len(m.gaps),
                        observed=m.observed,capacity=m.capacity,period=m.period[0],clocks=m.period[1],
                        first=m.deadline,public=bool(m.public))
            if not oracle_only:
                note.update(layout(m,reply["layout"]))
                require(len(reply["probes"])==6)
                note.update(intervals=reply["intervals"],
                            probes=max(r["probes"] for r in reply["answers"]),
                            comparisons=max(r["comparisons"] for r in reply["answers"]))
                if m.public:
                    require(reply["tail"]=="public" and reply["intervals"]==1 and reply["cycle"] is None)
                else:
                    require(reply["tail"]=="cycle" and 1 <= reply["intervals"] <= len(m.gaps))
                    require(int(reply["cycle"]["rounds"])==m.period[0])
                    require(int(reply["cycle"]["clocks"])==m.period[1])
                for field in ["leaves","expanded","branches","classes"]:
                    counts[field] += note[field]
            if hasattr(m,"paired_probe"):
                note["same_branch"] = m.paired_data
                if not oracle_only:
                    require(len(reply["paired"])==4)
                for a,r in enumerate(m.paired_expected):
                    expected.update(encode(r)+b"\n")
                    if not oracle_only:
                        score(reply["paired"][a],(r,1 if a<2 else m.paired_probe["n"],0))
                    counts["paired"] += 1
            result["records"].append(note)
            for a,r in enumerate(m.expected):
                expected.update(encode(r)+b"\n")
                if not oracle_only:
                    score(reply["probes"][a],(r,1 if a<4 else m.probe["rounds"],0))
                counts["interventions"] += 1
            items = profile["requests"]
            require(len(items)==42)
            for k,((kind,target),got) in enumerate(zip(items,reply["answers"] if reply else [None]*len(items),strict=True)):
                t = int(target)
                actual = m.query(kind,t,stats["suffix"])
                if actual[0]["elapsed"] <= 512:
                    limit = t if kind.startswith("run") else actual[0]["elapsed"]
                    direct = reference(b["devices"],b["wires"],[profile["start"]],limit,stats["scalar"])
                    direct["counts"] = tuple(direct["counts"])
                    require(direct==actual[0])
                expected.update(encode(actual)+b"\n")
                if not oracle_only:
                    score(got,actual)
                    if k==16:
                        counts["detected"] += damage(got,actual)
                counts["replies"] += 1
                counts["public"] += int(actual[0]["hits"][0])!=0
                counts["wide"] += kind.endswith("Big")
                counts["huge"] += actual[0]["elapsed"]>=10**100
            result["summary"].update(counts)
            book.update(counts)
    result["expected_sha256"] = expected.hexdigest()
    return result


if __name__=="__main__":
    print(json.dumps(study(sys.argv[1],sys.argv[2:]==["oracle"]),indent=2,sort_keys=True))
