import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
ROOT = BASE.parents[1]
PIN = BASE / "FROZEN.sha256"
ISA = ROOT / "reference/ID4-3G/verify/id4.py"
sys.path.insert(0, str(ISA.parent))

FAMILIES = ("alarm", "odometer", "cascade", "settle", "exchange", "fork", "trap", "bytes")
LAYOUTS = ("base", "moved", "wrap")
WIDTHS = (64, 16, 8, 4, 8)
FULL = tuple((1 << w) - 1 for w in WIDTHS)
MODES = {"release": ["-O3"], "audit": ["-O1", "-fsanitize=undefined", "-fno-sanitize-recover=all"]}


def validate():
    if not __debug__:
        raise RuntimeError("Assertions required")
    subprocess.run(["sha256sum", "--quiet", "-c", PIN], check=True, cwd=ROOT)
    names = {(ROOT / line.split(maxsplit=1)[1].lstrip("*")).resolve()
             for line in PIN.read_text().splitlines() if line and not line.startswith("#")}
    required = {ISA, ROOT / "include/id4_state.h", BASE / "events.c", BASE / "events.h",
                HERE / "observe.c", HERE / "Protocol.md", HERE / "campaign.py"}
    if missing := required - names:
        raise ValueError(f"Missing from freeze {missing}")
    return sha256(PIN.read_bytes()).hexdigest()


def bits(rng):
    return tuple(rng.getrandbits(w) for w in WIDTHS)


def specimen(seed, index):
    recipe, layout = divmod(index, len(LAYOUTS))
    rng = random.Random(int.from_bytes(sha256(bytes.fromhex(seed) + recipe.to_bytes(2)).digest()))
    kind = FAMILIES[recipe // 2]
    u, v, w = rng.sample([1, 2, 3], 3)
    a, b, c, d = rng.sample(range(16), 4)
    inc = 1 if kind in ("odometer", "cascade", "trap", "settle") else rng.randrange(1, 16, 2)
    setup = [0x90 + inc, 0xa0 + 4*u, 0x90 + rng.randrange(1, 16), 0xa0 + 4*v,
             0x90 + rng.randrange(1, 16), 0xa0 + 4*w]
    padding = [rng.randrange(16) for _ in range(rng.randrange(5))]
    setup = padding + setup
    body = []
    if kind == "alarm":
        body = [0xb0+a, rng.choice([0x10, 0x20])+u, 0xc0+a, 0xe2, 0xc0+b, 0xfb]
    elif kind in ("odometer", "cascade"):
        lanes = [a, b] if kind == "odometer" else [a, b, c, d]
        for j, addr in enumerate(lanes):
            body += [0xb0+addr, 0x10+u, 0xc0+addr]
            if j < len(lanes)-1:
                body += [0xe2, 0xfb if j else 0xfc]
            else:
                body.append(0xfc)
    elif kind == "settle":
        body = [0xb0+a, 0xd3, 0x20+u, 0xc0+a, 0xb0+b, 0x10+v, 0xc0+b, 0xf9]
    elif kind == "exchange":
        body = [0xb0+a, 0x10+v, 0xc0+b, 0x50+w, 0xc0+a, 0x10+4*v+u, 0xfa]
    elif kind == "fork":
        body = [0xb0+a, 0x10+u, 0xc0+a, 0xe3, 0x50+v, 0xf2, 0x30+w, 0xc0+b, 0xf8]
    elif kind == "trap":
        body = [0xb0+a, 0x20+u, 0xc0+a, 0xd0, 0xfc]
    data = list(rng.randbytes(256))
    if kind != "bytes":
        data = [i & 15 for i in data]
        data[:len(setup)+len(body)] = setup+body
    origin = (0, rng.randrange(32, 200), 256-len(setup)-2)[layout]
    image = bytes(data[-origin:] + data[:-origin])
    initial = list(bits(rng)[:4])
    initial[2] = origin
    initial[0] = initial[0] & ~(15 << (4*a)) | rng.randrange(3, 16) << (4*a)
    return rng, image, tuple(initial), (origin + len(setup)) % 256, u


def stream(rom, start, n):
    from id4 import CPU
    cpu = CPU()
    ram, regs, cpu.pc, cpu.flags = start
    cpu.ram = [ram >> (4*k) & 15 for k in range(16)]
    cpu.r = [regs >> (4*k) & 15 for k in range(4)]
    for _ in range(n):
        byte = rom[cpu.pc]
        pc, regs, flags, ram = cpu.step(byte)
        yield ram, regs, pc, flags, byte


def encode(fields):
    return int.from_bytes(b"".join(x.to_bytes((w+7)//8, "little")
                                   for x, w in zip(fields, WIDTHS, strict=True)), "little")


def first(trace, start, limit, watches):
    packed = [(encode(mask), encode(value) & encode(mask)) for mask, value in watches]
    for n, row in enumerate(trace, 1):
        if n > limit:
            break
        word = encode(row)
        hits = sum(1 << i for i, (mask, value) in enumerate(packed) if word & mask == value)
        if hits:
            return [*row[:4], n, hits]
    return [*(trace[limit-1][:4] if limit else start), limit, 0]


def check(row, want, limit, count):
    if len(row) != 9 or any(type(v) is not int or v < 0 for v in row):
        raise ValueError("invalid fields")
    if row[:6] != want:
        raise ValueError(f"expected {want}, got {row}")
    elapsed, hits, certified, scalar, blocks = row[4:]
    if elapsed != certified+scalar or elapsed > limit or (not hits and elapsed != limit):
        raise ValueError("invalid clock ledger")
    if hits >= 1 << count or blocks > certified or bool(blocks) != bool(certified):
        raise ValueError("invalid mask or block count")


def controls(case):
    count = 0
    for plan in case["plans"]:
        for q in plan["queries"]:
            want, limit = q["want"], q["limit"]
            row = want + [0, want[4], 0]
            check(row, want, limit, len(plan["watches"]))
            for i, width in enumerate((*WIDTHS[:4], 64, 64, 1, 1, 1)):
                for bit in range(width):
                    bad = row.copy()
                    bad[i] ^= 1 << bit
                    try:
                        check(bad, want, limit, len(plan["watches"]))
                    except ValueError:
                        count += 1
                    else:
                        raise AssertionError("damaged record accepted")
    return count


def trial(seed, index):
    rng, rom, start, head, guard = specimen(seed, index)
    length = 6144 + rng.randrange(2048)
    path = list(stream(rom, start, length))
    witness = path[-2]
    watch = (FULL, witness)
    random_mask = bits(rng)
    near = tuple((a & m) | (b & ~m) for a, b, m in zip(witness, bits(rng), random_mask))
    broad = (random_mask, near)
    op_mask = rng.choice([255, 240, 0])
    salt = rng.randrange(256)
    op = (0, 0, 0, 0, op_mask), (0, 0, 0, 0, (witness[4] & op_mask) | (salt & ~op_mask))
    tied = [watch, watch]
    if index % 6 == 0:
        tied *= 32
    plans = []
    timing = {}
    first_entry = next((s[:4] for s in path if s[2] == head), path[0][:4])
    modified = list(first_entry)
    modified[1] ^= 1 << (guard*4 + rng.randrange(4))
    edited = list(path[length//2][:4])
    edited[0] ^= rng.getrandbits(64)
    probes = [(start, path), (tuple(modified), list(stream(rom, modified, 1024))),
              (tuple(edited), list(stream(rom, edited, 1024)))]
    for _ in range(8):
        arbitrary = bits(rng)[:4]
        probes.append((arbitrary, list(stream(rom, arbitrary, 97))))
    packs = [("tied", tied), ("masked", [broad, watch, op, (bits(rng), bits(rng))]),
             ("silent", [] if index % 2 else [(FULL, bits(rng))])]
    for label, watches in packs:
        queries = []

        def add(origin, seq, n):
            queries.append(dict(start=origin, limit=n, want=first(seq, origin, n, watches)))

        first_hit = first(path, start, length, watches)
        t = first_hit[4]
        if label == "tied":
            assert first_hit[5] == (1 << len(tied))-1
            early = [(*previous[:4], row[4]) for previous, row in zip([start, *path[:-1]], path)]
            next_op = [(*row[:4], rom[row[2]]) for row in path]
            for name, wrong in (("pre_state", early), ("next_byte", next_op)):
                timing[name] = first(wrong, start, length, watches)[4:] != first_hit[4:]
        for stop in sorted({0, 1, t//2, t-1, t, min(t+1, length), length}):
            add(start, path, stop)
        if t > 1:
            cut = t//2
            add(path[cut-1][:4], path[cut:], length-cut)
            assert queries[-1]["want"] == [*first_hit[:4], t-cut, first_hit[5]]
        add(path[t-1][:4], path[t:], length-t)
        for origin, seq in probes[1:]:
            add(origin, seq, len(seq))
        plans.append(dict(label=label, watches=watches, queries=queries))
    return dict(hex=rom.hex(), timing=timing, plans=plans, steps=sum(len(seq) for _, seq in probes),
                executed=len({s[2] for s in path}), wrapped=any(x[2] == 255 and y[2] < 8 for x, y in zip(path, path[1:])))


def render(case):
    yield list(bytes.fromhex(case["hex"]))
    yield [len(case["plans"])]
    for plan in case["plans"]:
        yield [len(plan["watches"]), len(plan["queries"])]
        for mask, value in plan["watches"]:
            yield [*mask[:4], *value[:4], mask[4], value[4]]
        for query in plan["queries"]:
            yield [*query["start"], query["limit"]]


def run(case, binary):
    data = "\n".join(" ".join(map(str, row)) for row in render(case)) + "\n"
    proc = subprocess.run([binary], text=True, input=data, capture_output=True, timeout=30)
    if proc.returncode or proc.stderr:
        raise RuntimeError((proc.returncode, proc.stderr[-512:]))
    lines = iter(proc.stdout.splitlines())
    results = {}
    for p in case["plans"]:
        meta = list(map(int, next(lines).split()))
        if len(meta) != 4 or not 0 <= meta[0] <= 64:
            raise ValueError(f"bad metadata {meta}")
        records = []
        for i, q in enumerate(p["queries"]):
            row = list(map(int, next(lines).split()))
            try:
                check(row, q["want"], q["limit"], len(p["watches"]))
            except Exception as exc:
                raise ValueError(f'{p["label"]} query {i} {exc}') from exc
            records.append(row[6:])
        results[p["label"]] = dict(meta=meta, ledger=records)
    if list(lines):
        raise ValueError("surplus rows")
    return results


def summarize(cases, rows):
    def summarize_rows(indices):
        stats = Counter()
        for i in indices:
            stats["offered"] += 1
            if "failure" in rows[i]:
                continue
            stats["passed"] += 1
            for plan in cases[i]["plans"]:
                label = plan["label"]
                record = rows[i][label]
                stats["plans"] += 1
                stats["compiled"] += record["meta"][0] > 0
                for query, (cert, scalar, blocks) in zip(plan["queries"], record["ledger"], strict=True):
                    stats["queries"] += 1
                    stats["hits"] += bool(query["want"][5])
                    stats["ties"] += query["want"][5].bit_count() > 1
                    stats["accelerated"] += bool(cert)
                    stats["certified"] += cert
                    stats["elapsed"] += cert + scalar
                j = max(range(len(plan["queries"])), key=lambda j: plan["queries"][j]["limit"])
                stats[label+"_used"] += record["ledger"][j][0] > 0
                stats[label+"_elapsed"] += plan["queries"][j]["want"][4]
                stats[label+"_certified"] += record["ledger"][j][0]
        return dict(stats)
    return dict(total=summarize_rows(range(len(rows))),
                family={family:summarize_rows([i for i, c in enumerate(cases) if c["family"] == family])
                        for family in FAMILIES},
                layout={layout:summarize_rows([i for i, c in enumerate(cases) if c["layout"] == layout])
                        for layout in LAYOUTS})


def store(path, obj):
    with path.open("x") as f:
        json.dump(obj, f, indent=2, sort_keys=True)
        print(file=f)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("seed")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if not re.fullmatch("[0-9a-f]{64}", args.seed):
        raise ValueError("use 64 lowercase hex digits")
    pin = validate()
    out = args.output.resolve()
    out.mkdir()
    store(out/"draw.json", dict(seed=args.seed, manifest=pin))
    cases = []
    names = set()
    with (out/"cases.jsonl").open("x") as f:
        for i in range(2*len(FAMILIES)*len(LAYOUTS)):
            case = dict(index=i, family=FAMILIES[i//6], layout=LAYOUTS[i%3])
            try:
                case.update(trial(args.seed, i))
                if case["hex"] in names:
                    raise ValueError("duplicate 256-byte image")
                names.add(case["hex"])
                case["rejected"] = controls(case)
            except Exception as exc:
                case["failure"] = repr(exc)
            print(json.dumps(case, sort_keys=True, separators=(",", ":")), file=f, flush=True)
            cases.append(case)
    report = {}
    with tempfile.TemporaryDirectory() as name:
        for mode, flags in MODES.items():
            executable = Path(name) / mode
            subprocess.run(["gcc", "-std=c17", "-Wall", "-Wextra", "-Wpedantic", "-Werror",
                            *flags, HERE/"observe.c", BASE/"events.c", "-o", executable], check=True, cwd=ROOT)
            rows = []
            with (out/(mode+".jsonl")).open("x") as f:
                for case in cases:
                    row = {"index": case["index"]}
                    try:
                        if "failure" in case:
                            row["failure"] = case["failure"]
                        else:
                            row.update(run(case, executable))
                    except Exception as exc:
                        row["failure"] = repr(exc)
                    print(json.dumps(row, sort_keys=True), file=f, flush=True)
                    rows.append(row)
            report[mode] = summarize(cases, rows)
            print(mode, report[mode]["total"], flush=True)
            if mode == "release":
                initial = rows
            else:
                report["disagreements"] = [i for i,(a,b) in enumerate(zip(initial, rows, strict=True)) if a != b]
    report.update(steps=sum(c.get("steps",0) for c in cases), rejected=sum(c.get("rejected",0) for c in cases),
                  wraps=sum(c.get("wrapped",False) for c in cases),
                  timing={name:sum(c.get("timing",{}).get(name, False) for c in cases)
                          for name in ("pre_state", "next_byte")})
    store(out/"summary.json", report)
    if (validate() != pin or report["disagreements"] or not all(report["timing"].values())
            or any(report[m]["total"].get("passed",0) != len(cases) for m in MODES)):
        raise RuntimeError("Campaign failure")


if __name__ == "__main__":
    main()
