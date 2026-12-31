import json
import random
import subprocess
import sys
from collections import Counter
from copy import deepcopy
from pathlib import Path

HERE = Path(__file__).resolve().parent
PREVIOUS = HERE.parents[1] / "projection" / "lab"
sys.path.insert(0, str(PREVIOUS))
import draw as prior
from campaign import encode, reference, require, wire
from draw import alu, arm, digest, random_state, tile

MAX = 1 << 48


def nop(rng, length):
    return [rng.randrange(16) for _ in range(length)]


def start(rng, i):
    return 255 - (i % 3) if i % 4 < 2 else rng.randrange(256)


def fit(rng, body, smallest):
    size = smallest if smallest >= len(body) else 2 * smallest
    pad = nop(rng, size - len(body))
    at = rng.randrange(len(pad) + 1)
    return pad[:at] + body + pad[at:]


def history(rng, i):
    depth = 1 + i % 5
    delayed = (i // 5) % 2 == 1
    pc = start(rng, i)
    s = random_state(rng, pc)
    step = rng.randrange(1, 16, 2)
    sign = 1 if i % 2 == 0 else -1
    s["regs"] = (s["regs"] & 0xff0f) | (step << 4)
    loc = rng.sample(range(16), depth+2)
    x = s["ram"][loc[0]]
    disp, gap = rng.sample(range(1, 5), 2)
    pulse = rng.randrange(16)
    body = []
    if delayed:
        body += [176 + loc[depth], 209 + disp] + nop(rng, disp)
    for j in range(depth, 0, -1):
        body += [176 + loc[j-1], 192 + loc[j]]
    body += [176 + loc[0], 17 if sign == 1 else 33, 192 + loc[0], 225 + gap] + nop(rng, gap)
    if not delayed:
        body += [209 + disp] + nop(rng, disp)
    body = fit(rng, body, 32 if i >= 10 else 16)
    watches = [dict(op=[255, 192 + loc[0]]), dict(op=[255, 192 + loc[0]], regs=[15, pulse])]
    device = dict(rom=tile(body, pc), watches=watches, publish="0")
    wires = [wire(0, 0, 3, loc[-1], "set", "reg", 0, 1, 0),
             wire(0, 0, 2, loc[0], rng.choice(("xor", "add")), "flags", 0, -16, 16)]

    def head(j):
        return (x + step*sign*j) % 16

    def visit(n, offset, value):
        periods, extra = divmod(n, 16)
        return periods + sum(head(offset+j) == value for j in range(extra))

    def cost(n):
        carries = (x + n*step)//16 if sign == 1 else n - (15-x+n*step)//16
        if delayed:
            zeros = sum(s["ram"][loc[depth-j]] == 0 for j in range(min(n, depth)))
            zeros += visit(max(0, n-depth), 0, 0)
        else:
            zeros = visit(n, 1, 0)
        return len(body)*n - disp*zeros - gap*carries

    def boundary(n):
        q = deepcopy(s)
        q["pc"] = (pc + len(body)*n) % 256
        if n:
            for j in range(depth+1):
                q["ram"][loc[j]] = head(n-j) if n >= j else s["ram"][loc[j-n]]
            q["ram"][loc[-1]] = head(n)
            q["regs"] = (q["regs"] & 0xfff0) | head(n)
            _, q["flags"] = alu(head(n-1), step, 1 if sign == 1 else 2, 0)
        return q, [n, visit(n, 1, pulse)]

    return device, wires, s, cost, boundary, dict(depth=depth, delayed=delayed, size=len(body), step=sign*step)


def counter(rng, i):
    digits = 2 + (i//2) % 3
    sign = 1 if i % 2 == 0 else -1
    pc = start(rng, i)
    s = random_state(rng, pc)
    s["regs"] = (s["regs"] & 0xff0f) | 16
    loc = rng.sample(range(16), digits*2)
    gaps = [rng.randrange(3, 7) for _ in range(digits-1)]
    body, watches, wires = [], [], []
    for j in range(digits):
        if j:
            if sign > 0:
                body.append(226)
            body.append((241 if sign > 0 else 225) + gaps[j-1])
            body += nop(rng, gaps[j-1]-3)
        body += [176 + loc[j], 17 if sign > 0 else 33, 192 + loc[j]]
        watches.append(dict(op=[255, 192+loc[j]]))
        wires.append(wire(0, 0, 1 << j, loc[j+digits], "set", "reg", 0, 1, 0))
    body = fit(rng, body, 16)
    device = dict(rom=tile(body, pc), watches=watches, publish="0")
    if i < 6:
        distance = rng.randint(0, 7)
        initial = (16**digits - 1 - distance) if sign == 1 else distance
        for j in range(digits):
            s["ram"][loc[j]] = (initial >> (4*j)) & 15
    x = sum(s["ram"][loc[j]] << (4*j) for j in range(digits))
    v = x if sign > 0 else (16**digits - 1 - x)

    def writes(n, j):
        base = 16**j
        return (n + v % base) // base

    def cost(n):
        total = len(body)*n
        for j, skipped in enumerate(gaps, 1):
            charged = writes(n, j)
            total -= skipped*(n-charged) + (charged if sign > 0 else 0)
        return total

    def boundary(n):
        q = deepcopy(s)
        q["pc"] = (pc + len(body)*n) % 256
        reps = [writes(n, j) for j in range(digits)]
        value = (x+n*sign) % (16**digits)
        for j, count in enumerate(reps):
            d = (value >> (4*j)) & 15
            q["ram"][loc[j]] = d
            if count:
                q["ram"][loc[j+digits]] = d
        if n:
            last = max(j for j in range(digits) if reps[j] > writes(n-1, j))
            result = q["ram"][loc[last]]
            q["regs"] = (q["regs"] & 0xfff0) | result
            _, q["flags"] = alu((result-sign) % 16, 1, 1 if sign > 0 else 2, 0)
        return q, reps

    return device, wires, s, cost, boundary, dict(digits=digits, size=len(body), step=sign)


def exact(rng, kind, i, preflight, tails):
    device, wires, initial, cost, boundary, facts = (history if kind == "history" else counter)(rng, i)
    devices = [device]
    require(cost(0) == 0)
    far = kind == "history" or facts["digits"] == 2
    span = 256 if kind == "history" else 512
    lengths = sorted({cost(j+1)-cost(j) for j in range(span)})
    require(len(lengths) >= 2 and 0 < lengths[0] < lengths[-1] <= facts["size"], lengths)
    if kind == "counter" and i < 6:
        require(len(lengths) == facts["digits"], kind, i, lengths)
    facts["sampled_costs"] = lengths
    first = cost(1)
    reset = (1 << 12) + rng.randrange(1000)
    budgets = [0, 1, first-1, first, first+1, cost(17), cost(67)-1, cost(67), cost(67)+1, reset]
    if far:
        m = (1 << 39) + rng.randrange(4096)
        pivot = cost(m)
        require(pivot+1 <= MAX)
        budgets += [32768 + rng.randrange(1024), (1 << 32)-1, 1 << 32, (1 << 32)+1,
                    pivot-1, pivot, pivot+1, MAX-1, MAX]
    else:
        budgets += [cost(300)-1, cost(300), cost(300)+1]
    queries, answers = [], []
    if far:
        prefix = facts.get("depth", 0)
        repeat = 16 if kind == "history" else 16**facts["digits"]
        lead = cost(prefix)
        cycle = cost(prefix+repeat)-lead
        offsets = [cost(prefix+j)-lead for j in range(repeat)]
        require(all(cost(prefix+j+repeat)-cost(prefix+j) == cycle for j in range(repeat)))
    for t in budgets:
        lo, hi = 0, t + 1
        while hi-lo > 1:
            mid = (lo + hi)//2
            if cost(mid) <= t:
                lo = mid
            else:
                hi = mid
        require(cost(lo) <= t < cost(lo+1))
        if far and t >= lead:
            full, phase = divmod(t-lead, cycle)
            recovered = prefix + full*repeat + max(j for j, v in enumerate(offsets) if v <= phase)
            require(recovered == lo, kind, i, t, recovered, lo)
        state, counts = boundary(lo)
        result = reference(devices, wires, [state], t-cost(lo), tails)
        result["elapsed"] += cost(lo)
        result["counts"] = [a+b for a, b in zip(result["counts"], counts, strict=True)]
        q = arm([initial], t)
        if t <= 65536:
            slow = reference(devices, wires, [initial], t, preflight)
            require(result == slow, "oracle", kind, i, t, result, slow)
            if far and t >= 32768:
                q["preflight"] = True
        if t > 65536:
            split = cost(lo//2)
            require(0 < split < t)
            q["split"] = split
        result.update(rounds=lo, partial=t-cost(lo), cuts=0)
        queries.append(q)
        answers.append(result)
    probes = [0, 1, 17, 67] + ([m, 1 << 40] if far else [300])
    for rounds in probes:
        state, counts = boundary(rounds)
        queries.append(dict(states=[initial], rounds=rounds))
        answers.append(dict(states=[state], counts=counts, elapsed=cost(rounds),
                            hits=["0"], rounds=rounds, partial=0, cuts=0))
    return dict(devices=devices, wires=wires, queries=queries), answers, facts


def mixed(rng, i, kind):
    n = 2 + i % 2
    states, devices, wires = [], [], []
    digits = [rng.sample(range(16), 5) for _ in range(n)]
    for j in range(n):
        x, y, z, u, v = digits[j]
        pc = start(rng, i+j)
        state = random_state(rng, pc)
        state["regs"] |= 16
        if kind == "public":
            state["regs"] = (state["regs"] & 0xff0f) | 16
            state["ram"][x] = i
        states.append(state)
        op = 17 if kind == "public" else rng.choice((17, 33))
        shunt = 1 + (j+2*i) % 4
        alu2 = rng.choice([18, 34, 50, 68, 83, 96, 112, 128])
        body = [176+x, op, 192+x, rng.choice([209, 225])+shunt]
        body += nop(rng, shunt) + [176+y, alu2, 192+z, 168, 210, 176+u, 192+v]
        if kind == "backedge":
            body = [176+x, op, 192+x, rng.choice([210, 226]), 244, 176+y, alu2, 192+z, 248]
            rom = [rng.randrange(256) for _ in range(256)]
            for k, byte in enumerate(body):
                rom[(pc+k) % 256] = byte
        else:
            size = 16 if j == 0 else rng.choice((16, 32))
            rom = tile(body + nop(rng, size-len(body)), pc)
        publish = 0
        watches = [dict(op=[255, 192+x]), dict(op=[255, 192+z]),
                   dict(op=[255, 192+x], regs=[1, (i+1) % 2]),
                   dict(op=[255, 192+z], flags=[4, 4])]
        if kind == "public":
            mask = (1 << 63) | 16
            signal = dict(op=[255, 192+x], regs=[15, i+1])
            watches.extend([signal] + [dict(op=[255, 255])] * 58 + [deepcopy(signal)])
            publish = mask
        elif kind == "absolute":
            watches.append(dict(op=[255, 192+x], pc=[15, (pc+3) % 16]))
        devices.append(dict(rom=rom, watches=watches, publish=str(publish)))
    for j in range(n):
        to = (j+1) % n
        a, b, c, u, v = digits[to]
        place = a if kind == "effect" else b
        for mode in ("set", "add", "xor", "set"):
            field, width = rng.choice([("reg", 4), ("flags", 1), ("ram", 16)])
            wires.append(wire(j, to, 7, place, mode, field, rng.randrange(width),
                              rng.randrange(-128, 128), rng.randrange(-128, 128)))
        wires.append(wire(j, j, 10, u, "xor", "reg", 2, -1, 2))
        wires.append(wire(j, to, 12, v, "add", "ram", digits[j][0], 1, -1))
        if kind == "absolute":
            wires.append(wire(j, to, 16, c, "add", "pc", rng.randrange(2), -7, 11))
        elif kind == "public":
            wires.append(wire(j, to, 1 << 63, u, "set", "flags", 0, 1, 0))
    return devices, wires, states


def barrier(rng, i):
    devices, wires, states = [], [], []
    for j in range(3):
        pc = start(rng, i+j)
        states.append(random_state(rng, pc))
        rom = nop(rng, 256)
        if not j and i % 2 == 0:
            rom[(pc+1) % 256] = 240
        extra = 0 if i < 4 else 3+13*(i-4)
        watch = [dict(pc=[255, (pc+extra) % 256])]
        publish = int(j > 0 and i >= 2)
        devices.append(dict(rom=rom, watches=watch, publish=str(publish)))
        wires.append(wire(j, 0, 1, i, "add", "pc", j % 2, 1, 1))
    return devices, wires, states


def measured(devices, wires, states, rounds, stats):
    d = devices[0]
    full = any(w.get("pc", [0])[0] for w in d["watches"]) or any(
        w["source"] == 0 and w["field"] == "pc" for w in wires)
    p = 256 if full else next(n for n in range(1, 257) if 256 % n == 0 and
                              d["rom"][:n]*(256//n) == d["rom"])
    anchor = states[0]["pc"] % p
    steps, count, part = 0, 0, 0
    current = states
    hits = ["0"] * len(devices)
    while count < rounds and part < 256 and not any(map(int, hits)):
        tick = reference(devices, wires, current, 1, stats)
        current = tick["states"]
        hits = tick["hits"]
        steps += 1
        part += 1
        if current[0]["pc"] % p == anchor:
            count += 1
            part = 0
    stop = reference(devices, wires, states, steps, Counter())
    require(stop["states"] == current and stop["elapsed"] == steps and stop["hits"] == hits)
    stop.update(rounds=count, partial=part, cuts=int(part == 256))
    return stop


def ordinary(rng, i, kind, stats, measure_stats):
    devices, wires, initial = barrier(rng, i) if kind == "barrier" else mixed(rng, i, kind)
    states = deepcopy(initial)
    queries, wants = [], []
    for j, limit in enumerate([0, 1, 2, 3, 4, 16, 127, 255, 256, 257, 1111, 3101+i]):
        if j in (1, 2, 3, 4, 7, 8, 9, 11):
            states = deepcopy(initial)
        if j in (5, 6, 10):
            s = rng.choice(states)
            s["flags"] ^= rng.randint(1, 15)
            s["regs"] ^= rng.randint(1, 65535)
            s["ram"][rng.randrange(16)] ^= rng.randint(1, 15)
        queries.append(arm(states, limit))
        expect = reference(devices, wires, states, limit, stats)
        wants.append(expect)
        states = deepcopy(expect["states"])
    probes = []
    for rounds in [0, 1, 5, 31]:
        probes.append(measured(devices, wires, initial, rounds, measure_stats))
        queries.append(dict(states=initial, rounds=rounds))
    return dict(devices=devices, wires=wires, queries=queries), wants+probes


def fresh(seed):
    require(len(seed) == 64 and len(bytes.fromhex(seed)) == 32)
    rng = random.Random(int(seed, 16))
    pre, tails, stats, met = Counter(), Counter(), Counter(), Counter()
    boards, examples = [], []
    for family, size in [("history", 20), ("counter", 12)]:
        for i in range(size):
            req, want, facts = exact(rng, family, i, pre, tails)
            boards.append((family, req, want))
            examples.append(dict(family=family, **facts))
    for family in ("mixed", "effect", "backedge", "public", "absolute", "barrier"):
        for i in range(8):
            req, want = ordinary(rng, i, family, stats, met)
            boards.append((family, req, want))
    for key in ("bit_63_with_tie", "public", "pc_wraps", "simultaneous_devices", "mixed_writes",
                "set_conflicts", "multi_bit_transfer", "pc_transfer", "on_deadline", "quiet_with_transfers"):
        require(stats[key], key)
    return boards, dict(ordinary=stats, one_step_measure=met, preflight=pre, arithmetic_tails=tails), examples


def controls(row, want):
    total = prior.reject_changes(row, want)
    for key in ("rounds", "partial", "cuts"):
        damaged = {**row, key: row[key]+1}
        try:
            prior.validate(damaged, want)
        except ValueError:
            total += 1
        else:
            raise ValueError(("undetected", key))
    return total


def assessment(boards, legacy):
    families, specs, expected = zip(*boards)
    policies = ["weighted"] if legacy else ["weighted", "auto"]
    payload = encode(dict(specs=specs, legacy=legacy))
    out = subprocess.check_output(["node", HERE / "run.js"], input=payload, timeout=240)
    rows = json.loads(out)
    forced = {family: Counter() for family in sorted(set(families))}
    tallies = Counter()
    images = {digest(d["rom"]) for spec in specs for d in spec["devices"]}
    for i, ((family, spec, wants), report) in enumerate(zip(boards, rows, strict=True)):
        require(set(report) == set(policies))
        covered = False
        for policy in policies:
            for j, (q, row, want) in enumerate(zip(spec["queries"], report[policy], wants, strict=True)):
                try:
                    expected_row = want
                    if row["mode"] != "weighted":
                        expected_row = {k: v for k, v in want.items() if k not in ("rounds", "partial", "cuts")}
                    prior.validate(row, expected_row)
                except ValueError as err:
                    raise ValueError((family, i, policy, j)) from err
                measured = "rounds" in q
                distant = want["elapsed"] > 65536
                tallies["calls"] += 1
                if measured:
                    tallies["measured_and_reinverted"] += 1
                    tallies["cuts"] += want["cuts"]
                    tallies["partial"] += bool(want["partial"])
                    if distant:
                        tallies["distant_rounds"] += 1
                elif not legacy and q["limit"] >= 2:
                    tallies["split"] += 1
                    if distant:
                        tallies["distant_clocks"] += 1
                if not legacy and j == len(wants)-1:
                    tallies["controls"] += controls(row, want)
                if policy == "weighted":
                    rec = forced[family]
                    rec["calls"] += 1
                    uses = row["mode"] == "weighted" and (row["compiled"] > 0 or row["reuses"] > 0)
                    covered |= uses
                    rec["weighted"] += uses
                    rec["new_work"] += row["compiled"] > 0
                    rec["reuse_calls"] += row["reuses"] > 0
                    rec["composed_calls"] += row["compositions"] > 0
                    rec["completed_calls"] += row["rounds"] > 0
                    rec["repeated"] += row["folded"] > 0
                    if not legacy and distant:
                        require(uses and row["folded"] > 0, family, i, j, row)
                    for k in ("steps", "compiled", "folded", "replays", "reuses", "compositions", "skippedRounds"):
                        rec[k] += row[k]
        if not legacy and family in ("history", "counter"):
            require(covered, family, i)
    return dict(boards=len(specs), roms=len(images), checked=tallies,
                input_sha256=digest(specs), answer_sha256=digest(expected), forced=forced)


def old():
    prior_seed = (PREVIOUS / "SEED").read_text().strip()
    boards = prior.draw(prior_seed)[0]
    record = json.loads((PREVIOUS / "results.json").read_text())
    result = assessment(boards, True)
    require(result["input_sha256"] == record["inputs_sha256"])
    require(result["answer_sha256"] == record["answers_sha256"])
    return result


def run(seed):
    boards, stats, examples = fresh(seed)
    return dict(seed=seed, steps=stats, analytic_programs=examples, **assessment(boards, False))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("study.py HEX_SEED or study.py prior")
    print(json.dumps(old() if sys.argv[1] == "prior" else run(sys.argv[1]), indent=2, sort_keys=True))
