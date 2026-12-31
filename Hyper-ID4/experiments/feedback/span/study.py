from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
import subprocess
import sys

from images import FAMILIES, image, stream
from distance import Distance, HERE, encode, reference, require


def requests(model, rng):
    basic = [("run", n) for n in (0, 1, 5, 6, 7, 123, 512, (1 << 32) - 1, 1 << 48)]
    basic += [("measure", n) for n in (0, 1, 2, 16, 1 << 40)]
    if model.visible:
        first = model.visible[0] + 1
        clock = model.visible[1] + model.stop * 5 + 4
    else:
        first = model.head[0] + 1
        clock = model.boundary(first)[1][1]
    wide = [("runBig", clock + i) for i in (-1, 0, 1)]
    wide += [("measureBig", first + i) for i in (-1, 0, 1)]
    for kind, index in (("runBig", 1), ("measureBig", 0)):
        wide.append((kind, model.period[index]))
        wide.append((kind, (1 << 128) + rng.getrandbits(120)))
        wide.append((kind, 10**100 + rng.getrandbits(256)))
        point = model.head[index] + ((1 << 192) + rng.getrandbits(64)) * model.period[index]
        wide.extend((kind, point + i) for i in (-1, 0, 1))
    return [[kind, str(n)] for kind, n in basic + wide]


def orbit(model, data, stats):
    o = data["orbit"]
    b = data["bounds"]
    n, t, *counts = model.period
    low, high = model.extrema()
    require(int(b["low"]) == low and int(b["high"]) == high)
    require(int(b["degree"]) == n and int(b["rate"]) == t)
    require(int(b["width"]) == (high - low + t - 1) // t)
    if model.visible:
        require(int(o["firstPublicRound"]) == model.visible[0] + 1)
        require(int(b["firstPublicRound"]) == model.visible[0] + 1)
        return dict(first=model.visible[0] + 1, hit=model.visible[1] + model.stop * 5 + 4)
    require(b["firstPublicRound"] is None and o["firstPublicRound"] is None)
    require(int(o["period"]) == int(o["ramPeriod"]) == n and int(o["pcFactor"]) == 1)
    require(int(o["clocks"]) == t and list(map(int, o["counts"])) == counts)
    a = int(o["prefix"])
    require(0 <= a <= model.head[0] + 1)
    require(model.boundary(a)[1][1] == int(o["prefixClocks"]))

    def at(k):
        return model.query("measureBig", k, stats)[0]["states"]

    require(at(a) == at(a + n))
    if a:
        require(at(a - 1) != at(a - 1 + n))
    return dict(prefix=a, period=n, clocks=t)


def check(reply, want):
    q, done, tail = want
    require(reply["states"] == q["states"])
    require(int(reply["elapsed"]) == q["elapsed"])
    require(list(map(int, reply["hits"])) == q["hits"])
    require(list(map(int, reply["counts"])) == q["counts"])
    require(int(reply["rounds"]) == done and int(reply["partial"]) == tail)


def corrupt(q, want):
    def mutations():
        for key in ("elapsed", "rounds", "partial"):
            yield lambda x: x.update({key: int(x[key]) + 1})
        for key in ("pc", "regs", "flags"):
            yield lambda x: x["states"][0].update({key: x["states"][0][key] ^ 1})
        for i in range(16):
            yield lambda x: x["states"][0]["ram"].__setitem__(i, x["states"][0]["ram"][i] ^ 1)
        for key, bit in (("counts", 1), ("hits", 1 << 63)):
            yield lambda x: x[key].__setitem__(-1, int(x[key][-1]) ^ bit)
    count = 0
    for op in mutations():
        bad = deepcopy(q)
        op(bad)
        require(q != bad)
        try:
            check(bad, want)
        except ValueError:
            count += 1
        else:
            raise ValueError("missed corruption")
    return count


def benchmark(seed):
    require(len(seed) == 64 and all(c in "0123456789abcdef" for c in seed))
    tasks = []
    stats = dict(terminals=Counter(), dense=Counter(), tail=Counter(), witness=Counter())
    images = set()
    for name in FAMILIES:
        for index in range(8):
            b, states, rows, stop = image(seed, name, index)
            images.add(bytes(b["devices"][0]["rom"]))
            rng = stream(seed, name + "/budgets", index)
            profiles = []
            for state in states:
                d = Distance(b, state, rows, stop)
                profiles.append(dict(start=state, requests=requests(d, rng)))
            tasks.append(dict(board=b, profiles=profiles, family=name, index=index))
    require(len(images) == len(tasks))
    observed = json.loads(subprocess.check_output(["node", HERE / "run.js"], input=encode(tasks), timeout=120))
    result = dict(seed=seed, programs=len(tasks), images_sha256=sha256(b"".join(sorted(images))).hexdigest(),
                  input_sha256=sha256(encode(tasks)).hexdigest(), output_sha256=sha256(encode(observed)).hexdigest(),
                  summary=Counter(), families={}, references=stats, records=[])
    expected = sha256()
    for task, responses in zip(tasks, observed, strict=True):
        family, index = task["family"], task["index"]
        b, states, rows, stop = image(seed, family, index)
        counts = result["families"].setdefault(family, Counter())
        for j, (state, profile, data) in enumerate(zip(states, task["profiles"], responses, strict=True)):
            d = Distance(b, state, rows, stop)
            d.audit(stats["terminals"])
            witness = d.ablate(stats["witness"])
            if family == "bridge":
                require(d.period[0] == (1 << 64) - 120)
            facts = orbit(d, data, stats["tail"])
            info = dict(family=family, index=index, profile=j, pc=state["pc"],
                        witness=witness, bounds=int(data["bounds"]["width"]), **facts)
            records = Counter()
            records["profiles"] += 1
            records["published" if d.visible else "periods"] += 1
            for (kind, target), got in zip(profile["requests"], data["answers"], strict=True):
                n = int(target)
                truth = d.query(kind, n, stats["tail"])
                q, _, _ = truth
                expected.update(encode(truth) + b"\n")
                try:
                    check(got, truth)
                except ValueError as e:
                    raise ValueError(family, index, j, kind, n, got, truth) from e
                records["matched"] += 1
                records["stops"] += int(q["hits"][0] > 0)
                records["wide"] += int(kind.endswith("Big"))
                if q["elapsed"] <= 512:
                    direct = reference(b["devices"], b["wires"], [state], q["elapsed"], stats["dense"])
                    direct["hits"] = list(map(int, direct["hits"]))
                    require(direct == q)
                    records["dense"] += 1
                info["peakInspections"] = max(info.get("peakInspections", 0), got["inspected"])
                if kind == "runBig" and n >= 10**100:
                    records["corruptions"] += corrupt(got, truth)
            counts.update(records)
            result["summary"].update(records)
            result["records"].append(info)
    result["reference_sha256"] = expected.hexdigest()
    return result


if __name__ == "__main__":
    print(json.dumps(benchmark(sys.argv[1]), sort_keys=True, indent=2))
