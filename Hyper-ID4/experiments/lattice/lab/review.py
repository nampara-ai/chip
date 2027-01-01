import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from copy import deepcopy
from decimal import Decimal, getcontext
from pathlib import Path
from statistics import median

getcontext().prec = 60
cohorts = {"feedback": 16, "ring": 8, "deep": 8, "short": 8, "phase": 6}
core = {"native", "orbit", "feedback", "hierarchy"}
routes = {"native", "orbit", "mosaic", "hierarchy", "anchor", "feedback"}


def require(value):
    if not value:
        raise ValueError("measurement audit discrepancy")


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def reconstruct(seed, index):
    counter = 0

    def draw(n):
        nonlocal counter
        x = int(sha(f"{seed},joint,{index},{counter}")[:8], 16)
        counter += 1
        return x % n

    a = 2 + draw(9)
    b = 2 + (a - 1 + draw(8)) % 9
    nodes, wires, image = [], [], []
    for delay in (a, b):
        w = 2 + draw(7)
        rows = []
        image.extend(["M", w, 2])
        for j in range(2):
            duration = 13 + draw(28) if j else delay
            matrix = [[draw(16) for _ in range(w)] + [draw(15) + 1] for _ in range(w)]
            rows.append(dict(delay=duration, next=1-j, emit=j == 0, matrix=matrix))
            image.extend([1-j, duration, 1-j])
            for row in matrix:
                image.extend(row)
        nodes.append(dict(kind="machine", width=w, rows=rows))
    for i in range(2):
        base = {"from": i, "to": 1-i, "event": "pulse"}
        wires.append(dict(**base, action=dict(op="goto", value=0)))
        every = draw(3) + 1
        op = ["add", "add", "set", "xor"][draw(4)]
        value = [7, 8, 15][draw(3)] if op == "xor" else draw(15) + 1
        phase = draw(every)
        digit = draw(nodes[1-i]["width"])
        action = dict(op=op, value=value, digit=digit)
        wires.append(dict(**base, every=every, phase=phase, action=action))
        image.extend([i, "pulse", 1-i, "goto", 0, 0, 1, 0])
        image.extend([i, "pulse", 1-i, op, digit, value, every, phase])
    program = sha(json.dumps(dict(nodes=nodes, wires=wires), separators=(",", ":")))
    dt = draw(2048) + 65536
    packet = " ".join(map(str, [2, 4, dt, *image])) + "\n"
    return program, dt, 1000000 - int(sha(packet)[:4], 16), a, b, max(n["width"] for n in nodes)


def verify_pair(seed, facts):
    program, dt, far, a, b, width = reconstruct(seed, facts["id"])
    require(facts["program"] == program and facts["far"] == far)
    require(facts["series"] == [64, 256, 1024, 4096, dt])

    def cuts(t):
        copies, tail = divmod(t, a+b)
        return 2*copies + int(tail >= min(a, b))

    require(facts["increasing"]["native"]["cuts"] == cuts(dt))
    require(facts["altered"]["native"]["cuts"] == cuts(facts["edits"][-1]))
    e = facts["endpoint"]
    require(e["native"]["cuts"] == cuts(far))
    for method in ("cached", "anchor"):
        r = e[method]
        if r["reason"]:
            require(r["cuts"] == e["orbit"]["cuts"] and r["skipped"] == e["orbit"]["skipped"])
        else:
            lead, period = r["lead"], r["period"]
            require(0 <= lead < far and 0 < period <= far-lead)
            require(r["skipped"] == (far-lead)//period*period)
            require(r["cuts"] == cuts(far-r["skipped"]))
    x, y = e["anchor"], e["cached"]
    if not x["reason"]:
        require(not y["reason"] and x["period"] == y["period"])
        require(x["lead"] <= x["originalLead"] == y["lead"] and x["cuts"] <= y["cuts"])
        require(x["width"] == width and x["controlPeriod"] > 0)
        require(x["bound"] == x["controlLead"] + 4*width*x["controlPeriod"])
        require(x["lead"] == min(x["bound"], y["lead"]))
        require(x["probeCuts"] == e["orbit"]["cuts"])
        require(x["controlCuts"] == cuts(x["controlLead"] + x["controlPeriod"]))


def verify_phase(seed, f):
    index, counter = f["id"], 0

    def draw(n):
        nonlocal counter
        key = json.dumps(["relay", seed, index, counter], separators=(",", ":"))
        counter += 1
        return int(sha(key)[:8], 16) % n

    divisors = [7, 11, 13, 17] if index % 2 else [3, 5, 7, 11]
    nodes, wires, ends = [], [], []
    span = 0
    for i in range(4):
        w = 1 + draw(2)
        rows = []
        for active in [True, False]:
            delay = 2+draw(8) if active else 100+draw(100)
            matrix = [[draw(16) for _ in range(w+1)] for _ in range(w)]
            rows.append(dict(delay=delay, emit=active, next=int(i == 0), matrix=matrix))
            if active:
                span += delay
                ends.append(span)
        nodes.append(dict(kind="machine", width=w, rows=rows[::-1] if i else rows))
    for i in range(4):
        j = (i+1) % 4
        base = {"from": i, "to": j, "event": "pulse"}
        every = divisors.pop(draw(len(divisors)))
        digit = draw(nodes[j]["width"])
        value = [n for n in range(16) if n % 8 not in (0, 7)][draw(12)]
        wires.append(dict(**base, action=dict(op="goto", value=int(j != 0))))
        wires.append(dict(**base, every=every, phase=draw(every),
                          action=dict(op="xor", digit=digit, value=value)))
    require(f["program"] == sha(json.dumps(dict(nodes=nodes, wires=wires), separators=(",", ":"))))
    require(f["far"] == 262144+draw(65536))
    for source, dt in (("endpoint", f["far"]), ("altered", f["edits"][-1])):
        q, r = divmod(dt, span)
        require(f[source]["native"]["cuts"] == q*4+sum(r >= t for t in ends))
    if index % 2:
        require(not f["endpoint"]["priorFeedback"]["accepted"])


def ratio(values):
    result = Decimal(1)
    for v in values:
        result *= v
    return result ** (Decimal(1) / len(values))


def inspect(data):
    host = data["host"]
    require(host["threads"] == "1" and re.fullmatch(r"[0-9]+", host["affinity"]))
    records = defaultdict(list)
    methods = defaultdict(Counter)
    planning = defaultdict(Counter)
    accepted = defaultdict(Counter)
    totals = Counter()
    rows = data["rows"]
    require([(x["facts"]["group"], x["facts"]["id"]) for x in rows] ==
            [(g, i) for g, n in cohorts.items() for i in range(n)])
    require(len({row["facts"]["program"] for row in rows}) == len(rows))
    for row in rows:
        f = row["facts"]
        g = f["group"]
        for k in ["program", "digest", "changeDigest"]:
            require(re.fullmatch(r"[0-9a-f]{64}", f[k]))
        pair = g == "feedback"
        multi = g in ("feedback", "ring")
        if pair:
            verify_pair(data["seed"], f)
        controls = multi or g == "phase"
        if g == "phase":
            verify_phase(data["seed"], f)
        if controls:
            require(0 <= f["cppSkipped"] <= f["far"])
            def duration(j):
                key = ["lattice-change", data["seed"], g, f["id"], j]
                x = int(sha(json.dumps(key, separators=(",", ":")))[:8], 16)
                return 65536 + 6*(x % 10922) + j
            require(f["edits"] == [duration(j) for j in range(6)])
        else:
            require(f["edits"] == [] and f["altered"] == {})
        if multi:
            require(len(f["series"]) == 5 and f["series"] == sorted(set(f["series"])))
        else:
            require(f["series"] == [] and f["increasing"] == {})
        e = f["endpoint"]
        for k in ("hierarchy", "feedback"):
            require(e[k]["accepted"] is (e[k]["reason"] == ""))
            accepted[g][k] += int(e[k]["accepted"])
        if pair:
            for k in ("cached", "anchor"):
                accepted[g][k] += int(not e[k]["reason"])
                totals[k+"Cuts"] += e[k]["cuts"]
        sizes = {"first": 3, "warm": 7}
        if multi:
            sizes["series"] = 5
        if controls:
            sizes["changed"] = 5
        require(row["samples"].keys() == row["policy"].keys() == sizes.keys())
        for phase, n in sizes.items():
            series = phase == "series"
            warm = phase == "warm"
            expected = core | {"lattice", "helix"}
            if controls:
                expected.add("priorFeedback")
            if warm:
                expected.add("noReuse")
            if warm and controls:
                expected |= {"cppEvent", "cppOrbit"}
            if pair and phase in ("first", "warm"):
                expected |= {"anchor", "cached"}
            samples = row["samples"][phase]
            require(samples.keys() == expected)
            work = f["increasing" if series else "altered" if phase == "changed" else "endpoint"]
            for name in {"hierarchy", "feedback"} | ({"priorFeedback"} if controls else set()):
                require(work[name]["accepted"] is (work[name]["reason"] == ""))
            queries = 5 if series else 6 if phase == "changed" else 1
            require(work["native"]["skipped"] == 0)
            for k, vals in samples.items():
                require(len(vals) == (9 if k.startswith("cpp") else n))
                require(all(type(x) is int and 0 < x < 2**53 for x in vals))
                totals["timings"] += len(vals)
            policy = row["policy"][phase]
            require(policy.keys() == {"lattice", "helix", "work"} | ({"noReuse"} if warm else set()))
            for method, choices in policy.items():
                require(len(choices) == n)
                if method == "work":
                    for v, elapsed in zip(choices, samples["lattice"]):
                        require(len(v) == 8 and all(type(x) is int and x >= 0 for x in v))
                        require(v[0] == queries and v[2] <= v[1])
                        require(sum(v[5:]) <= elapsed)
                        require(all(v[a] or not v[b] for a, b in [(1, 5), (3, 6), (4, 7)]))
                        keys = ["requests", "trials", "declined", "anchors", "failures", "buildNs", "anchorNs", "failedNs"]
                        planning[g + "." + phase].update(dict(zip(keys, v)))
                    continue
                allowed = routes if method != "lattice" else routes | {"cached", "prefix"}
                for seq in choices:
                    require(len(seq) == queries and set(seq) <= allowed)
                    methods[".".join([g, phase, method])].update(seq)
            med = {k: Decimal(median(v)) for k, v in samples.items()}

            def add(name, cost, candidate="lattice"):
                records[".".join([g, phase, name])].append((f["id"], cost / med[candidate]))

            add("previous", med["helix"])
            add("native", med["native"])
            fixed = min(med[k] for k in core)
            add("forced", fixed)
            best = min(med[k] for k in expected - {"helix", "lattice", "noReuse", "cppEvent", "cppOrbit"})
            add("best", best)
            add("bestPrior", best, "helix")
            if warm:
                add("withoutCache", med["helix"], "noReuse")
                add("reuse", med["noReuse"])
                add("bestWithoutCache", best, "noReuse")
            if warm and controls:
                add("host", min(med["cppOrbit"], med["cppEvent"]))
                add("hostWithoutCache", min(med["cppOrbit"], med["cppEvent"]), "noReuse")
            if not series:
                base = min(med["native"], med["orbit"], med["hierarchy"])
                add("compile", base, "feedback")
                if controls:
                    add("direct", med["priorFeedback"], "feedback")
                    if work["feedback"]["accepted"] and work["priorFeedback"]["accepted"]:
                        add("joint", med["priorFeedback"], "feedback")
                if pair and phase in ("first", "warm"):
                    add("anchor", med["anchor"])
    require(records.keys() == data["summary"].keys())
    for key, values in records.items():
        expected = data["summary"][key]
        xs = [v for _, v in values]
        require(len(xs) == expected["n"])
        require(expected["wins"] == sum(v > 1 for v in xs))
        require(expected["ties"] == sum(v == 1 for v in xs))
        require(expected["losses"] == [i for i, v in values if v < 1])
        for field, measure in [("min", min(xs)), ("geo", ratio(xs)), ("max", max(xs))]:
            require(abs(Decimal(str(expected[field])) / measure - 1) < Decimal("6e-10"))
    return dict(groups=len(records), totals=totals, accepted=accepted, choices=methods, planning=planning)


def challenge(original):
    selectors = [
        ("seed",),
        ("rows", 5, "facts", "program"),
        ("rows", 2, "facts", "far"),
        ("rows", 8, "facts", "series", 4),
        ("rows", 7, "facts", "increasing", "native", "cuts"),
        ("rows", 3, "facts", "endpoint", "anchor", "cuts"),
        ("rows", 17, "samples", "warm", "cppOrbit", 3),
        ("rows", 23, "policy", "series", "work", 0, 0),
        ("rows", 4, "facts", "edits", 0),
        ("rows", 8, "samples", "changed", "priorFeedback", 4),
        ("rows", 8, "policy", "changed", "helix", 1, 5),
        ("rows", -2, "facts", "program"),
        ("rows", -1, "facts", "endpoint", "native", "cuts"),
        ("summary", "deep.first.previous", "wins"),
        ("summary", "short.warm.forced", "geo"),
    ]
    for path in selectors:
        copy = deepcopy(original)
        obj = copy
        for key in path[:-1]:
            obj = obj[key]
        k = path[-1]
        if k == "program":
            obj[k] = sha(obj[k])
        elif "policy" in path and type(obj[k]) is str:
            obj[k] = "prefix"
        elif isinstance(obj[k], str):
            obj[k] += "x"
        elif k == "geo":
            obj[k] *= 2
        elif "samples" in path:
            obj[k] = -1
        else:
            obj[k] += 1
        try:
            inspect(copy)
        except ValueError:
            continue
        raise ValueError("undetected reviewer perturbation " + str(path))
    return len(selectors)


if len(sys.argv) < 2:
    raise ValueError("supply a measurement ledger")
first = None
for filename in sys.argv[1:]:
    ledger = json.loads(Path(filename).read_text())
    identity = (ledger["host"], ledger["seed"], [r["facts"] for r in ledger["rows"]],
                [[(p["lattice"], p["helix"], p.get("noReuse"), [q[:5] for q in p["work"]]) for p in r["policy"].values()]
                 for r in ledger["rows"]])
    if first is None:
        first = identity
    require(identity == first)
    audit = inspect(ledger)
    audit["mutations"] = challenge(ledger)
    print(json.dumps(audit))
