import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
ROOT = BASE.parents[1]
PIN = BASE / "FROZEN.sha256"
ISA = ROOT / "reference/ID4-3G/verify/id4.py"
sys.path.insert(0, str(ISA.parent))

FAMILIES = ("increment", "borrow", "reload", "feedback", "stall", "bytes")
LAYOUTS = ("reset", "offset", "wrap")
BUILDS = {"release": ["-O3"], "audit": ["-O1", "-fsanitize=undefined", "-fno-sanitize-recover=all"]}
STATS = ("queries", "cache_hits", "evictions", "builds", "powers", "bindings", "failures",
         "stepped_calls", "compiled_calls", "certificates", "bytes", "levels", "nodes")
WIDTHS = (64, 16, 8, 4, 8)
FULL = tuple((1 << n) - 1 for n in WIDTHS)
MAX = FULL[0]


def require(x, *why):
    if not x:
        raise ValueError(why)


def validate():
    subprocess.run(["sha256sum", "--quiet", "-c", PIN], check=True, cwd=ROOT)
    names = {(ROOT / line.split(maxsplit=1)[1].lstrip("*")).resolve()
             for line in PIN.read_text().splitlines() if line and not line.startswith("#")}
    needed = {ISA, ROOT / "include/id4_state.h", BASE / "runtime.c", BASE / "runtime.h",
              HERE / "campaign.py", HERE / "monitor.c", HERE / "Protocol.md"}
    require(needed <= names, "missing from freeze", needed - names)
    return sha256(PIN.read_bytes()).hexdigest()


def packed(row):
    return row[0] | row[1] << 64 | row[2] << 80 | row[3] << 88 | row[4] << 92


def random_fields(rng):
    return tuple(rng.getrandbits(w) for w in WIDTHS)


def specimen(seed, index):
    recipe, layout = divmod(index, len(LAYOUTS))
    family = FAMILIES[recipe // 2]
    rng = random.Random(int.from_bytes(sha256(bytes.fromhex(seed) + recipe.to_bytes(2)).digest()))
    u, v, w = rng.sample([1, 2, 3], 3)
    a, b, c, d = lanes = rng.sample(range(16), 4)
    resets = rng.sample([12, 13, 14, 15], 2)
    setup = [rng.randrange(16) for _ in range(rng.randrange(5))]
    for reg, constant in zip((u, v, w), (1, *resets)):
        setup.extend((0x90 + constant, 0xa0 + 4 * reg))
    body = []
    if family in ("increment", "borrow"):
        down = family == "borrow"
        for j, digit in enumerate(lanes):
            body += [0xb0 + digit, (0x20 if down else 0x10) + u, 0xc0 + digit]
            if j == 3:
                body += [0xfc]
            else:
                if down:
                    body.append(0x60)
                body += [0xd2 if down else rng.choice((0xd2, 0xe2)), 0xfc - (j != 0) - down]
    elif family == "reload":
        for j, digit in enumerate(lanes):
            body += [0xb0 + digit, 0x20 + u]
            reset = 0xa0 + (w if j & 1 else v)
            if j == 3:
                body += [0xe2, reset, 0xc0 + digit, 0xfa]
            else:
                body += [0xe4, reset, 0xc0 + digit, 0xf3, 0xc0 + digit, 0xf9 - (j != 0)]
    elif family == "feedback":
        body = [0xb0+a, 0x10+v, 0xc0+a, 0xe2, 0x50+w, 0xc0+b, 0xc0+b, 0x10+4*v+u, 0xf8]
    elif family == "stall":
        body = [0xb0+a, 0x20+u, 0xc0+a, 0xd0, 0x10+w, 0xc0+c, 0xfa]
    image = list(rng.randbytes(256))
    if family != "bytes":
        image = [x & 15 for x in image]
        image[:len(setup)+len(body)] = setup+body
    origin = (0, rng.randrange(48, 180), 254-len(setup))[layout]
    image = bytes(image[-origin:] + image[:-origin])
    ram, regs, _, flags, _ = random_fields(rng)
    for digit in lanes:
        ram = ram & ~(15 << (4*digit)) | rng.randint(2, 11) << (4*digit)
    return rng, image, (ram, regs, origin, flags), lanes, u, len(setup)


def trace(image, start, n):
    from id4 import CPU
    cpu = CPU()
    ram, regs, cpu.pc, cpu.flags = start
    cpu.ram = [(ram >> (4*i)) & 15 for i in range(16)]
    cpu.r = [(regs >> (4*i)) & 15 for i in range(4)]
    path = [(*start, 0)]
    for _ in range(n):
        op = image[cpu.pc]
        pc, regs, flags, ram = cpu.step(op)
        path.append((ram, regs, pc, flags, op))
    return path


def scan(path, offset, limit, watches):
    compressed = [(packed(m), packed(x) & packed(m)) for m, x in watches]
    if watches:
        for step in range(1, limit+1):
            row = path[offset+step]
            point = packed(row)
            hits = sum(1 << k for k, (m, x) in enumerate(compressed) if point & m == x)
            if hits:
                return [*row[:4], step, hits]
    return [*path[offset+limit][:4], limit, 0]


def watched(row, mask, rng):
    word = tuple((x & m) | (z & ~m) for x, m, z in zip(row, mask, random_fields(rng)))
    return mask, word


def cases(seed, idx):
    recipe, layout = divmod(idx, 3)
    rng, image, start, lanes, guard, entry = specimen(seed, idx)
    size = 6000 + rng.randrange(2000)
    main = trace(image, start, size)
    digits = sum(15 << (4*i) for i in lanes[:3])
    m = digits, rng.getrandbits(16), 127, 5, 240

    def store(through):
        return next((i for i in range(through, 0, -1) if main[i][4] >> 4 == 12), through)

    early, late = store(size // 3), store(size - 2)
    a = watched(main[late], m, rng)
    alias = watched(main[late], m, rng)
    b = watched(main[early], m, rng)
    exact = (FULL, main[late])
    absent = next(op for op in range(256) if op not in image)
    quiet = ((0, 0, 0, 0, 255), (0, 0, 0, 0, absent))
    wildcard = ((0, 0, 0, 0, 0), random_fields(rng))
    primary = scan(main, 0, size, [a])
    t = primary[4]
    require(primary[5] == 1, "missing witness")
    if recipe < 6:
        require(t >= 5000, "late store", idx, t)
    entry_state = list(main[entry][:4])
    entry_state[1] ^= 1 << (4*guard + rng.randrange(4))
    edit = list(main[t // 2][:4])
    edit[0] ^= 1 << (4*rng.choice(lanes) + rng.randrange(4))
    edit[3] ^= 1 << rng.randrange(4)
    paths = [main, trace(image, entry_state, 583), trace(image, edit, 903),
             trace(image, random_fields(rng)[:4], 321)]
    plans = dict(a=[a], alias=[alias], b=[b], none=[], quiet=[quiet], tie=[a, quiet, alias],
                 many=[alias] * (64 if idx % 6 == 0 else 5), race=[a, b, alias],
                 swapped=[b, a, alias], early=[wildcard, a], full=[exact])
    for i in range(4):
        plans["shift"+str(i)] = [watched(main[rng.randint(1, size)], random_fields(rng), rng)]
    jobs = []
    cached = {}

    def add(label, key, lane=0, offset=0, limit=None, cap=MAX, hint=1):
        path = paths[lane]
        if limit is None:
            limit = len(path) - 1 - offset
        signature = key, lane, offset, limit
        if signature not in cached:
            cached[signature] = scan(path, offset, limit, plans[key])
        jobs.append(dict(label=label, key=key, lane=lane, offset=offset, limit=limit,
                         start=path[offset][:4], cap=cap, hint=hint, want=cached[signature]))

    add("primary", "a")
    add("forecast", "a", hint=MAX)
    add("reuse", "a", hint=17)
    add("dontcare", "alias", hint=MAX)
    add("before", "a", limit=t-1)
    add("on", "a", limit=t)
    add("after", "a", limit=min(t+1, size))
    add("change", "b", hint=MAX)
    add("restore", "a", hint=MAX)
    add("race", "race", hint=MAX)
    add("reorder", "swapped", hint=MAX)
    add("tie", "tie", hint=MAX)
    add("duplicate", "many", hint=MAX)
    add("wildcard", "early", hint=MAX)
    add("exhaust", "quiet", hint=MAX)
    add("empty", "none", hint=MAX)
    add("interior", "a", offset=t//2, hint=MAX)
    add("resume", "a", offset=t)
    add("bounded", "a", cap=rng.randint(1, 32), hint=MAX)
    add("zero_actions", "a", cap=0)
    add("zero_limit", "early", limit=0)
    add("zero_both", "quiet", limit=0, cap=0)
    add("guard", "quiet", lane=1, cap=17, hint=MAX)
    add("edit", "race", lane=2, cap=3, hint=MAX)
    add("arbitrary", "full", lane=3, cap=11, hint=MAX)
    for i in rng.sample(range(4), 4):
        add("shift"+str(i), "shift"+str(i), cap=rng.randint(1, 100), hint=MAX)
    add("revisit", "a", hint=MAX)
    stale = scan(main, 0, size, [b])
    wrong = [main[0], *[(*main[j-1][:4], main[j][4]) for j in range(1, size+1)]]
    wrong_time = scan(wrong, 0, size, [a])
    faults = {"stale": primary != stale, "previous": wrong_time[4:] != primary[4:],
              "reordered": jobs[9]["want"] != jobs[10]["want"]}
    profiles = dict(auto=[65536, 4, 0], step=[1, 1, 1], compose=[65536, 4, 2],
                    scarce=[(1, 127, 4096)[recipe % 3], 1 + (recipe // 3) % 2, 2])
    item = dict(index=idx, family=FAMILIES[recipe // 2], layout=LAYOUTS[layout], hex=image.hex(),
                plans=plans, jobs=jobs, profiles=profiles, faults=faults, steps=sum(len(p)-1 for p in paths),
                wrap=any(x[2] == 255 and y[2] < 8 for x,y in zip(main,main[1:])))
    return item, paths


def verify(record, want, path, offset, limit, cap, count):
    require(len(record) == 18 and all(0 <= x <= MAX for x in record), "range")
    elapsed = 0
    hits = 0
    for i in (0, 9):
        row = record[i:i+9]
        if i and (elapsed == limit or hits):
            require(not any(row), "spurious continuation")
            continue
        t, hits, certified, scalar, blocks = row[4:]
        require(t <= limit-elapsed and t == certified + scalar and hits < 1 << count, "clock or mask")
        require(blocks <= certified and bool(blocks) == bool(certified), "blocks")
        actions = MAX if i else cap
        require(blocks + scalar <= actions, "excess work")
        elapsed += t
        require(elapsed <= want[4], "missed first event")
        require(row[:4] == list(path[offset + elapsed][:4]), "interior state")
        require(hits == (want[5] if elapsed == want[4] else 0), "wrong ties or time")
        require(elapsed == limit or hits or blocks + scalar == actions, "unjustified pause")
    require([*path[offset + elapsed][:4], elapsed, hits] == want, "incomplete")


def controls(item, paths):
    rejected = 0
    for q in item["jobs"]:
        want = q["want"]
        path = paths[q["lane"]]
        cap = q["cap"]
        k = min(want[4], cap)
        cut = q["offset"] + k
        row = [*path[cut][:4], k, want[5] if k == want[4] else 0, 0, k, 0]
        row += [0]*9 if k == want[4] else [*want[:4], want[4]-k, want[5], 0, want[4]-k, 0]
        args = want, path, q["offset"], q["limit"], cap, len(item["plans"][q["key"]])
        verify(row, *args)
        for j in range(18):
            bad = row.copy()
            bad[j] ^= 1
            try:
                verify(bad, *args)
            except ValueError:
                rejected += 1
            else:
                raise ValueError(("admitted damaged field", j))
    return rejected


def inputs(item, profile):
    yield bytes.fromhex(item["hex"])
    yield [*profile, len(item["jobs"])]
    for q in item["jobs"]:
        watches = item["plans"][q["key"]]
        yield [len(watches)]
        for mask, word in watches:
            yield [*mask, *word]
        yield [*q["start"], q["limit"], q["cap"], q["hint"]]


def run(item, paths, profile, binary):
    data = "\n".join(" ".join(map(str, values)) for values in inputs(item, profile)) + "\n"
    proc = subprocess.run([binary], input=data, capture_output=True, timeout=60, text=True)
    require(not proc.returncode and not proc.stderr, proc.returncode, proc.stderr[-512:])
    rows = []
    previous = [0]*len(STATS)
    calls = credited = 0
    for q, line in zip(item["jobs"], proc.stdout.splitlines(), strict=True):
        row = list(map(int, line.split()))
        stats = row[18:]
        require(len(stats) == len(STATS) and min(stats) >= 0, "stats")
        calls += 1 + (not row[5] and row[4] < q["limit"])
        require(all(x <= y for x, y in zip(previous[:10], stats[:10])), "counter regression")
        credited += bool(row[6]) + bool(row[15])
        require(stats[0] == calls == stats[7]+stats[8] and stats[8] == credited, "call ledger")
        require(stats[1] <= calls and stats[-1] <= profile[0] and stats[-2] <= 64 and stats[-3] > 0, "stats bounds")
        previous = stats
        try:
            verify(row[:18], q["want"], paths[q["lane"]], q["offset"], q["limit"], q["cap"],
                   len(item["plans"][q["key"]]))
            if profile[-1] == 1 or profile[0] == 1:
                require(not row[6] and not row[15], "unplanned certification")
        except Exception as exc:
            raise ValueError((q["label"], row, str(exc))) from exc
        rows.append(row)
    return rows


def summarize(items, reports, policy):
    counts, jobs = Counter(), {}
    for item, report in zip(items, reports, strict=True):
        counts["offered"] += 1
        if "failure" in report or "failure" in report[policy]:
            continue
        rows = report[policy]
        counts["passed"] += 1
        counts["any_certified"] += any(r[6] or r[15] for r in rows)
        counts["built"] += bool(rows[-1][21])
        counts["max_bytes"] = max(counts["max_bytes"], max(r[28] for r in rows))
        counts.update(dict(zip(STATS[:10], rows[-1][18:28], strict=True)))
        for q, row in zip(item["jobs"], rows, strict=True):
            elapsed, hits = q["want"][4:]
            cert = row[6]+row[15]
            for c in (counts, jobs.setdefault(q["label"], Counter())):
                c["jobs"] += 1
                c["hit"] += bool(hits)
                c["tie"] += hits.bit_count() > 1
                c["paused"] += row[4] < elapsed
                c["used"] += bool(cert)
                c["ordinary_only"] += elapsed > 0 and not cert
                c["certified"] += cert
                c["elapsed"] += elapsed
                c["scalar"] += row[7]+row[16]
    return dict(total=counts, tasks=jobs)


def store(path, value):
    with path.open("x") as f:
        print(json.dumps(value, sort_keys=True, indent=2), file=f)


def append(f, record):
    print(json.dumps(record, sort_keys=True, separators=(",", ":")), file=f, flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("seed")
    p.add_argument("output", type=Path)
    args = p.parse_args()
    require(re.fullmatch("[0-9a-f]{64}", args.seed), "seed must be 64 hex digits")
    pin = validate()
    dst = args.output.resolve()
    dst.mkdir()
    store(dst/"draw.json", dict(seed=args.seed, manifest=pin))
    items, traces, seen = [], [], set()
    with (dst/"cases.jsonl").open("x") as stream:
        for i in range(len(FAMILIES)*2*len(LAYOUTS)):
            try:
                item, paths = cases(args.seed, i)
                require(item["hex"] not in seen, "duplicate image")
                seen.add(item["hex"])
                item["rejected"] = controls(item, paths)
            except Exception as exc:
                item, paths = dict(index=i, failure=repr(exc)), None
            items.append(item)
            traces.append(paths)
            append(stream, item)
    faults = Counter()
    totals = Counter()
    for item in items:
        if "failure" in item:
            continue
        faults.update(item["faults"])
        totals.update(dict(rejected=item["rejected"], steps=item["steps"],
                           wrap=item["layout"] == "wrap" and item["wrap"],
                           late=item["jobs"][0]["want"][4] >= 5000))
    report = dict(faults=faults, controls=totals)
    variants = ("auto", "step", "compose", "scarce")
    reference = None
    with TemporaryDirectory() as tmp:
        for mode, flags in BUILDS.items():
            binary = Path(tmp) / mode
            subprocess.run(["gcc", "-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror", *flags,
                            HERE/"monitor.c", BASE/"runtime.c", "-o", binary], check=True)
            records = []
            with (dst/f"{mode}.jsonl").open("x") as stream:
                for i, (item, paths) in enumerate(zip(items, traces, strict=True)):
                    row = dict(index=i)
                    if "failure" in item:
                        row["failure"] = item["failure"]
                    else:
                        for policy in variants:
                            try:
                                row[policy] = run(item, paths, item["profiles"][policy], binary)
                            except Exception as exc:
                                row[policy] = dict(failure=repr(exc))
                    append(stream, row)
                    records.append(row)
            report[mode] = {p: summarize(items, records, p) for p in variants}
            print(mode, {p: report[mode][p]["total"] for p in variants}, flush=True)
            if reference is None:
                reference = records
            else:
                report["mismatches"] = [i for i,(a,b) in enumerate(zip(reference, records, strict=True)) if a != b]
    store(dst/"summary.json", report)
    require(validate() == pin and not report["mismatches"], "freeze or build disagreement")
    require(all(faults[k] for k in ("stale", "previous", "reordered")), "weak controls")
    require(all(report[m][p]["total"]["passed"] == len(items) for m in BUILDS for p in variants), "failed draw")


if __name__ == "__main__":
    main()
