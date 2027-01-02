from collections import Counter, defaultdict
from copy import deepcopy
from decimal import Decimal, getcontext
from functools import lru_cache
from hashlib import sha256
from math import prod
import json
from pathlib import Path
import re
from statistics import median
import sys

try:
    from math import sumprod
except ImportError:
    def sumprod(a, b):
        return sum(x*y for x,y in zip(a, b))

getcontext().prec = 64
shared = ["pair", "hidden", "singular", "linked"]
groups = shared + ["memory"]
draws = 4
trials = 6
blocks = ["short", "long", "changed", "steady"]
auto = {"spectrum", "residue", "disabled"}
forced = {"oldLaw", "law", "native"}
names = ["requests", "trials", "declined", "anchors", "failures", "interrupted", "raised",
         "deferred", "priced", "sampledCuts", "capped", "noSkip", "units", "anchorChecks",
         "probeTrials", "probeDeclined", "probeUnits", "probeReuses", "probeBuilds", "probeDeferred"]
pricing = ["cold", "shared", "repriced"]
timers = ["buildNs", "anchorNs", "failedNs", "probeNs"]


def require(condition):
    if not condition:
        raise ValueError("ledger discrepancy")


def digest(obj):
    return sha256(json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def history(nodes, wires, deadlines, occupied, powers):
    outgoing = [[w for w in wires if w["from"] == i] for i in range(len(nodes))]
    order = sorted(range(len(nodes)), key=lambda i: nodes[i]["rows"][0]["delay"])
    first = nodes[order[0]]["rows"][0]["delay"]
    span = sum(n["rows"][0]["delay"] for n in nodes)

    def query(j, scale, changed=False):
        dt = deadlines[j] * scale
        cuts = occupied(dt)
        pulse = [prod(w["every"] for w in ws)*(i+j+1) + (j if changed else 0)
                 for i, ws in enumerate(outgoing)]
        date = 2**121 + j*31
        command = [5*i+j for i in range(len(wires))]
        parts = []
        for i, node in enumerate(nodes):
            digits = [4*((2*i+(j//4 if i or d else j)+d) % 4) + (j%4 if changed else 0)
                      for d in range(node["width"])]
            parts.append(dict(q=0, age=0, x=digits, rounds=str(pulse[i]+j+3), pulses=str(pulse[i])))
        before = dict(t=str(date), parts=deepcopy(parts), counts=list(map(str, command)),
                      calls=str(j+3), clocks=str(11*j+23))
        base = pulse.copy()

        def execute(i, length, matrix):
            point = parts[i]["x"] + [1]
            parts[i]["x"] = [sumprod(row, point) % 16 for row in matrix]
            parts[i]["q"] = nodes[i]["rows"][0]["next"]
            pulse[i] += length
            for wire in outgoing[i]:
                if (pulse[i]+wire["phase"]) % wire["every"]:
                    continue
                dest, op = parts[wire["to"]], wire["action"]
                v = op["value"]
                if op["op"] == "goto":
                    dest["q"] = v
                else:
                    k = op["digit"]
                    x = dest["x"][k]
                    if op["op"] == "add":
                        dest["x"][k] = (x+v)%16
                    elif op["op"] == "xor":
                        dest["x"][k] = x^v
                    else:
                        require(op["op"] == "set")
                        dest["x"][k] = v

        if len(nodes) == 2:
            for k in range(cuts):
                i = order[k%2]
                execute(i, 1, nodes[i]["rows"][0]["matrix"])
            tail = dt%span - first*(cuts%2)
        else:
            todo = cuts
            while todo:
                gap = min(w["every"] - (pulse[0]+w["phase"])%w["every"] for w in wires)
                n = min(gap, todo)
                execute(0, n, powers(n)[:-1])
                todo -= n
            tail = dt%span
        for i, p in enumerate(parts):
            p.update(age=tail, rounds=str(pulse[i]+3+j), pulses=str(pulse[i]))
        for k, w in enumerate(wires):
            i, d, a = w["from"], w["every"], w["phase"]
            command[k] += (pulse[i]+a)//d - (base[i]+a)//d
        after = dict(before, t=str(date+dt), parts=parts, counts=list(map(str, command)))
        return dict(t=str(dt), origin=before, cuts=cuts, answer=after)

    steady = [query(j, 8) for j in range(7)]
    return digest(dict(short=[query(j, 1) for j in range(4)], long=steady[:4],
                       changed=steady[:1] + [query(j, 8, True) for j in range(1,4)], steady=steady))


@lru_cache(maxsize=64)
def reconstruct(seed, group, index):
    step = 0
    nodes, wires, active = [], [], []
    powers = None

    def pick(n):
        nonlocal step
        key = ["residue-race-v1", seed, group if group == "pair" else "oblique", index, step]
        step += 1
        return int(digest(key)[:8], 16) % n

    def row(width, q, d, on):
        return dict(next=q, delay=d, emit=on, matrix=[[pick(16) for _ in range(width + 1)] for _ in range(width)])

    def machine(width, rows):
        nodes.append(dict(kind="machine", width=width, rows=rows))

    def send(i, j, m, op, digit, value):
        action = dict(op=op, value=value) if op == "goto" else dict(op=op, digit=digit, value=value)
        wires.append(dict(**{"from": i}, to=j, event="pulse", every=m, phase=pick(m), action=action))

    if group == "pair":
        a = 2 + pick(9)
        active = [a, 2 + (a - 1 + pick(8)) % 9]
        for d in active:
            w = 2 + pick(7)
            machine(w, [row(w, 1, d, True), row(w, 0, 13 + pick(28), False)])
        active.sort()
        for i in range(2):
            send(i, 1-i, 1, "goto", None, 0)
            op = ["add", "set", "xor"][pick(3)]
            digit = pick(nodes[1-i]["width"])
            send(i, 1-i, 1+pick(4) if i else 4+pick(3), op, digit, 1+pick(15))
    else:
        def odd():
            return 1 + 2 * pick(8)

        u = [odd() for _ in range(4)]
        v = [odd() for _ in range(3)]
        v.append((-sum(x*y for x, y in zip(u, v))*pow(u[-1], -1, 16)) % 16)

        def change(sign):
            return [[int(i == j) + (sign*u[i-4]*v[j-4] if 4 <= min(i, j) and max(i, j) < 8 else 0)
                     for j in range(9)] for i in range(9)]

        def multiply(x, y):
            return [[sum(a*b for a, b in zip(r, c)) % 16 for c in zip(*y)] for r in x]

        m = [[0] * 9 for _ in range(9)]
        m[8][8] = 1
        for i in range(4):
            j = i + 4
            m[i][i], m[i][j], m[j][i], m[j][j] = pick(8)*2, odd(), odd(), pick(8)*2
            m[i][8], m[j][8] = pick(16), pick(16)
            if group == "memory":
                m[i][j] *= 2
            if group == "linked":
                m[i][(i+1) % 4] = 1
        if group == "singular":
            m[4][0] *= 2
        p, q = change(1), change(-1)
        require(multiply(p, q) == change(0))
        matrix = multiply(p, multiply(m, q))
        m = matrix[:8]
        if group == "memory":
            require(any(any(x % 2 for x in r[:8]) for r in m))
            require(all(x % 2 == 0 for r in multiply(matrix, matrix)[:8] for x in r[:8]))

        @lru_cache(maxsize=128)
        def powers(n):
            if n == 1:
                return matrix
            return multiply(powers(n//2), powers(n-n//2))
        active = [3 + pick(4)]
        machine(8, [dict(next=0, delay=active[0], emit=True, matrix=m)])
        options = [53, 59, 61, 67, 71, 73, 79, 83]
        for i in range(4):
            send(0, 0, options.pop(pick(len(options))), "xor", i, [1, 3, 5, 9, 11, 13][pick(6)])

        lap = prod(w["every"] for w in wires)
        require(sum(lap//w["every"] for w in wires) > 262144)

    def occupied(duration):
        n, r = divmod(duration, sum(active))
        return n * len(active) + sum(r >= sum(active[:t+1]) for t in range(len(active)))

    deadlines = [16384 + 8 * pick(2048) + k for k in range(7)]
    return dict(program=digest(dict(nodes=nodes, wires=wires)), deadlines=deadlines,
                digest=history(nodes, wires, deadlines, occupied, powers),
                cuts=[occupied(t) for t in deadlines[:4] + [8*t for t in deadlines]])


def geo(xs):
    p = Decimal(1)
    for x in xs:
        p *= x
    return p ** (Decimal(1)/len(xs))


def integer(v):
    return type(v) is int and 0 <= v < 2**53


def validate_policy(k, p, steady, path, choices, planning):
    trace = p["trace"]
    width = 1 if steady else 4
    require(len(trace) == (trials if steady else width) and set(trace) <= set("NOAFMH"))
    require(len(p["counts"]) == (trials if steady else 1))
    require(len(p["spent"]) == trials)
    for j, spent in enumerate(p["spent"]):
        a = p["counts"][j if steady else 0]
        keys = names if k == "spectrum" else names + pricing
        require(len(a) == len(keys))
        require(len(spent) == len(timers))
        require(all(map(integer, a+spent)) and sum(spent) <= p["ns"][j])
        require(a[0] == width and a[2] <= a[1])
        require(a[5] <= min(a[2], a[10]) and max(a[6], a[10]) <= a[1])
        cold, shared_hits, repriced = a[20:] if k != "spectrum" else [0, 0, 0]
        require(cold <= a[11] <= cold+a[8] <= width)
        require(shared_hits <= width and repriced <= a[8])
        require((a[1] or not a[12]) and (a[3] or not a[13]))
        require(all(a[key] or not v for key, v in zip([1,3,4,14], spent)))
        require(a[15] <= a[14] <= width and (a[14] or not a[16]) and a[18] <= a[1])
        require(a[15]+a[18]+a[19] <= a[14]+a[17] <= width)
        if k == "disabled":
            require(sum(a[14:20]) == cold == repriced == 0)
        choices[path].update(trace[j] if steady else trace)
        planning[path].update(dict(zip(keys, a)))
        planning[path].update(dict(zip(timers, spent)))


def verify(data):
    require(data.keys() == {"seed", "rows", "scores", "host"})
    host = data["host"]
    require(host.keys() == {"cpu", "node", "os", "affinity", "threads", "cxx"})
    require(all(isinstance(x, str) and x for x in host.values()))
    require(host["threads"] == "1" and re.fullmatch("[0-9]+", host["affinity"]))
    rows = data["rows"]
    require(len(rows) == len(groups)*draws)
    require(len({r["facts"]["program"] for r in rows}) == len(rows))
    samples = 0
    scores, absolute = defaultdict(list), defaultdict(list)
    choices, planning, accepted = defaultdict(Counter), defaultdict(Counter), defaultdict(Counter)
    for i, row in enumerate(rows):
        group, index = groups[i//draws], i % draws
        require(set(row) == {"facts", "results"})
        facts = row["facts"]
        require(facts["group"] == group and facts["id"] == index)
        derived = reconstruct(data["seed"], group, index)
        require(facts.keys() == set(derived) | {"group", "id"})
        require(all(digest(facts[k]) == digest(v) for k, v in derived.items()))
        require(re.fullmatch("[0-9a-f]{64}", facts["digest"]))
        require(set(row["results"]) == set(blocks))
        for bindex, b in enumerate(blocks):
            out = row["results"][b]
            require(set(out) == auto | forced)
            steady = b == "steady"
            width = trials if steady else 4
            med = {}
            for k, p in out.items():
                keys = {"ns", "trace"}
                v = p["ns"]
                require(len(v) == trials and all(integer(t) and t>0 for t in v))
                samples += len(v)
                trace = p["trace"]
                require(type(trace) is str and len(trace) == width)
                if k in auto:
                    keys.update({"spent", "counts"})
                    validate_policy(k, p, steady, ".".join([group, b, k]), choices, planning)
                elif k == "native":
                    require(trace == "N"*width)
                else:
                    keys.add("entry")
                    entry = p["entry"]
                    require(len(entry)==6 and type(entry[0]) is str and all(map(integer, entry[1:])))
                    require(entry == row["results"]["short"][k]["entry"])
                    reason = entry[0]
                    if reason:
                        require(trace == "N"*width)
                    elif b == "changed":
                        require(trace == "FNNN")
                    else:
                        require(trace == "F"*width)
                    if b == "short":
                        accepted[group][k] += int(not reason)
                require(set(p)==keys)
                med[k] = median(list(map(Decimal, v)))
            for panel in ([group, "shared", "all"] if group in shared else [group, "all"]):
                for k, v in med.items():
                    absolute[".".join([panel,b,k])].append(v)
                for block in ([b] if steady else [b,"paid"]):
                    base = panel+"."+block+"."
                    pos = i*len(blocks)+bindex
                    scores[base+"previous"].append((pos,med["spectrum"]/med["residue"]))
                    scores[base+"direct"].append((pos,med["oldLaw"]/med["law"]))
                    scores[base+"native"].append((pos,med["native"]/med["residue"]))
                    scores[base+"explicit"].append((pos,med["native"]/med["law"]))
                    scores[base+"probe"].append((pos,med["disabled"]/med["residue"]))
                    scores[base+"best"].append((pos,min(med[k] for k in forced)/med["residue"]))
    require(scores.keys() == data["scores"].keys())
    for key, pairs in scores.items():
        x, ties, losses = data["scores"][key]
        require(type(x) in (int,float) and integer(ties) and all(map(integer,losses)))
        require(ties == sum(r==1 for _,r in pairs))
        require(losses == [i for i,r in pairs if r<1])
        require(abs(Decimal(str(x))/geo([r for _,r in pairs])-1)<Decimal("1e-11"))
    return dict(samples=samples, scores=len(scores), accepted=accepted, choices=choices, planning=planning,
                geomNs={k:round(float(geo(v)),2) for k,v in absolute.items()})


def damage(data):
    paths = [
        ("seed",),
        ("host", "threads"),
        ("rows", 2, "facts", "deadlines", 3),
        ("rows", 12, "facts", "program"),
        ("rows", 4, "facts", "digest"),
        ("rows", -1, "facts", "cuts", 5),
        ("rows", -2, "results", "short", "oldLaw", "entry", 0),
        ("rows", 4, "results", "changed", "native","ns", 1),
        ("rows", 6, "results", "steady", "disabled", "trace"),
        ("rows", 7, "results", "long", "residue", "counts", 0, 0),
        ("rows", 8, "results", "long", "disabled", "counts", 0, 16),
        ("rows", -1, "results", "long", "residue", "counts", 0, 15),
        ("rows", -1, "results", "short", "spectrum", "spent", 1, 0),
        ("scores", "hidden.changed.direct", 1),
        ("scores", "all.paid.probe", 0),
        ("scores", "all.paid.previous", 0),
        ("rows", 16, "facts", "program"),
        ("rows", 16, "results", "steady", "spectrum", "spent", 0, 3),
        ("scores", "shared.long.previous", 0),
        ("rows", -1, "results", "short", "disabled", "counts", 0, 14),
        ("rows", 4, "results", "short", "residue", "counts", 0, 20),
        ("rows", -1, "results", "changed", "residue", "counts", 0, 22),
    ]
    for path in paths:
        bad = deepcopy(data)
        obj = bad
        for key in path[:-1]:
            obj = obj[key]
        key = path[-1]
        if key in {"program", "digest"}:
            obj[key] = digest(obj[key])
        elif "trace" in path:
            obj[key] = "C"*len(obj[key])
        elif type(obj[key]) is str:
            obj[key] += "x"
        elif "ns" in path or "spent" in path:
            obj[key] = 2**54
        elif "scores" in path and key == 0:
            obj[key] *= 1.00001
        elif "counts" in path and key in (15, 20, 22):
            obj[key] = 99
        else:
            obj[key] += 1
        try:
            verify(bad)
        except ValueError:
            continue
        raise ValueError("accepted mutation "+str(path))
    return len(paths)


def identity(data):
    return [data["seed"],data["host"],[[r["facts"],{b:{k:{name:v for name,v in p.items()
            if name not in {"ns","spent"}} for k,p in out.items()} for b,out in r["results"].items()}]
            for r in data["rows"]]]


if __name__ == "__main__":
    reference = None
    if len(sys.argv) < 2:
        raise ValueError("supply a measurement ledger")
    for arg in sys.argv[1:]:
        ledger = json.loads(Path(arg).read_text())
        result = verify(ledger)
        if reference is None:
            reference = identity(ledger)
        require(identity(ledger) == reference)
        result["mutations"] = damage(ledger)
        print(json.dumps(result))
