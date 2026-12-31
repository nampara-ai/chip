import hashlib
import json
import random
import subprocess
import sys
from collections import Counter
from copy import deepcopy
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "dispatch/lab"))
from campaign import encode, reference, require, wire
from id4 import reference as alu


def digest(data):
    return hashlib.sha256(encode(data)).hexdigest()


def tile(body, offset):
    require(256 % len(body) == 0)
    return [body[(pc - offset) % len(body)] for pc in range(256)]


def random_state(rng, pc):
    return dict(pc=pc, regs=rng.randrange(65536), flags=rng.randrange(16),
                ram=[rng.randrange(16) for _ in range(16)])


def arm(states, limit):
    return dict(states=deepcopy(states), limit=limit)


def history(rng, i, stats, pre):
    n, width = 1 + i % 2, 16 << ((i // 2) % 2)
    shift = 1 + (i // 4) % 5
    states, devices, wires, digits, pulses, directions = [], [], [], [], [], []
    for j in range(n):
        start = 253 if j == 0 and i % 4 == 0 else rng.randrange(256)
        s = random_state(rng, start)
        s["regs"] |= 16
        addresses = rng.sample(range(16), shift + 2)
        step, pulse = rng.choice([1, -1]), rng.randrange(16)
        states.append(s)
        digits.append(addresses)
        directions.append(step)
        pulses.append(pulse)
        x = addresses[0]
        path = []
        for k in range(shift, 0, -1):
            path.extend([176 + addresses[k - 1], 192 + addresses[k]])
        path.extend([176 + x, 17 if step == 1 else 33, 168, 174, 192 + x])
        pad = [rng.randrange(16) for _ in range(width - len(path))]
        front = rng.randrange(len(pad) + 1)
        rom = tile(pad[:front] + path + pad[front:], start)
        watch = [dict(op=[255, 192 + x]), dict(op=[255, 192 + x], regs=[15, pulse])]
        devices.append(dict(rom=rom, watches=watch, publish="0"))
    for j in range(n):
        dest = (j + 1) % n
        wires.append(wire(j, dest, 1, digits[dest][-1], "set", "reg", rng.choice((0, 2, 3)), 1, 0))
        wires.append(wire(j, dest, 2, digits[dest][0], rng.choice(("add", "xor")), "flags", 0, 16, -16))

    def boundary(rounds):
        updated, counts = deepcopy(states), []
        for j, s in enumerate(updated):
            loc = digits[j]
            base = states[j]["ram"][loc[0]]
            operand = s["regs"] >> 4 & 15
            step = directions[j] * operand
            for k in range(shift + 1):
                age = rounds - k
                s["ram"][loc[k]] = (base + step * age) % 16 if age >= 0 else states[j]["ram"][loc[-age]]
            if rounds:
                result = s["ram"][loc[0]]
                s["regs"] = (s["regs"] & 240) | (result * 0x1101)
                _, s["flags"] = alu((result - step) % 16, operand, 1 if step > 0 else 2, 0)
                dest = (j + 1) % n
                updated[dest]["ram"][digits[dest][-1]] = result
            s["pc"] = (s["pc"] + rounds * width) % 256
            blocks, tail = divmod(rounds, 16)
            hits = blocks + sum((base + step * k) % 16 == pulses[j] for k in range(1, tail + 1))
            counts.extend([rounds, hits])
        return updated, counts

    def answer(t):
        rounds, left = divmod(t, width)
        fresh, counts = boundary(rounds)
        result = reference(devices, wires, fresh, left, stats)
        result["counts"] = [x + y for x, y in zip(result["counts"], counts, strict=True)]
        result["elapsed"] += rounds * width
        return result

    limits = [0, 1, width - 1, width, width + 1, 2 * width, 8192 + rng.randrange(width),
              (1 << 32) - 1, (1 << 32) + 1, (1 << 47) + rng.getrandbits(46), (1 << 48) - 1, 1 << 48]
    answers = [answer(t) for t in limits]
    for j in range(7):
        direct = reference(devices, wires, states, limits[j], pre)
        require(answers[j] == direct, "history", i, j, answers[j], direct)
    cases = [arm(states, t) for t in limits]
    cases[6]["preflight"] = True
    return dict(devices=devices, wires=wires, queries=cases), answers


def branch(rng, i, kind):
    n = 2 + i % 3
    starts, devices, wires = [], [], []
    ports = [rng.sample(range(16), 6) for _ in range(n)]
    for j in range(n):
        q, u, v, a, b, c = ports[j]
        pc = 254 if j == 0 else rng.randrange(256)
        s = random_state(rng, pc)
        s["regs"] |= 16
        starts.append(s)
        body = [176 + q, rng.choice((17, 33)), 192 + q, rng.choice((211, 227)), 176 + u, 243,
                176 + v, 0, 192 + a, 168, rng.choice((120, 136, 104, 25, 41)), 210, 242,
                176 + b, 192 + c, rng.randrange(16)]
        image = tile(body, pc)
        if kind == "drift" and j == 0:
            image[(pc + 16 * rng.randrange(8, 16) + 1) % 256] ^= 48
        if kind == "unequal":
            body[3] = 210
            image = tile(body, pc)
        watch = [dict(op=[255, 192 + q]), dict(op=[255, 192 + a]),
                 dict(op=[255, 192 + q], regs=[3, rng.randrange(4)]),
                 dict(op=[255, 192 + c], ram=[[q, 1, rng.randrange(2)]], flags=[1, 0])]
        if kind == "absolute":
            watch.append(dict(op=[255, 192 + a], pc=[240, rng.randrange(256)]))
        if kind == "public":
            if i % 2:
                step = ((s["regs"] >> 4) & 15) * (1 if body[1] == 17 else -1)
                watch[0]["regs"] = [15, (s["ram"][q] + 7 * step) % 16]
            watch.extend([dict(op=[255, 255])] * 59 + [watch[0]])
        devices.append(dict(rom=image, watches=watch, publish=str(1 + (1 << 63) if kind == "public" else 0)))
    for j in range(n):
        target = ports[(j + 1) % n][1]
        for op in ("xor", "set", "add", "set"):
            field, width = rng.choice([("flags", 1), ("ram", 16), ("reg", 4)])
            wires.append(wire(j, (j + 1) % n, 7, target, op, field, rng.randrange(width),
                              rng.randrange(-128, 128), rng.randrange(-128, 128)))
        wires.append(wire(j, j, 8, ports[j][2], "set", "reg", 2, -1, 3))
        if kind == "absolute":
            wires.append(wire(j, (j + 1) % n, 16, ports[(j + 1) % n][4], "xor", "pc", 1, -3, 7))
        if kind == "public":
            wires.append(wire(j, j, 1 << 63, ports[j][0], "add", "reg", 0, 1, 0))
    return devices, wires, starts


def backedge(rng, i):
    devices, wires, states = [], [], []
    for j in range(2):
        pc = 250 + j if i % 2 == 0 else rng.randrange(256)
        x, y, z = rng.sample(range(16), 3)
        states.append(random_state(rng, pc))
        image = [rng.randrange(256) for _ in range(256)]
        body = [176 + x, rng.choice([17, 33, 49, 65, 81, 96, 112, 128]), 192 + x, 168, 176 + y,
                rng.choice([18, 34, 50, 66, 82]), 192 + z, 172, 248]
        for k, op in enumerate(body):
            image[(pc + k) % 256] = op
        devices.append(dict(rom=image, watches=[dict(op=[255, 192 + x])], publish="0"))
        wires.append(wire(j, 1 - j, 1, y, "add", "flags", 0, 1, 1))
    return devices, wires, states


def carry(rng, i):
    x, y, z = rng.sample(range(16), 3)
    pc = rng.randrange(256)
    start = random_state(rng, pc)
    start["regs"] = (start["regs"] & 0xff0f) | 16
    body = [176 + x, 17, 192 + x, 210, 252, 176 + y, 17, 192 + y, 210, 247,
            176 + z, 17, 192 + z, 243, 0, 0]
    return [dict(rom=tile(body, pc), watches=[dict(op=[255, 192 + x])], publish="0")], [], [start]


def ordinary(rng, i, kind, stats):
    if kind == "backedge":
        devices, wires, initial = backedge(rng, i)
    elif kind == "carry":
        devices, wires, initial = carry(rng, i)
    else:
        devices, wires, initial = branch(rng, i, kind)
    qs, answers = [], []
    cur = deepcopy(initial)
    limits = [0, 1, 3, 13, 14, 15, 128, 513, 2049 + i, 257, 4096 + i]
    for k, t in enumerate(limits):
        if k in (2, 8, 10):
            cur = deepcopy(initial)
        if k in (5, 7, 9, 10):
            for s in cur:
                s["ram"][rng.randrange(16)] ^= rng.randint(1, 15)
                s["flags"] ^= rng.randint(1, 15)
                if kind != "carry":
                    s["regs"] ^= rng.randint(1, 65535)
        qs.append(arm(cur, t))
        want = reference(devices, wires, cur, t, stats)
        answers.append(want)
        cur = deepcopy(want["states"])
    return dict(devices=devices, wires=wires, queries=qs), answers


def validate(row, want):
    for k, v in want.items():
        require(row[k] == v, k, row[k], v)
    require(all(type(v) is int and 0 <= v <= row["elapsed"] for v in row["counts"]))
    for k in ("steps", "compiled", "elapsed", "folded", "replays"):
        require(type(row[k]) is int and row[k] >= 0, k)
    charge = row["steps"] + row["compiled"] + row["folded"]
    clocks = row["elapsed"] * len(row["states"])
    require(row["folded"] <= clocks <= charge)
    require(row["replays"] or clocks == charge)
    require(type(row["mode"]) is str and row["mode"])


def reject_changes(row, want):
    candidates = [dict(row, elapsed=row["elapsed"] - 1), dict(row, steps=0, folded=0, compiled=0)]
    for key in ("regs", "flags", "ram", "pc"):
        bad = deepcopy(row)
        if key == "ram":
            bad["states"][0][key][-1] ^= 1
        else:
            bad["states"][0][key] ^= 1
        candidates.append(bad)
    bad = deepcopy(row)
    bad["hits"][0] = str(int(row["hits"][0]) ^ (1 << 63))
    candidates.append(bad)
    if len(row["counts"]) > 1 and sum(row["counts"]):
        bad = deepcopy(row)
        counts = bad["counts"]
        i = counts.index(max(counts))
        counts[i] -= 1
        counts[(i + 1) % len(counts)] += 1
        candidates.append(bad)
    for bad in candidates:
        try:
            validate(bad, want)
        except ValueError:
            continue
        raise ValueError("accepted corruption")
    return len(candidates)


def draw(seed):
    require(len(seed) == 64 and len(bytes.fromhex(seed)) == 32)
    rng = random.Random(int(seed, 16))
    ordinary_stats, preflight, tails = Counter(), Counter(), Counter()
    boards = []
    for i in range(20):
        spec, want = history(rng, i, tails, preflight)
        boards.append(("history", spec, want))
    for kind in ("joins", "absolute", "backedge", "carry", "public", "drift", "unequal"):
        for i in range(8):
            spec, want = ordinary(rng, i, kind, ordinary_stats)
            boards.append((kind, spec, want))
    for k in ("pc_wraps", "mixed_writes", "multi_bit_transfer", "set_conflicts",
              "public", "bit_63_with_tie", "simultaneous_devices", "on_deadline", "pc_transfer"):
        require(ordinary_stats[k], k)
    return boards, ordinary_stats, preflight, tails


def campaign(seed):
    boards, ordinary_stats, preflight, tails = draw(seed)
    families, inputs, answers = zip(*boards)
    out = subprocess.check_output(["node", HERE / "run.js"], input=encode(inputs), timeout=180)
    reports = json.loads(out)
    totals = Counter()
    history_plans = []
    forced = {kind: Counter() for kind in sorted(set(families))}
    for i, ((kind, spec, wants), report) in enumerate(zip(boards, reports, strict=True)):
        require(set(report) == {"project", "auto"})
        for mode, rows in report.items():
            for j, (query, row, want) in enumerate(zip(spec["queries"], rows, wants, strict=True)):
                try:
                    validate(row, want)
                except ValueError as err:
                    raise ValueError((i, mode, j, kind)) from err
                totals["comparisons"] += 1
                if 2 <= query["limit"] <= 65536:
                    totals["split"] += 1
                if query["limit"] > 65536:
                    totals["distant"] += 1
                if j == len(wants) - 1:
                    totals["rejected"] += reject_changes(row, want)
                if mode == "project":
                    f = forced[kind]
                    f["calls"] += 1
                    f["compiled_calls"] += row["compiled"] > 0
                    f["folded_calls"] += row["folded"] > 0
                    for k in ("steps", "compiled", "folded", "replays"):
                        f[k] += row[k]
                    if query.get("preflight"):
                        p = row["projection"]
                        require(p["liveBits"] == 4 * len(spec["devices"]) and p["history"] == 1 + i // 4)
                        require(p["clocks"] == 16 << ((i // 2) % 2))
                        history_plans.append(p)
                    if kind == "history" and query["limit"] > 65536:
                        require(row["compiled"] > 0 and row["folded"] > 0, kind, i, j)
    require(len(history_plans) == 20 and forced["history"]["folded_calls"])
    for kind in ("history", "backedge", "joins", "public"):
        require(forced[kind]["compiled_calls"], kind)
    return dict(seed=seed, programs=len(inputs), images=len(set(digest(d["rom"]) for item in inputs
                for d in item["devices"])), inputs_sha256=digest(inputs), answers_sha256=digest(answers),
                ordinary=ordinary_stats, preflight=preflight, tails=tails, checked=totals, forced=forced, history_plans=history_plans)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("draw.py HEX_SEED")
    print(json.dumps(campaign(sys.argv[1]), indent=2, sort_keys=True))
