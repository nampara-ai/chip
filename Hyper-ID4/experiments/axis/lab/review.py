from collections import Counter, defaultdict
from copy import deepcopy
from decimal import Decimal, getcontext
from hashlib import sha256
import json
from pathlib import Path
import re
from statistics import median
import sys

getcontext().prec = 64
groups = ["pair", "relay", "hidden", "linked"]
draws = 4
sizes = {"first": 3, "warm": 5, "series": 3, "changed": 3, "steady": 5}
forced = {"native", "orbit", "oldLaw", "law"}
names = ["requests", "trials", "declined", "anchors", "failures", "interrupted", "raised",
         "deferred", "priced", "sampledCuts", "capped", "noSkip", "units", "anchorChecks"]
timers = ["buildNs", "anchorNs", "failedNs"]


def require(condition):
    if not condition:
        raise ValueError("ledger discrepancy")


def digest(obj):
    return sha256(json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def reconstruct(seed, group, index):
    step = 0
    nodes, wires, active = [], [], []

    def pick(n):
        nonlocal step
        key = ["axis", seed, "hidden" if group == "linked" else group, index, step]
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
            send(i, 1-i, 1+pick(4), op, digit, 1+pick(15))
    elif group == "relay":
        options = [5, 7, 11, 13, 17, 19]
        for i in range(4):
            w = 1 + pick(2)
            active.append(2 + pick(8))
            rows = [row(w, int(i == 0), active[-1], True), row(w, int(i == 0), 100+pick(40), False)]
            machine(w, list(reversed(rows)) if i else rows)
        for i in range(4):
            j = (i + 1) % 4
            send(i, j, 1, "goto", None, int(j != 0))
            send(i, j, options.pop(pick(len(options))), "xor", pick(nodes[j]["width"]), 1 + pick(15))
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
            if group == "linked":
                m[i][(i+1) % 4] = 1
        p, q = change(1), change(-1)
        require(multiply(p, q) == change(0))
        m = multiply(p, multiply(m, q))[:8]
        active = [3 + pick(4)]
        machine(8, [dict(next=0, delay=active[0], emit=True, matrix=m)])
        options = [43, 47, 53, 59, 61, 67, 71, 73]
        for i in range(4):
            send(0, 0, options.pop(pick(len(options))), "xor", i, [1, 3, 5, 9, 11, 13][pick(6)])

    def occupied(duration):
        n, r = divmod(duration, sum(active))
        return n * len(active) + sum(r >= sum(active[:t+1]) for t in range(len(active)))

    far = 65536 + pick(8192)
    edits = [32768 + 8 * pick(4096) + k for k in range(8)]
    return dict(program=digest(dict(nodes=nodes, wires=wires)), far=far, edits=edits,
                cuts=[occupied(t) for t in [64, 512, 4096, far // 4, far] + edits])


def mean_geo(xs):
    product = Decimal(1)
    for x in xs:
        product *= x
    return product ** (Decimal(1) / len(xs))


def verify(data):
    require(data.keys() == {"seed", "rows", "summary", "host"})
    host = data["host"]
    require(host.keys() == {"cpu", "node", "os", "affinity", "threads", "cxx"})
    require(all(isinstance(x, str) and x for x in host.values()))
    require(host["threads"] == "1" and re.fullmatch("[0-9]+", host["affinity"]))
    rows = data["rows"]
    require(len(rows) == len(groups)*draws)
    require(len({r["facts"]["program"] for r in rows}) == len(rows))
    samples = 0
    scores = defaultdict(list)
    absolute = defaultdict(list)
    choices, planning, accepted = defaultdict(Counter), defaultdict(Counter), defaultdict(Counter)
    for i, row in enumerate(rows):
        group, index = groups[i//draws], i % draws
        f = row["facts"]
        require(set(row) == {"facts", "blocks"})
        require(f["group"] == group and f["id"] == index)
        derived = reconstruct(data["seed"], group, index)
        require(f.keys() == set(derived) | {"group", "id", "accept", "digest"})
        require(all(digest(f[k]) == digest(v) for k, v in derived.items()))
        require(re.fullmatch("[0-9a-f]{64}", f["digest"]))
        require(f["accept"].keys() == {loc+"."+k for loc in ("reset", "edits") for k in ("oldLaw", "law")})
        for k, reason in f["accept"].items():
            require(type(reason) is str)
            if group in {"hidden", "linked"} and k.endswith(".oldLaw"):
                require(reason == "tape limit")
            accepted[group][k] += int(not reason)
        require(row["blocks"].keys() == sizes.keys())
        for b, n in sizes.items():
            warm = b == "warm"
            width = {"series": 5, "changed": 8}.get(b, 1)
            block = row["blocks"][b]
            require(block.keys() == {"ns", "policy"})
            ns, policy = block["ns"], block["policy"]
            auto = {"axis", "lattice"} | ({"disabled", "oldDisabled"} if warm else set())
            require(ns.keys() == auto | forced and policy.keys() == auto)
            for v in ns.values():
                require(len(v) == n and all(type(t) is int and 0 < t < 2**53 for t in v))
                samples += n
            for k, record in policy.items():
                require(record.keys() == {"ns", "counts", "trace"})
                require(all(len(a) == n for a in record.values()))
                learned = k in {"axis", "disabled"}
                for j in range(n):
                    x, y, trace = (record[r][j] for r in ["counts", "ns", "trace"])
                    require(len(x) == (len(names) if learned else 5) and len(y) == 3)
                    require(all(type(t) is int and 0 <= t < 2**53 for t in x+y))
                    require(x[0] == width and x[2] <= x[1] and sum(y) <= ns[k][j])
                    if learned:
                        require(x[5] <= min(x[2], x[10]) and max(x[6], x[10]) <= x[1])
                        require(x[11] <= x[8] <= x[0] and (x[1] or not x[12]) and (x[3] or not x[13]))
                    require(all(x[p] or not q for p, q in zip([1, 3, 4], y)))
                    require(len(trace) == width and set(trace) <= set("NOAFMHCP"))
                    if k in {"disabled", "oldDisabled"} or b in {"changed", "steady"}:
                        require(not set(trace).intersection("CP"))
                    if not warm and b != "steady":
                        require(x == record["counts"][0] and trace == record["trace"][0])
                    path = ".".join([group, b, k])
                    choices[path].update(trace)
                    planning[path].update(dict(zip(names, x)))
                    planning[path].update(dict(zip(timers, y)))
            med = {k: Decimal(median(v)) for k, v in ns.items()}
            for population in [group, "all"]:
                base = population+"."+b+"."
                for name, duration in med.items():
                    absolute[base+name].append(duration)
                scores[base+"previous"].append((i, med["lattice"]/med["axis"]))
                scores[base+"native"].append((i, med["native"]/med["axis"]))
                scores[base+"direct"].append((i, med["oldLaw"]/med["law"]))
                scores[base+"best"].append((i, min(med[k] for k in forced)/med["axis"]))
                if warm:
                    scores[base+"disabled"].append((i, med["oldDisabled"]/med["disabled"]))
                    scores[base+"reuse"].append((i, med["disabled"]/med["axis"]))
    require(scores.keys() == data["summary"].keys())
    for key, pairs in scores.items():
        x, ties, losses = data["summary"][key]
        require(type(x) in (int, float) and type(ties) is int and all(type(i) is int for i in losses))
        require(ties == sum(r == 1 for _, r in pairs))
        require(losses == [i for i, r in pairs if r < 1])
        require(abs(Decimal(str(x))/mean_geo([r for _, r in pairs])-1) < Decimal("1e-11"))
    return dict(samples=samples, comparisons=len(scores), accepted=accepted, choices=choices,
                planning=planning, geomNs={k: round(float(mean_geo(v)), 2) for k, v in absolute.items()})


def damage(data):
    paths = [
        ("seed",),
        ("host", "threads"),
        ("rows", 2, "facts", "far"),
        ("rows", 6, "facts", "edits", 1),
        ("rows", 15, "facts", "program"),
        ("rows", -1, "facts", "cuts", 5),
        ("rows", -2, "facts", "accept", "edits.oldLaw"),
        ("rows", 4, "blocks", "changed", "ns", "native", 1),
        ("rows", 6, "blocks", "warm", "policy", "disabled", "trace", 0),
        ("rows", 7, "blocks", "series", "policy", "axis", "counts", 0, 0),
        ("rows", 12, "blocks", "first", "policy", "lattice", "ns", 1, 0),
        ("summary", "hidden.changed.direct", 1),
        ("summary", "all.warm.disabled", 0),
        ("summary", "all.changed.previous", 0),
    ]
    for path in paths:
        bad = deepcopy(data)
        obj = bad
        for key in path[:-1]:
            obj = obj[key]
        key = path[-1]
        if key == "program":
            obj[key] = digest(obj[key])
        elif "trace" in path:
            obj[key] = "C"
        elif type(obj[key]) is str:
            obj[key] += "x"
        elif "ns" in path:
            obj[key] = 2**54
        elif "summary" in path and key == 0:
            obj[key] *= 1.00001
        else:
            obj[key] += 1
        try:
            verify(bad)
        except ValueError:
            continue
        raise ValueError("accepted mutation " + str(path))
    return len(paths)


def identity(data):
    return [data["seed"], data["host"],
            [[r["facts"], {b: {k: [t["trace"], t["counts"]] for k, t in v["policy"].items()}
                           for b, v in r["blocks"].items()}] for r in data["rows"]]]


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
